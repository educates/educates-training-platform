"""Tests of the contract between the session-manager chart and
session-manager on the shared copies of the workshop security rules.

The chart renders the copies, and session-manager labels the session
namespaces and workshop objects they select and waits for the copies it
expects. These tests render the chart with ``helm template`` and check its
copies against ``handlers.kyverno_rules``, so they are skipped when helm is
not installed.
"""

import glob
import os
import shutil
import subprocess

import pytest
import yaml

from handlers.kyverno_rules import _security_rule_labels, _shared_rule_copies

pytestmark = pytest.mark.skipif(shutil.which("helm") is None, reason="helm is not installed")

CHART_DIR = os.path.join(
    os.path.dirname(__file__),
    "..",
    "..",
    "installer",
    "charts",
    "educates-training-platform",
    "charts",
    "session-manager",
)

POLICIES_DIR = os.path.join(CHART_DIR, "files", "kyverno-policies")


def _bundled(directory):
    policies = []
    for path in sorted(glob.glob(os.path.join(POLICIES_DIR, directory, "*.yaml"))):
        with open(path) as fp:
            policies.extend(policy for policy in yaml.safe_load_all(fp) if policy)
    return policies


WORKSHOP_POLICIES = _bundled("workshop-policies")
OBJECT_POLICIES = _bundled("workshop-object-policies")


def _extra_policy(name):
    return {
        "apiVersion": "policies.kyverno.io/v1",
        "kind": "ValidatingPolicy",
        "metadata": {"name": name},
        "spec": {
            "validationActions": ["Audit"],
            "matchConstraints": {
                "resourceRules": [
                    {
                        "apiGroups": [""],
                        "apiVersions": ["v1"],
                        "operations": ["CREATE"],
                        "resources": ["configmaps"],
                    }
                ]
            },
            "validations": [{"expression": "true", "message": "ok"}],
        },
    }


LEGACY_POLICY = {
    "apiVersion": "kyverno.io/v1",
    "kind": "ClusterPolicy",
    "metadata": {"name": "legacy-rule"},
    "spec": {
        "rules": [
            {
                "name": "legacy-rule",
                "match": {"resources": {"kinds": ["Pod"]}},
                "validate": {"message": "no", "pattern": {}},
            }
        ]
    },
}


def _helm_template(tmp_path, additional_policies):
    values = {
        "global": {"clusterIngress": {"domain": "educates.test"}},
        "clusterSecurity": {"policyEngine": "None"},
        "workshopSecurity": {
            "rulesEngine": "Kyverno",
            "additionalKyvernoPolicies": additional_policies,
        },
    }
    values_file = tmp_path / "values.yaml"
    values_file.write_text(yaml.safe_dump(values))

    return subprocess.run(
        ["helm", "template", "session-manager", CHART_DIR, "--values", str(values_file)],
        capture_output=True,
        text=True,
    )


def _render(tmp_path, additional_policies=()):
    result = _helm_template(tmp_path, list(additional_policies))
    assert result.returncode == 0, result.stderr
    return [doc for doc in yaml.safe_load_all(result.stdout) if doc]


def _rules_spec(**rules):
    return {"session": {"namespaces": {"security": {"rules": rules}}}}


def _copies_waited_on(policies, object_policies):
    names = set()
    for action in ("enforce", "audit"):
        copies = _shared_rule_copies(policies, object_policies, _rules_spec(action=action))
        names.update(copy["metadata"]["name"] for copy in copies)
    return names


def test_chart_renders_the_copies_session_manager_waits_on(tmp_path):
    extra = _extra_policy("extra-rule")
    docs = _render(tmp_path, [extra, LEGACY_POLICY])

    rendered = {doc["metadata"]["name"] for doc in docs if doc["kind"] == "ValidatingPolicy"}
    expected = _copies_waited_on(WORKSHOP_POLICIES + [extra], OBJECT_POLICIES)

    assert len(expected) == 2 * (len(WORKSHOP_POLICIES) + 1 + len(OBJECT_POLICIES))
    assert rendered == expected

    # A legacy ClusterPolicy has a copy of its own for each workshop
    # environment, which session-manager creates.
    assert not [doc for doc in docs if doc["kind"] == "ClusterPolicy"]


# Kubernetes label selector semantics, as an admission webhook applies a
# policy's namespaceSelector and objectSelector.


def _expression_matches(expression, labels):
    key, operator = expression["key"], expression["operator"]
    values = expression.get("values", [])
    if operator == "In":
        return key in labels and labels[key] in values
    if operator == "NotIn":
        return key not in labels or labels[key] not in values
    if operator == "Exists":
        return key in labels
    if operator == "DoesNotExist":
        return key not in labels
    raise AssertionError(f"unknown operator {operator}")


def _selector_matches(selector, labels):
    if selector is None:
        return True
    return all(labels.get(key) == value for key, value in selector.get("matchLabels", {}).items()) and all(
        _expression_matches(expression, labels)
        for expression in selector.get("matchExpressions", [])
    )


def _applied_copies(docs, namespace_labels, object_labels):
    applied = set()
    for doc in docs:
        if doc["kind"] != "ValidatingPolicy":
            continue
        match_constraints = doc["spec"].get("matchConstraints", {})
        if _selector_matches(
            match_constraints.get("namespaceSelector"), namespace_labels
        ) and _selector_matches(match_constraints.get("objectSelector"), object_labels):
            applied.add(doc["metadata"]["name"])
    return applied


ENVIRONMENT_LABELS = {"training.educates.dev/environment.name": "lab-w01"}

SESSION_NAMESPACE_LABELS = dict(ENVIRONMENT_LABELS, **{"training.educates.dev/component": "session"})

WORKSHOP_NAMESPACE_LABELS = dict(
    ENVIRONMENT_LABELS, **{"training.educates.dev/component": "environment"}
)


def _names(policies):
    return [policy["metadata"]["name"] for policy in policies]


@pytest.mark.parametrize(
    "rules",
    [
        {},
        {"action": "audit"},
        {"exclude": ["restrict-nodeport", "extra-rule", "restrict-binding-clusteradmin"]},
        {"action": "audit", "exclude": ["restrict-wildcard-roles", "no-loadbalancer-service"]},
    ],
    ids=["enforce", "audit", "enforce-excluding", "audit-excluding"],
)
def test_copies_apply_the_rules_of_the_workshop(tmp_path, rules):
    extra = _extra_policy("extra-rule")
    docs = _render(tmp_path, [extra])

    spec = _rules_spec(**rules)
    rule_labels = _security_rule_labels(WORKSHOP_POLICIES + [extra], OBJECT_POLICIES, spec)

    prefix = "educates-audit-" if rules.get("action") == "audit" else "educates-deny-"
    exclude = rules.get("exclude", [])

    # An object a workshop user creates in a session namespace falls under the
    # copies of the workshop policies.
    assert _applied_copies(docs, dict(SESSION_NAMESPACE_LABELS, **rule_labels), {}) == {
        prefix + name for name in _names(WORKSHOP_POLICIES) + ["extra-rule"] if name not in exclude
    }

    # An object session-manager creates from the workshop definition, here in
    # the workshop namespace, falls under the copies of the workshop object
    # policies.
    assert _applied_copies(
        docs, WORKSHOP_NAMESPACE_LABELS, dict(ENVIRONMENT_LABELS, **rule_labels)
    ) == {prefix + name for name in _names(OBJECT_POLICIES) if name not in exclude}


def test_copies_enforce_every_rule_without_the_rule_labels(tmp_path):
    docs = _render(tmp_path)

    assert _applied_copies(docs, SESSION_NAMESPACE_LABELS, {}) == {
        "educates-deny-" + name for name in _names(WORKSHOP_POLICIES)
    }
    assert _applied_copies(docs, WORKSHOP_NAMESPACE_LABELS, ENVIRONMENT_LABELS) == {
        "educates-deny-" + name for name in _names(OBJECT_POLICIES)
    }


def test_copies_leave_other_namespaces_and_objects_alone(tmp_path):
    docs = _render(tmp_path)

    assert _applied_copies(docs, {"kubernetes.io/metadata.name": "default"}, {}) == set()


def test_copies_keep_the_selector_of_their_rule(tmp_path):
    extra = _extra_policy("extra-rule")
    own = {"key": "example.com/tier", "operator": "In", "values": ["frontend"]}
    extra["spec"]["matchConstraints"]["namespaceSelector"] = {"matchExpressions": [own]}

    docs = _render(tmp_path, [extra])

    frontend = dict(SESSION_NAMESPACE_LABELS, **{"example.com/tier": "frontend"})
    assert "educates-deny-extra-rule" in _applied_copies(docs, frontend, {})
    assert "educates-deny-extra-rule" not in _applied_copies(docs, SESSION_NAMESPACE_LABELS, {})


def test_copies_take_their_action_from_their_name(tmp_path):
    # The bundled files keep the action upstream gives them, Audit for most.
    docs = _render(tmp_path)

    for doc in docs:
        if doc["kind"] != "ValidatingPolicy":
            continue
        action = "Deny" if doc["metadata"]["name"].startswith("educates-deny-") else "Audit"
        assert doc["spec"]["validationActions"] == [action], doc["metadata"]["name"]


def test_copies_keep_the_annotations_of_their_rule(tmp_path):
    docs = {doc["metadata"]["name"]: doc for doc in _render(tmp_path)}

    for policy in WORKSHOP_POLICIES + OBJECT_POLICIES:
        title = policy["metadata"]["annotations"]["policies.kyverno.io/title"]
        for prefix in ("educates-deny-", "educates-audit-"):
            copy = docs[prefix + policy["metadata"]["name"]]
            assert copy["metadata"]["annotations"]["policies.kyverno.io/title"] == title
            assert copy["metadata"]["labels"]["app.kubernetes.io/part-of"] == "educates"


def test_rule_names_fit_the_report_label_of_their_copies(tmp_path):
    # Kyverno labels the reports of a copy vpol.kyverno.io/<copy name>, and
    # the name part of a label key may have at most 63 characters.
    longest = "r" * 48
    docs = _render(tmp_path, [_extra_policy(longest)])
    assert max(len(doc["metadata"]["name"]) for doc in docs if doc["kind"] == "ValidatingPolicy") == 63

    too_long = "r" * 49
    result = _helm_template(tmp_path, [_extra_policy(too_long)])
    assert result.returncode != 0
    assert too_long in result.stderr
    assert "48" in result.stderr

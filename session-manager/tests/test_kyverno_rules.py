"""Unit tests for the Kyverno workshop security rules.

Exercises the testable cores of ``handlers.kyverno_rules`` directly with
synthetic policy documents so no cluster or config Secret is needed.
``handlers`` is imported as an implicit namespace package (the repo root
of session-manager is added to sys.path by conftest.py).
"""

import os
import glob

import pytest
import yaml

from handlers.kyverno_rules import (
    CLUSTER_ADMIN_BINDING_RULE,
    _cluster_admin_role_refusal,
    _environment_rules,
    _security_rule_labels,
    _shared_rule_copies,
    merge_security_rule_labels,
    policy_admission_ready,
)

ENV = "lab-test-w01"

SESSION_SELECTOR_KEYS = {
    "training.educates.dev/environment.name",
    "training.educates.dev/component",
}


def _validating_policy(name, action_default="Audit"):
    return {
        "apiVersion": "policies.kyverno.io/v1alpha1",
        "kind": "ValidatingPolicy",
        "metadata": {"name": name},
        "spec": {
            "validationActions": [action_default],
            "matchConstraints": {
                "resourceRules": [
                    {
                        "apiGroups": [""],
                        "apiVersions": ["v1"],
                        "operations": ["CREATE", "UPDATE"],
                        "resources": ["pods"],
                    }
                ]
            },
            "validations": [{"expression": "true", "message": "ok"}],
        },
    }


def _cluster_policy(name):
    return {
        "apiVersion": "kyverno.io/v1",
        "kind": "ClusterPolicy",
        "metadata": {"name": name},
        "spec": {
            "rules": [
                {
                    "name": name,
                    "match": {"resources": {"kinds": ["Pod"]}},
                    "validate": {"message": "no", "pattern": {}},
                }
            ]
        },
    }


def _selector_keys(namespace_selector):
    return {e["key"] for e in namespace_selector["matchExpressions"]}


def test_legacy_cluster_policy_still_merged_with_warning(caplog):
    import logging

    with caplog.at_level(logging.WARNING, logger="educates.kyverno_rules"):
        out = _environment_rules([_cluster_policy("legacy-rule")], {}, ENV)

    assert len(out) == 1
    obj = out[0]
    assert obj["kind"] == "ClusterPolicy"
    assert obj["metadata"]["name"] == f"educates-environment-{ENV}"
    assert obj["spec"]["validationFailureAction"] == "Enforce"
    resources = obj["spec"]["rules"][0]["match"]["resources"]
    assert _selector_keys(resources["namespaceSelector"]) == SESSION_SELECTOR_KEYS
    assert any("deprecated" in r.message.lower() for r in caplog.records)


def test_unsupported_kind_skipped_with_warning(caplog):
    import logging

    weird = {"kind": "SomethingElse", "metadata": {"name": "weird"}, "spec": {}}
    with caplog.at_level(logging.WARNING, logger="educates.kyverno_rules"):
        out = _environment_rules([weird], {}, ENV)

    assert out == []
    assert any("unsupported kind" in r.message.lower() for r in caplog.records)


# Bundled workshop object policies.

POLICIES_DIR = os.path.join(
    os.path.dirname(__file__),
    "..",
    "..",
    "installer",
    "charts",
    "educates-training-platform",
    "charts",
    "session-manager",
    "files",
    "kyverno-policies",
)


def _rbac_policy(name, action_default="Audit"):
    policy = _validating_policy(name, action_default)
    policy["spec"]["matchConstraints"]["resourceRules"] = [
        {
            "apiGroups": ["rbac.authorization.k8s.io"],
            "apiVersions": ["v1"],
            "operations": ["CREATE", "UPDATE"],
            "resources": ["rolebindings", "clusterrolebindings"],
        }
    ]
    return policy


def _rules_spec(**rules):
    return {"session": {"namespaces": {"security": {"rules": rules}}}}


def _bundled_names(directory):
    names = []
    for path in sorted(glob.glob(os.path.join(POLICIES_DIR, directory, "*.yaml"))):
        with open(path) as fp:
            for policy in yaml.safe_load_all(fp):
                if policy:
                    assert policy["kind"] == "ValidatingPolicy", path
                    names.append(policy["metadata"]["name"])
    return names


def test_bundled_object_policy_names():
    # Workshops exclude a rule by its name, and the shared copies are named
    # after it, so the names are a contract with workshops.
    names = _bundled_names("workshop-object-policies")
    assert sorted(names) == ["restrict-binding-clusteradmin", "restrict-wildcard-roles"]
    assert CLUSTER_ADMIN_BINDING_RULE in names

    # Copies of both sets share one name space.
    assert not set(names) & set(_bundled_names("workshop-policies"))


# A workshop asking session-manager to bind cluster-admin in a session
# namespace is refused when the cluster-admin binding rule would refuse the
# binding.

OBJECT_POLICIES = [_rbac_policy(CLUSTER_ADMIN_BINDING_RULE)]


def _namespaces_spec(namespaces=None, objects=None, **rules):
    session = {"namespaces": dict(namespaces or {}, security={"rules": rules})}
    if objects is not None:
        session["objects"] = objects
    return {"session": session}


def _namespace_object(name, role):
    return {
        "apiVersion": "v1",
        "kind": "Namespace",
        "metadata": {
            "name": name,
            "annotations": {"training.educates.dev/session.role": role},
        },
    }


def test_refuses_cluster_admin_session_role():
    spec = _namespaces_spec({"role": "cluster-admin"})
    refusal = _cluster_admin_role_refusal(OBJECT_POLICIES, spec)

    assert refusal is not None
    assert "session.namespaces.role" in refusal
    assert CLUSTER_ADMIN_BINDING_RULE in refusal
    assert "session.namespaces.security.rules.exclude" in refusal


def test_refuses_cluster_admin_secondary_namespace_role():
    spec = _namespaces_spec(
        {"secondary": [{"name": "$(session_namespace)-a"}, {"name": "$(session_namespace)-b", "role": "cluster-admin"}]}
    )
    refusal = _cluster_admin_role_refusal(OBJECT_POLICIES, spec)

    assert refusal is not None
    assert "session.namespaces.secondary[1].role" in refusal


def test_refuses_cluster_admin_namespace_annotation_in_session_objects():
    spec = _namespaces_spec(
        objects=[
            _namespace_object("$(session_namespace)-x", "cluster-admin"),
            _namespace_object("$(session_namespace)-y", "edit"),
        ]
    )
    refusal = _cluster_admin_role_refusal(OBJECT_POLICIES, spec)

    assert refusal is not None
    assert "Namespace $(session_namespace)-x" in refusal
    assert "$(session_namespace)-y" not in refusal


@pytest.mark.parametrize(
    "spec",
    [
        _namespaces_spec({"role": "cluster-admin"}, exclude=[CLUSTER_ADMIN_BINDING_RULE]),
        _namespaces_spec({"role": "cluster-admin"}, action="audit"),
        _namespaces_spec({"role": "admin"}),
        _namespaces_spec({"role": "custom"}),
        _namespaces_spec(objects=[_namespace_object("$(session_namespace)-x", "view")]),
        {},
    ],
    ids=["excluded", "audit", "admin", "custom", "annotation-view", "empty"],
)
def test_admits_workshop_the_rule_would_not_refuse(spec):
    assert _cluster_admin_role_refusal(OBJECT_POLICIES, spec) is None


def test_admits_cluster_admin_role_when_the_rule_is_not_bundled():
    spec = _namespaces_spec({"role": "cluster-admin"})
    assert _cluster_admin_role_refusal([], spec) is None
    assert _cluster_admin_role_refusal([_rbac_policy("restrict-wildcard-roles")], spec) is None


# Kyverno enforces a policy only once it has configured it in its admission
# webhook.


def _vpol_status(**conditions):
    return {
        "conditionStatus": {
            "conditions": [
                {"type": kind, "status": status} for kind, status in conditions.items()
            ],
            "ready": all(status == "True" for status in conditions.values()),
        }
    }


@pytest.mark.parametrize(
    "status, configured",
    [
        (_vpol_status(WebhookConfigured="True", RBACPermissionsGranted="True"), True),
        # The reports controller cannot read the kinds the policy matches, so
        # Kyverno reports it not ready, yet admission enforces it.
        (_vpol_status(WebhookConfigured="True", RBACPermissionsGranted="False"), True),
        (_vpol_status(WebhookConfigured="False", RBACPermissionsGranted="True"), False),
        (_vpol_status(RBACPermissionsGranted="True"), False),
        ({"conditionStatus": {}}, False),
        (None, False),
    ],
    ids=["ready", "no-reporting-permissions", "webhook-not-configured", "webhook-unknown", "no-conditions", "no-status"],
)
def test_validating_policy_admission_readiness(status, configured):
    policy = {"kind": "ValidatingPolicy", "metadata": {"name": "p"}}
    if status is not None:
        policy["status"] = status
    assert policy_admission_ready(policy) is configured


@pytest.mark.parametrize(
    "conditions, configured",
    [
        ([{"type": "Ready", "status": "True"}], True),
        ([{"type": "Ready", "status": "False"}], False),
        ([{"type": "Other", "status": "True"}], False),
        ([], False),
    ],
    ids=["ready", "not-ready", "other-condition", "no-conditions"],
)
def test_cluster_policy_admission_readiness(conditions, configured):
    policy = {"kind": "ClusterPolicy", "metadata": {"name": "p"}, "status": {"conditions": conditions}}
    assert policy_admission_ready(policy) is configured


# The shared copies of the ValidatingPolicy workshop rules select session
# namespaces and workshop objects by labels session-manager puts on them: the
# workshop's rules action, and one label for each rule the workshop excludes.

ACTION_LABEL = "training.educates.dev/security-rules.action"


def test_rule_labels_default_to_enforce():
    labels = _security_rule_labels([_validating_policy("p")], [], {})
    assert labels == {ACTION_LABEL: "enforce"}


def test_rule_labels_are_none_without_workshop_rules():
    # The chart gives session-manager no workshop rules unless Kyverno is the
    # workshop policy engine, and a legacy ClusterPolicy has no shared copy to
    # select anything.
    spec = _rules_spec(action="audit", exclude=["legacy-rule"])
    assert _security_rule_labels([], [], spec) == {}
    assert _security_rule_labels([_cluster_policy("legacy-rule")], [], spec) == {}


@pytest.mark.parametrize("action", ["enforce", "audit"])
def test_rule_labels_give_the_workshop_action(action):
    labels = _security_rule_labels([_validating_policy("p")], [], _rules_spec(action=action))
    assert labels[ACTION_LABEL] == action


def test_rule_labels_mark_each_excluded_rule():
    spec = _rules_spec(exclude=["session-rule", "restrict-binding-clusteradmin"])
    labels = _security_rule_labels(
        [_validating_policy("session-rule"), _validating_policy("other-rule")],
        [_rbac_policy("restrict-binding-clusteradmin")],
        spec,
    )
    assert labels == {
        ACTION_LABEL: "enforce",
        "security-rules.training.educates.dev/session-rule": "excluded",
        "security-rules.training.educates.dev/restrict-binding-clusteradmin": "excluded",
    }


def test_rule_labels_skip_names_without_a_shared_copy():
    # A name no rule has, and a legacy ClusterPolicy, which has a copy of its
    # own for each workshop environment, get no label. A label key must also
    # be valid, which a name the workshop made up need not be.
    spec = _rules_spec(exclude=["No Such Rule!", "legacy-rule"])
    labels = _security_rule_labels(
        [_validating_policy("session-rule"), _cluster_policy("legacy-rule")], [], spec
    )
    assert labels == {ACTION_LABEL: "enforce"}


def test_merged_rule_labels_replace_those_a_workshop_sets():
    # A workshop object carrying rule labels of its own must not choose which
    # rules apply to it: only those of its workshop's definition count.
    labels = {
        "app": "example",
        ACTION_LABEL: "audit",
        "security-rules.training.educates.dev/restrict-nodeport": "excluded",
    }
    rule_labels = {
        ACTION_LABEL: "enforce",
        "security-rules.training.educates.dev/restrict-wildcard-roles": "excluded",
    }

    assert merge_security_rule_labels(labels, rule_labels) == {
        "app": "example",
        ACTION_LABEL: "enforce",
        "security-rules.training.educates.dev/restrict-wildcard-roles": "excluded",
    }


# The session-manager chart renders two shared copies of each ValidatingPolicy
# workshop rule, educates-deny-<rule> and educates-audit-<rule>. A workshop
# environment waits for those its sessions fall under to be configured.


def _copy_names(copies):
    return sorted(copy["metadata"]["name"] for copy in copies)


def test_enforcing_workshop_waits_on_the_deny_copies():
    copies = _shared_rule_copies(
        [_validating_policy("session-rule")], [_rbac_policy("object-rule")], {}
    )

    assert _copy_names(copies) == ["educates-deny-object-rule", "educates-deny-session-rule"]
    for copy in copies:
        assert copy["apiVersion"] == "policies.kyverno.io/v1alpha1"
        assert copy["kind"] == "ValidatingPolicy"


def test_auditing_workshop_waits_on_the_audit_copies():
    copies = _shared_rule_copies(
        [_validating_policy("session-rule")],
        [_rbac_policy("object-rule")],
        _rules_spec(action="audit"),
    )
    assert _copy_names(copies) == ["educates-audit-object-rule", "educates-audit-session-rule"]


def test_workshop_waits_on_no_copy_of_an_excluded_rule():
    copies = _shared_rule_copies(
        [_validating_policy("session-rule"), _cluster_policy("legacy-rule")],
        [_rbac_policy("object-rule")],
        _rules_spec(exclude=["object-rule"]),
    )
    assert _copy_names(copies) == ["educates-deny-session-rule"]


def test_validating_policy_rules_get_no_copy_per_environment():
    out = _environment_rules(
        [_validating_policy("session-rule"), _cluster_policy("legacy-rule")], {}, ENV
    )
    assert [o["kind"] for o in out] == ["ClusterPolicy"]

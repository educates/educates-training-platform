"""Unit tests for per-workshop Kyverno policy scoping.

Exercises the testable core, ``_environment_rules``, directly with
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


def test_validating_policy_is_scoped_per_environment():
    out = _environment_rules([_validating_policy("disallow-host-path")], {}, ENV)

    assert len(out) == 1
    obj = out[0]
    assert obj["kind"] == "ValidatingPolicy"
    assert obj["apiVersion"] == "policies.kyverno.io/v1alpha1"
    assert obj["metadata"]["name"] == f"educates-environment-{ENV}-disallow-host-path"

    selector = obj["spec"]["matchConstraints"]["namespaceSelector"]
    assert _selector_keys(selector) == SESSION_SELECTOR_KEYS
    env_expr = next(
        e for e in selector["matchExpressions"]
        if e["key"] == "training.educates.dev/environment.name"
    )
    assert env_expr["values"] == [ENV]


@pytest.mark.parametrize(
    "rules, bundled_action, expected",
    [
        ({}, "Audit", ["Deny"]),
        ({"action": "enforce"}, "Audit", ["Deny"]),
        ({"action": "audit"}, "Deny", ["Audit"]),
    ],
    ids=["unset", "enforce", "audit"],
)
def test_action_maps_to_validation_actions(rules, bundled_action, expected):
    # Each action the Workshop CRD accepts, and none set. The workshop's
    # action overrides the bundled policy's own validationActions.
    spec = {"session": {"namespaces": {"security": {"rules": rules}}}}
    out = _environment_rules([_validating_policy("p", bundled_action)], spec, ENV)
    assert out[0]["spec"]["validationActions"] == expected


def test_exclude_skips_validating_policy():
    spec = {"session": {"namespaces": {"security": {"rules": {"exclude": ["p"]}}}}}
    out = _environment_rules([_validating_policy("p"), _validating_policy("q")], spec, ENV)
    names = [o["metadata"]["name"] for o in out]
    assert names == [f"educates-environment-{ENV}-q"]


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


def test_mixed_stream_returns_both_shapes():
    out = _environment_rules(
        [_validating_policy("vp"), _cluster_policy("cp")], {}, ENV
    )
    kinds = sorted(o["kind"] for o in out)
    assert kinds == ["ClusterPolicy", "ValidatingPolicy"]


def test_unsupported_kind_skipped_with_warning(caplog):
    import logging

    weird = {"kind": "SomethingElse", "metadata": {"name": "weird"}, "spec": {}}
    with caplog.at_level(logging.WARNING, logger="educates.kyverno_rules"):
        out = _environment_rules([weird], {}, ENV)

    assert out == []
    assert any("unsupported kind" in r.message.lower() for r in caplog.records)


# Bundled workshop object policies: each environment's copy is scoped to the
# objects carrying the environment's label, not to its session namespaces.

OBJECT_SELECTOR_KEYS = {"training.educates.dev/environment.name"}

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


def test_object_policy_is_scoped_by_environment_label():
    out = _environment_rules([], {}, ENV, [_rbac_policy("restrict-binding-clusteradmin")])

    assert len(out) == 1
    obj = out[0]
    assert obj["kind"] == "ValidatingPolicy"
    assert obj["metadata"]["name"] == (
        f"educates-environment-{ENV}-restrict-binding-clusteradmin"
    )

    match_constraints = obj["spec"]["matchConstraints"]
    assert "namespaceSelector" not in match_constraints
    selector = match_constraints["objectSelector"]
    assert _selector_keys(selector) == OBJECT_SELECTOR_KEYS
    assert selector["matchExpressions"][0]["operator"] == "In"
    assert selector["matchExpressions"][0]["values"] == [ENV]


def test_object_policy_keeps_its_own_object_selector():
    policy = _rbac_policy("p")
    own = {"key": "example.com/kind", "operator": "Exists"}
    policy["spec"]["matchConstraints"]["objectSelector"] = {"matchExpressions": [own]}

    out = _environment_rules([], {}, ENV, [policy])

    expressions = out[0]["spec"]["matchConstraints"]["objectSelector"]["matchExpressions"]
    assert expressions[0] == own
    assert {e["key"] for e in expressions} == {"example.com/kind"} | OBJECT_SELECTOR_KEYS
    # The bundled policy itself is left untouched.
    assert policy["spec"]["matchConstraints"]["objectSelector"] == {"matchExpressions": [own]}


def test_each_stream_keeps_its_own_scoping():
    out = _environment_rules(
        [_validating_policy("session-rule")], {}, ENV, [_rbac_policy("object-rule")]
    )

    by_name = {o["metadata"]["name"]: o["spec"]["matchConstraints"] for o in out}
    session_rule = by_name[f"educates-environment-{ENV}-session-rule"]
    object_rule = by_name[f"educates-environment-{ENV}-object-rule"]

    assert _selector_keys(session_rule["namespaceSelector"]) == SESSION_SELECTOR_KEYS
    assert "objectSelector" not in session_rule
    assert _selector_keys(object_rule["objectSelector"]) == OBJECT_SELECTOR_KEYS
    assert "namespaceSelector" not in object_rule


@pytest.mark.parametrize(
    "rules, bundled_action, expected",
    [
        ({}, "Audit", ["Deny"]),
        ({"action": "enforce"}, "Audit", ["Deny"]),
        ({"action": "audit"}, "Deny", ["Audit"]),
    ],
    ids=["unset", "enforce", "audit"],
)
def test_object_policy_follows_the_workshop_action(rules, bundled_action, expected):
    out = _environment_rules([], _rules_spec(**rules), ENV, [_rbac_policy("p", bundled_action)])
    assert out[0]["spec"]["validationActions"] == expected


def test_exclude_skips_object_policy():
    spec = _rules_spec(exclude=["restrict-binding-clusteradmin"])
    out = _environment_rules(
        [_validating_policy("session-rule")],
        spec,
        ENV,
        [_rbac_policy("restrict-binding-clusteradmin"), _rbac_policy("restrict-wildcard-roles")],
    )
    names = sorted(o["metadata"]["name"] for o in out)
    assert names == [
        f"educates-environment-{ENV}-restrict-wildcard-roles",
        f"educates-environment-{ENV}-session-rule",
    ]


def test_object_stream_skips_legacy_cluster_policy_with_warning(caplog):
    import logging

    with caplog.at_level(logging.WARNING, logger="educates.kyverno_rules"):
        out = _environment_rules([], {}, ENV, [_cluster_policy("legacy-rule")])

    assert out == []
    assert any("unsupported kind" in r.message.lower() for r in caplog.records)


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
    # Workshops exclude a rule by its name, and the environment copies are
    # named after it, so the names are a contract with workshops.
    names = _bundled_names("workshop-object-policies")
    assert sorted(names) == ["restrict-binding-clusteradmin", "restrict-wildcard-roles"]
    assert CLUSTER_ADMIN_BINDING_RULE in names

    # Copies of both sets share a name space per environment.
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

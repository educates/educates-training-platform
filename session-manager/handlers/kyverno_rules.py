import os
import copy
import logging

import yaml

from wrapt import synchronized

from .helpers import xget

logger = logging.getLogger("educates.kyverno_rules")

# Bundled + user-supplied per-workshop policies, loaded from the
# educates-config Secret rendered by the session-manager chart. Our
# shipped rules are Kyverno ValidatingPolicy (policies.kyverno.io);
# user-supplied workshopSecurity.additionalKyvernoPolicies may still be
# the legacy ClusterPolicy (kyverno.io), which we keep scoping but
# deprecate.
kyverno_policies = []

if os.path.exists("/opt/app-root/config/kyverno-policies.yaml"):
    with open("/opt/app-root/config/kyverno-policies.yaml") as fp:
        kyverno_policies = list(yaml.load_all(fp.read(), Loader=yaml.Loader))

# Bundled per-workshop policies on the RBAC a workshop's objects may grant,
# loaded from their own key of the educates-config Secret. Each environment's
# copy is scoped to the objects carrying the environment's label, wherever
# they are, rather than to its session namespaces: a namespace selector never
# exempts a cluster-scoped object such as a ClusterRoleBinding, and the
# bindings a workshop makes often sit outside its session namespaces.
kyverno_object_policies = []

if os.path.exists("/opt/app-root/config/kyverno-object-policies.yaml"):
    with open("/opt/app-root/config/kyverno-object-policies.yaml") as fp:
        kyverno_object_policies = list(yaml.load_all(fp.read(), Loader=yaml.Loader))

# The bundled rule refusing bindings to cluster-admin. A workshop asking
# session-manager to bind cluster-admin in a session namespace falls under it
# too, and is refused when its workshop environment is created.
CLUSTER_ADMIN_BINDING_RULE = "restrict-binding-clusteradmin"

# Kinds in the policies.kyverno.io group whose per-workshop scoping is a
# matchConstraints.namespaceSelector injection (all VAP-shaped). We ship
# ValidatingPolicy today; MutatingPolicy and the other new Policy types
# share the same matchConstraints shape and can be added here when we
# start shipping them.
NEW_POLICY_KINDS = frozenset({"ValidatingPolicy"})


def _session_namespace_selector(environment_name):
    """Selector restricting a policy to a workshop environment's session
    namespaces — the same expressions the legacy path injected into
    ClusterPolicy `match` blocks."""
    return {
        "matchExpressions": [
            {
                "key": "training.educates.dev/environment.name",
                "operator": "In",
                "values": [environment_name],
            },
            {
                "key": "training.educates.dev/component",
                "operator": "In",
                "values": ["session"],
            },
        ]
    }


def _environment_object_selector(environment_name):
    """Selector restricting a policy to the objects session-manager creates
    for a workshop environment, which all carry the environment's name as a
    label, in any namespace or none."""
    return {
        "matchExpressions": [
            {
                "key": "training.educates.dev/environment.name",
                "operator": "In",
                "values": [environment_name],
            },
        ]
    }


def _validation_actions(action):
    """Map the workshop rules action onto ValidatingPolicy
    spec.validationActions: enforce blocks (Deny) and audit only records
    (Audit). The Workshop CRD gives the action in lower case and the
    default here is capitalised, so it is compared case-insensitively."""
    if action.lower() == "audit":
        return ["Audit"]
    return ["Deny"]


def _scoped_validating_policy(
    policy, workshop_spec, environment_name, selector_field="namespaceSelector"
):
    """Build a per-environment copy of a new-style Policy. With
    selector_field namespaceSelector, the copy is scoped to the environment's
    session namespaces; with objectSelector, to the objects carrying the
    environment's label. Returns None when the policy is excluded."""
    action = xget(workshop_spec, "session.namespaces.security.rules.action", "Enforce")
    exclude = xget(workshop_spec, "session.namespaces.security.rules.exclude", [])

    policy_name = xget(policy, "metadata.name")
    if policy_name in exclude:
        return None

    spec = copy.deepcopy(xget(policy, "spec", {}))

    if selector_field == "objectSelector":
        selector = _environment_object_selector(environment_name)
    else:
        selector = _session_namespace_selector(environment_name)

    # Inject the selector. Append to any selector the source policy already
    # carries (AND semantics) rather than replace it.
    match_constraints = spec.setdefault("matchConstraints", {})
    existing_selector = match_constraints.setdefault(selector_field, {})
    expressions = existing_selector.setdefault("matchExpressions", [])
    expressions.extend(selector["matchExpressions"])

    # The workshop's rules action governs, overriding the bundled policy's
    # own validationActions (matching the legacy validationFailureAction
    # behaviour).
    if policy.get("kind") == "ValidatingPolicy":
        spec["validationActions"] = _validation_actions(action)

    return {
        "apiVersion": policy["apiVersion"],
        "kind": policy["kind"],
        "metadata": {
            "name": f"educates-environment-{environment_name}-{policy_name}",
        },
        "spec": spec,
    }


def _scoped_cluster_policy_rules(policy, workshop_spec, environment_name):
    """Legacy ClusterPolicy path (deprecated): pull each rule out, add a
    session-namespace selector to its match targets, and return the rules
    to be merged into one per-environment ClusterPolicy. Emits a
    deprecation warning."""
    exclude = xget(workshop_spec, "session.namespaces.security.rules.exclude", [])

    policy_name = xget(policy, "metadata.name")

    logger.warning(
        "Workshop Kyverno ClusterPolicy %r is deprecated; migrate it to a "
        "ValidatingPolicy (policies.kyverno.io). ClusterPolicy is deprecated "
        "in Kyverno 1.18 and removed in 1.20, and Educates will drop support "
        "for workshop-provided ClusterPolicies on the same timeline.",
        policy_name,
    )

    if policy_name in exclude:
        return []

    policy_rules = xget(policy, "spec.rules", [])
    rules = []

    for index, rule in enumerate(policy_rules, start=1):
        rule = copy.deepcopy(rule)

        if len(policy_rules) != 1:
            rule["name"] = f"{policy_name}/{index}"
        else:
            rule["name"] = policy_name

        # Add a namespace selector to each resource which is a target of the
        # rule, so the rule only applies to this environment's session
        # namespaces.
        resources = [condition.get("resources", {}) for condition in xget(rule, "match.all", [])]

        if not resources:
            resources = [condition.get("resources", {}) for condition in xget(rule, "match.any", [])]

        if not resources:
            resources = [xget(rule, "match.resources", {})]

        if not resources:
            continue

        for resource in resources:
            resource["namespaceSelector"] = _session_namespace_selector(environment_name)

        rules.append(rule)

    return rules


def _environment_rules(policies, workshop_spec, environment_name, object_policies=()):
    """Core, testable: turn the per-workshop policy streams into the
    environment-scoped policy objects to create. From policies, scoped to the
    environment's session namespaces, new-style Policy types each become
    their own scoped object and legacy ClusterPolicy rules are merged into a
    single ClusterPolicy as before. From object_policies, each new-style
    Policy becomes its own object scoped to the objects carrying the
    environment's label."""
    action = xget(workshop_spec, "session.namespaces.security.rules.action", "Enforce")

    objects = []
    cluster_policy_rules = []

    for policy in object_policies:
        if not policy:
            continue

        if policy.get("kind") in NEW_POLICY_KINDS:
            scoped = _scoped_validating_policy(
                policy, workshop_spec, environment_name, "objectSelector"
            )
            if scoped is not None:
                objects.append(scoped)
        else:
            logger.warning(
                "Ignoring bundled workshop object policy %r with unsupported "
                "kind %r; expected a policies.kyverno.io Policy type (e.g. "
                "ValidatingPolicy).",
                xget(policy, "metadata.name"),
                policy.get("kind"),
            )

    for policy in policies:
        if not policy:
            continue

        kind = policy.get("kind")

        if kind in NEW_POLICY_KINDS:
            scoped = _scoped_validating_policy(policy, workshop_spec, environment_name)
            if scoped is not None:
                objects.append(scoped)
        elif kind == "ClusterPolicy":
            cluster_policy_rules.extend(
                _scoped_cluster_policy_rules(policy, workshop_spec, environment_name)
            )
        else:
            logger.warning(
                "Ignoring workshop policy %r with unsupported kind %r; expected "
                "a policies.kyverno.io Policy type (e.g. ValidatingPolicy).",
                xget(policy, "metadata.name"),
                kind,
            )

    if cluster_policy_rules:
        objects.append(
            {
                "apiVersion": "kyverno.io/v1",
                "kind": "ClusterPolicy",
                "metadata": {
                    "name": f"educates-environment-{environment_name}",
                },
                "spec": {
                    "validationFailureAction": action,
                    "background": True,
                    "rules": cluster_policy_rules,
                },
            }
        )

    return objects


@synchronized
def kyverno_environment_rules(workshop_spec, environment_name):
    return _environment_rules(
        kyverno_policies, workshop_spec, environment_name, kyverno_object_policies
    )


def _cluster_admin_role_settings(workshop_spec):
    """Describe each setting by which a workshop asks session-manager to bind
    cluster-admin in a session namespace: the primary namespace's role, a
    secondary namespace's role, or the role annotation of a Namespace in
    session.objects."""
    settings = []

    namespaces = xget(workshop_spec, "session.namespaces", {})

    if namespaces.get("role") == "cluster-admin":
        settings.append("session.namespaces.role")

    for index, item in enumerate(namespaces.get("secondary") or []):
        if (item or {}).get("role") == "cluster-admin":
            settings.append(f"session.namespaces.secondary[{index}].role")

    for object_body in xget(workshop_spec, "session.objects", []) or []:
        object_body = object_body or {}

        if object_body.get("apiVersion") != "v1":
            continue

        if str(object_body.get("kind", "")).lower() != "namespace":
            continue

        annotations = xget(object_body, "metadata.annotations", {})

        if annotations.get("training.educates.dev/session.role") == "cluster-admin":
            settings.append(
                "the training.educates.dev/session.role annotation of Namespace "
                f"{xget(object_body, 'metadata.name')} in session.objects"
            )

    return settings


def _cluster_admin_role_refusal(object_policies, workshop_spec):
    """Core, testable: the reason to refuse a workshop which asks
    session-manager to bind cluster-admin in a session namespace, or None.
    Mirrors what the environment's copy of the cluster-admin binding rule
    would do to the binding: it refuses only when the rule is bundled, the
    workshop does not exclude it, and the workshop's action denies."""
    bundled = any(
        policy
        and policy.get("kind") in NEW_POLICY_KINDS
        and xget(policy, "metadata.name") == CLUSTER_ADMIN_BINDING_RULE
        for policy in object_policies
    )

    if not bundled:
        return None

    exclude = xget(workshop_spec, "session.namespaces.security.rules.exclude", [])

    if CLUSTER_ADMIN_BINDING_RULE in exclude:
        return None

    action = xget(workshop_spec, "session.namespaces.security.rules.action", "Enforce")

    if _validation_actions(action) != ["Deny"]:
        return None

    settings = _cluster_admin_role_settings(workshop_spec)

    if not settings:
        return None

    return (
        f"Workshop grants the cluster-admin role through {', '.join(settings)}, "
        f"which the workshop security rule {CLUSTER_ADMIN_BINDING_RULE} refuses. "
        f"To grant it, list {CLUSTER_ADMIN_BINDING_RULE} in "
        "session.namespaces.security.rules.exclude."
    )


def cluster_admin_role_refusal(workshop_spec):
    return _cluster_admin_role_refusal(kyverno_object_policies, workshop_spec)


def _condition_true(conditions, condition_type):
    for condition in conditions or []:
        if condition.get("type") == condition_type:
            return condition.get("status") == "True"
    return False


def policy_admission_ready(policy):
    """Whether Kyverno has configured a policy in its admission webhook, so
    that it is enforced. Kyverno enforces a new policy only once it has, so
    objects created before then are admitted unchecked.

    A new-style Policy reports it with its WebhookConfigured condition. Its
    status.conditionStatus.ready is not used: with background evaluation on,
    it also needs Kyverno's reports controller to be able to read every kind
    the policy matches, which admission does not. A legacy ClusterPolicy
    reports it with its Ready condition, which Kyverno's webhook controller
    sets."""
    kind = policy.get("kind")

    if kind in NEW_POLICY_KINDS:
        return _condition_true(
            xget(policy, "status.conditionStatus.conditions", []), "WebhookConfigured"
        )

    if kind == "ClusterPolicy":
        return _condition_true(xget(policy, "status.conditions", []), "Ready")

    return True

import os
import copy
import logging

import yaml

from wrapt import synchronized

from .helpers import xget

logger = logging.getLogger("educates.kyverno_rules")

# Bundled + user-supplied workshop policies, loaded from the educates-config
# Secret rendered by the session-manager chart. The chart also renders the
# copies of those of a new Policy type, such as ValidatingPolicy
# (policies.kyverno.io), which every workshop environment shares. A legacy
# ClusterPolicy (kyverno.io) in user-supplied
# workshopSecurity.additionalKyvernoPolicies is deprecated, and
# session-manager copies it for each workshop environment.
kyverno_policies = []

if os.path.exists("/opt/app-root/config/kyverno-policies.yaml"):
    with open("/opt/app-root/config/kyverno-policies.yaml") as fp:
        kyverno_policies = list(yaml.load_all(fp.read(), Loader=yaml.Loader))

# Bundled workshop policies on the RBAC a workshop's objects may grant,
# loaded from their own key of the educates-config Secret. The chart scopes
# their shared copies to the objects carrying an environment's label,
# wherever they are, rather than to session namespaces: a namespace selector
# never exempts a cluster-scoped object such as a ClusterRoleBinding, and the
# bindings a workshop makes often sit outside its session namespaces.
kyverno_object_policies = []

if os.path.exists("/opt/app-root/config/kyverno-object-policies.yaml"):
    with open("/opt/app-root/config/kyverno-object-policies.yaml") as fp:
        kyverno_object_policies = list(yaml.load_all(fp.read(), Loader=yaml.Loader))

# The bundled rule refusing bindings to cluster-admin. A workshop asking
# session-manager to bind cluster-admin in a session namespace falls under it
# too, and is refused when its workshop environment is created.
CLUSTER_ADMIN_BINDING_RULE = "restrict-binding-clusteradmin"

# Kinds in the policies.kyverno.io group which the chart renders shared
# copies of, scoped by matchConstraints selectors (all VAP-shaped). The other
# new Policy types, such as MutatingPolicy, share the same matchConstraints
# shape, and would be added both here and in the chart's
# kyverno-workshop-policies.yaml template.
NEW_POLICY_KINDS = frozenset({"ValidatingPolicy"})

# The label giving the workshop's rules action, enforce or audit, on its
# session namespaces and workshop objects.
SECURITY_RULES_ACTION_LABEL = "training.educates.dev/security-rules.action"

# The prefix of the label marking a rule the workshop excludes, followed by
# the rule's name.
EXCLUDED_SECURITY_RULE_LABEL_PREFIX = "security-rules.training.educates.dev/"

# The prefix of the name of each shared copy of a workshop rule, by the
# ValidatingPolicy action of the copy, followed by the rule's name. The
# kyverno-workshop-policies.yaml template of the session-manager chart renders
# the copies under these names.
SHARED_COPY_PREFIXES = {"Deny": "educates-deny-", "Audit": "educates-audit-"}


def _session_namespace_selector(environment_name):
    """Selector restricting a legacy ClusterPolicy rule to a workshop
    environment's session namespaces."""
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


def _validation_actions(action):
    """Map the workshop rules action onto ValidatingPolicy
    spec.validationActions: enforce blocks (Deny) and audit only records
    (Audit). The Workshop CRD gives the action in lower case and the
    default here is capitalised, so it is compared case-insensitively."""
    if action.lower() == "audit":
        return ["Audit"]
    return ["Deny"]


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


def _environment_rules(policies, workshop_spec, environment_name):
    """Core, testable: turn the workshop policy stream into the policy
    objects to create for one workshop environment. The rules of legacy
    ClusterPolicy policies are scoped to the environment's session namespaces
    and merged into a single ClusterPolicy. Policies of a new type get no copy
    per environment, as the session-manager chart renders copies of them
    shared by every workshop environment."""
    action = xget(workshop_spec, "session.namespaces.security.rules.action", "Enforce")

    objects = []
    cluster_policy_rules = []

    for policy in policies:
        if not policy:
            continue

        kind = policy.get("kind")

        if kind in NEW_POLICY_KINDS:
            continue

        if kind == "ClusterPolicy":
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


def _rules_with_shared_copies(policies, object_policies):
    """The workshop rules of a new Policy type, which the session-manager
    chart renders shared copies of."""
    return [
        policy
        for policy in list(policies) + list(object_policies)
        if policy and policy.get("kind") in NEW_POLICY_KINDS
    ]


def _security_rule_labels(policies, object_policies, workshop_spec):
    """Core, testable: the labels by which the shared copies of the workshop
    rules select a workshop's session namespaces and workshop objects: the
    workshop's rules action, and one label for each rule it excludes. There
    are none when no rule has shared copies."""
    rules = _rules_with_shared_copies(policies, object_policies)

    if not rules:
        return {}

    action = xget(workshop_spec, "session.namespaces.security.rules.action", "enforce")
    exclude = xget(workshop_spec, "session.namespaces.security.rules.exclude", [])

    labels = {SECURITY_RULES_ACTION_LABEL: action.lower()}

    for policy in rules:
        policy_name = xget(policy, "metadata.name")
        if policy_name in exclude:
            labels[f"{EXCLUDED_SECURITY_RULE_LABEL_PREFIX}{policy_name}"] = "excluded"

    return labels


def _shared_rule_copies(policies, object_policies, workshop_spec):
    """Core, testable: the shared copies of the workshop rules, as rendered
    by the session-manager chart, which apply to a workshop's session
    namespaces and workshop objects, each given by its apiVersion, kind and
    name."""
    action = xget(workshop_spec, "session.namespaces.security.rules.action", "enforce")
    exclude = xget(workshop_spec, "session.namespaces.security.rules.exclude", [])

    prefix = SHARED_COPY_PREFIXES[_validation_actions(action)[0]]

    copies = []

    for policy in _rules_with_shared_copies(policies, object_policies):
        policy_name = xget(policy, "metadata.name")
        if policy_name in exclude:
            continue

        copies.append(
            {
                "apiVersion": policy["apiVersion"],
                "kind": policy["kind"],
                "metadata": {"name": f"{prefix}{policy_name}"},
            }
        )

    return copies


def security_rule_labels(workshop_spec):
    return _security_rule_labels(kyverno_policies, kyverno_object_policies, workshop_spec)


def shared_rule_copies(workshop_spec):
    return _shared_rule_copies(kyverno_policies, kyverno_object_policies, workshop_spec)


def merge_security_rule_labels(labels, rule_labels):
    """Returns labels with rule_labels in place of any rule labels of their
    own, so a workshop object cannot choose which rules apply to it."""
    merged = {
        key: value
        for key, value in (labels or {}).items()
        if key != SECURITY_RULES_ACTION_LABEL
        and not key.startswith(EXCLUDED_SECURITY_RULE_LABEL_PREFIX)
    }
    merged.update(rule_labels)
    return merged


@synchronized
def kyverno_environment_rules(workshop_spec, environment_name):
    return _environment_rules(kyverno_policies, workshop_spec, environment_name)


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
    Mirrors what the copies of the cluster-admin binding rule would do to the
    binding: it refuses only when the rule is bundled, the workshop does not
    exclude it, and the workshop's action denies."""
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

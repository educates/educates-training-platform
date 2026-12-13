"""The labels a training portal sets on the workshop environments it creates.

A training portal labels each workshop environment it creates with its own
name, which an admission policy keeps it from setting to another portal's
name, so session-manager trusts the label to say which portal an environment
is for.

A training portal also labels the environment with the name it offers the
workshop under, the workshop's alias or the name of its Workshop resource.
No admission policy guards this label, so session-manager uses it only to
name the workshop to its workshop sessions, as WORKSHOP_ALIAS, and never to
decide what a portal may do.
"""

PORTAL_NAME_LABEL = "training.educates.dev/portal.name"
PORTAL_WORKSHOP_LABEL = "training.educates.dev/portal.workshop"


def portal_label(obj):
    """Returns the name of the training portal the object's portal label
    names, or an empty string when the object has no portal label.

    """

    return obj["metadata"].get("labels", {}).get(PORTAL_NAME_LABEL, "")


def workshop_alias(environment):
    """Returns the name the training portal offers the workshop environment's
    workshop under, which its portal workshop label holds: the workshop's
    alias, or the name of its Workshop resource when it has no alias. An
    environment no portal created has no such label, and its workshop goes by
    the name of its Workshop resource.

    """

    labels = environment["metadata"].get("labels", {})

    return labels.get(PORTAL_WORKSHOP_LABEL) or environment["spec"]["workshop"]["name"]

"""Unit tests for reading the labels a training portal sets on the workshop
environments it creates.

A training portal offers a Workshop under an alias, or under the name of the
Workshop resource when it gives none, and labels the workshop environment it
creates for it with that name.
"""

from handlers.portal_labels import workshop_alias


def _environment(workshop, labels=None):
    return {
        "apiVersion": "training.educates.dev/v1beta1",
        "kind": "WorkshopEnvironment",
        "metadata": {"name": "event-w01", "labels": labels or {}},
        "spec": {"workshop": {"name": workshop}},
    }


def test_workshop_alias_is_the_alias_the_portal_offers_the_workshop_under():
    environment = _environment(
        "lab-coding-sample",
        labels={
            "training.educates.dev/portal.name": "event",
            "training.educates.dev/portal.workshop": "lab-java-sample",
        },
    )

    assert workshop_alias(environment) == "lab-java-sample"


def test_workshop_alias_is_the_workshop_name_for_an_environment_no_portal_created():
    environment = _environment("lab-coding-sample")

    assert workshop_alias(environment) == "lab-coding-sample"


def test_workshop_alias_is_the_workshop_name_when_the_label_is_empty():
    environment = _environment(
        "lab-coding-sample",
        labels={"training.educates.dev/portal.workshop": ""},
    )

    assert workshop_alias(environment) == "lab-coding-sample"

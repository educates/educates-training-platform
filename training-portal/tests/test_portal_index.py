"""Unit tests for choosing the portal index, the URL of the external site
listing workshops which the training portal redirects its users to.

The workshop catalog redirects to the portal index, so a portal index leading
back to the training portal would redirect the browser for ever.
"""

from project.portal_index import external_portal_index

PORTAL_HOSTNAME = "lab-ui.educates.test"


def test_ignores_a_path_on_the_training_portal():
    assert external_portal_index("/", PORTAL_HOSTNAME) is None
    assert external_portal_index("/workshops/catalog/", PORTAL_HOSTNAME) is None


def test_ignores_a_url_of_the_training_portal():
    for portal_index in (
        "https://lab-ui.educates.test",
        "https://lab-ui.educates.test/",
        "http://lab-ui.educates.test/workshops/catalog/?notification=x",
        "https://lab-ui.educates.test:443/",
        "https://LAB-UI.educates.test/",
        "//lab-ui.educates.test/",
    ):
        assert external_portal_index(portal_index, PORTAL_HOSTNAME) is None


def test_keeps_the_url_of_another_site():
    for portal_index in (
        "https://hub.test/",
        "https://hub.test/workshops/?category=kubernetes",
        "https://educates.test/",
        "https://other-ui.educates.test/",
        "https://hub.test/?from=lab-ui.educates.test",
    ):
        assert external_portal_index(portal_index, PORTAL_HOSTNAME) == portal_index


def test_compares_hostnames_ignoring_the_case_of_the_portal_hostname():
    assert external_portal_index("https://lab.test/", "Lab.test") is None


def test_ignores_a_portal_index_which_is_not_set():
    assert external_portal_index(None, PORTAL_HOSTNAME) is None
    assert external_portal_index("", PORTAL_HOSTNAME) is None


def test_ignores_a_malformed_url():
    assert external_portal_index("https://[hub.test/", PORTAL_HOSTNAME) is None
    assert external_portal_index("hub.test", PORTAL_HOSTNAME) is None

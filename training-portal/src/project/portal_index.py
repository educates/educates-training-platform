"""Decides whether the training portal redirects its users to its portal index."""

from urllib.parse import urlsplit


def external_portal_index(portal_index, portal_hostname):
    """Returns the portal index when it is the URL of a site other than the
    training portal, and None otherwise. The workshop catalog redirects to the
    portal index, so one leading back to the training portal, as a path or a
    URL with its hostname does, would redirect the browser for ever.

    """

    try:
        hostname = urlsplit(portal_index or "").hostname
    except ValueError:
        return None

    if not hostname or hostname == portal_hostname.lower():
        return None

    return portal_index

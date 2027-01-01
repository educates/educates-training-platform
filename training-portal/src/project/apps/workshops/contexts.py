"""Context processors for setting variables available in templates.

"""

import os

from django.conf import settings

from project.theme_icons import theme_icons


def theme_head_html():
    """Returns the HTML the Theme adds to the head of each page, or an empty
    string when the Theme has none. It is read each time, since the file changes
    when the secret of the Theme does.

    """

    try:
        with open(
            os.path.join(settings.THEME_DIR, "training-portal.html"), encoding="utf-8"
        ) as fp:
            return fp.read()
    except (OSError, UnicodeError):
        return ""


def portal(request):
    """Adds context variables for portal configuration."""

    context = {}
    context["portal_title"] = settings.PORTAL_TITLE
    context["portal_logo"] = settings.PORTAL_LOGO
    context["portal_head_html"] = theme_head_html()
    context["theme_icons"] = theme_icons(settings.THEME_DIR)
    context["google_tracking_id"] = settings.GOOGLE_TRACKING_ID
    context["clarity_tracking_id"] = settings.CLARITY_TRACKING_ID
    context["amplitude_tracking_id"] = settings.AMPLITUDE_TRACKING_ID
    context["training_portal"] = settings.TRAINING_PORTAL
    context["ingress_domain"] = settings.INGRESS_DOMAIN
    context["ingress_protocol"] = settings.INGRESS_PROTOCOL
    return context

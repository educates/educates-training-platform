import os
import logging

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

logging.basicConfig(level=logging.INFO)

logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
logging.getLogger("kopf.activities.probe").setLevel(logging.WARNING)
logging.getLogger("kopf.objects").setLevel(logging.WARNING)
logging.getLogger("oauth2_provider.models").setLevel(logging.WARNING)

logger = logging.getLogger("educates")
logger.setLevel(os.environ.get("LOG_LEVEL", "INFO").upper())

logger.info(
    "Logging level set to %s.", logging.getLevelName(logger.getEffectiveLevel())
)


# Normal Django WSGI application entrypoint.

from django.core.wsgi import get_wsgi_application

application = get_wsgi_application()

# Warn of a portal index which the settings ignore. The settings are loaded
# several times as the container starts, and this module only once.

from django.conf import settings

if os.environ.get("PORTAL_INDEX") and not settings.PORTAL_INDEX:
    logger.warning(
        "Ignoring portal index %s, as it is not the URL of a site other than "
        "the training portal. Users will see the list of workshops of the "
        "training portal.",
        os.environ["PORTAL_INDEX"],
    )

# Initialize training portal operator.

from project.apps.workshops.manager.portal import initialize_portal

initialize_portal()

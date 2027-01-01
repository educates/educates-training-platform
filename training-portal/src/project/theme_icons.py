"""Finds the icons a Theme gives the browser tab of the training portal's pages.

"""

import os

# The icons a Theme can hold, as the attributes of the link to each. A page
# links them in this order. The size keeps browsers which would otherwise take
# an ICO file over an SVG one from doing so.

THEME_ICONS = (
    {"name": "favicon.ico", "sizes": "32x32"},
    {"name": "favicon.png", "type": "image/png"},
    {"name": "favicon.svg", "type": "image/svg+xml"},
)


def theme_icons(theme_directory):
    """Returns the icons the Theme in the directory holds. An empty file counts
    as none, since a Theme can leave any of its files empty.

    """

    def holds(name):
        try:
            return os.path.getsize(os.path.join(theme_directory, name)) > 0
        except OSError:
            return False

    return [icon for icon in THEME_ICONS if holds(icon["name"])]

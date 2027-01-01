"""Renders pages of the training portal from the portal's own templates, with
stand-in data in place of a database and a cluster.

It is given JSON on its standard input: the `portal` directory of a checkout,
the `html` of a Theme, and the `addresses` of the pages, as the portal serves
them. It prints JSON which has, by its address, each `page`, or the `problem`
which leaves it without one.

The settings, the context processors and the templates are the portal's own.
So are the views of the login and registration pages, which come from Django
and django-registration. The other views need the portal's database, so those
below stand in for them, and give the templates what they do.

Django passes over a value which a template uses and isn't given, so that
nothing shows. Here it is a problem of the page, which names the template, so
that a page can't part ways with the portal's own unnoticed.
"""

import json
import os
import runpy
import shutil
import sys
import traceback
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import urlsplit

import django
import django.urls
from csp.utils import build_policy
from django.conf import settings
from django.http import HttpResponse
from django.shortcuts import render
from django.template.base import Node, Variable, VariableDoesNotExist
from django.test import RequestFactory
from django.urls import NoReverseMatch, include, path, resolve

given = json.load(sys.stdin.buffer)
portal = Path(given["portal"])
source = portal / "src"

# The Theme's HTML, in a file as the portal reads it. The directory is removed
# when the script ends.
theme_directory = TemporaryDirectory()
Path(theme_directory.name, "training-portal.html").write_text(given["html"], encoding="utf-8")


def portal_settings():
    """The portal's own settings, as they are when its deployment sets nothing.

    They are run from a copy, since they write a secret key beside them, with
    the modules next to them, which they import from.
    """

    with (
        TemporaryDirectory() as directory,
        patch.dict(os.environ, {"TRAINING_PORTAL": "theme-tuner"}, clear=True),
        patch.object(sys, "path", [str(Path(directory, "src")), *sys.path]),
    ):
        copy = Path(directory, "src/project")
        copy.mkdir(parents=True)
        Path(directory, "data").mkdir()
        for module in (source / "project").glob("*.py"):
            shutil.copy(module, copy)
        own = {
            name: value
            for name, value in runpy.run_module("project.settings").items()
            if name.isupper()
        }

    # What the portal's own modules are imported from next is its sources.
    for name in [name for name in sys.modules if name.partition(".")[0] == "project"]:
        del sys.modules[name]

    [templates] = own["TEMPLATES"]
    apps = [
        app for app in own["INSTALLED_APPS"] if app.startswith(("django.", "crispy_"))
    ]
    directories = [
        source / "project/templates",
        source / "project/apps/workshops/templates",
    ]
    options = templates["OPTIONS"] | {"debug": True}
    return own | {
        "INSTALLED_APPS": apps,
        "TEMPLATES": [templates | {"DIRS": directories, "OPTIONS": options}],
        "ROOT_URLCONF": __name__,
        "DATABASES": {},
        "THEME_DIR": theme_directory.name,
    }


# The nodes of the templates being rendered, the innermost last, and what those
# of the portal's templates use and aren't given.
nodes = []
lacking = []


def note(what):
    """Notes what the node being rendered lacks. The templates of the form
    packages count on Django to pass over it, so only the portal's own matter.
    """

    if nodes and Path(nodes[-1].origin.name).is_relative_to(source):
        lacking.append(
            f"{place(nodes[-1].origin.name, nodes[-1].token.lineno)}: {what}"
        )


def place(file, line):
    """Where something is in a template, by its path in the checkout."""

    return f"{Path(file).relative_to(portal.parent)}:{line}"


def watch():
    """Has Django note what a template lacks, however the template uses it: an
    `if` takes a missing value for None, and one which compares it for false.
    """

    def render_annotated(node, context, original=Node.render_annotated):
        nodes.append(node)
        try:
            return original(node, context)
        finally:
            nodes.pop()

    def resolve(variable, context, original=Variable.resolve):
        try:
            return original(variable, context)
        except VariableDoesNotExist as error:
            _, holder = error.params
            # In the portal too, there is nothing below a value which is None.
            if holder is not None:
                note(f"the value {variable}")
            raise

    def reverse(name, *args, original=django.urls.reverse, **kwargs):
        try:
            return original(name, *args, **kwargs)
        except NoReverseMatch as error:
            note(f"the address {name}. {error}")
            raise

    Node.render_annotated = render_annotated
    Variable.resolve = resolve
    django.urls.reverse = reverse


# The workshops of the catalogue: one the visitor has a session of, one with
# room and one that is full.
workshops = [
    {
        "title": "Building a container image",
        "description": "Write a Dockerfile, build an image from it and push it to a registry.",
        "capacity": 4,
        "session": SimpleNamespace(name="theme-tuner-w01-s001"),
    },
    {
        "title": "Deploying to Kubernetes",
        "description": "Run an application in a cluster, expose it and scale it out.",
        "capacity": 8,
        "session": None,
    },
    {
        "title": "Tracing a slow request",
        "description": "Follow a request through three services and find the one that holds it up.",
        "capacity": 0,
        "session": None,
    },
]


def catalog(request):
    """Stands in for the view in the portal's views/catalog.py."""

    request.user = visitor
    notification = request.GET.get("notification", "")
    entries = [
        {
            "environment": f"theme-tuner-w{number:02}",
            "workshop": SimpleNamespace(
                title=workshop["title"], description=workshop["description"]
            ),
            "capacity": workshop["capacity"],
            "session": (
                workshop["session"] if notification != "session-deleted" else None
            ),
        }
        for number, workshop in enumerate(workshops, 1)
    ]
    context = {"catalog": entries, "notification": notification}
    return render(request, "workshops/catalog.html", context)


def finished(request):
    """Stands in for the view in the portal's views/finished.py."""

    notification = request.GET.get("notification", "session-deleted").strip()
    return render(request, "workshops/finished.html", {"notification": notification})


def session(request, name):
    """Stands in for the view in the portal's views/session.py."""

    request.user = visitor
    environment = SimpleNamespace(name="theme-tuner-w01", workshop_name="theme-tuner")
    portal_url = f"{settings.INGRESS_PROTOCOL}://{settings.PORTAL_HOSTNAME}"
    context = {
        "session": SimpleNamespace(name=name, environment=environment),
        "session_owner": request.user.get_username(),
        "session_url": f"{settings.INGRESS_PROTOCOL}://{name}.{settings.INGRESS_DOMAIN}",
        "restart_url": f"{portal_url}/workshops/session/{name}/delete/?notification=startup-timeout",
        "startup_timeout": 120.0,
    }
    return render(request, "workshops/session.html", context)


def elsewhere(request, **_):
    """Stands in for a view whose address a page has, and which isn't shown."""

    return HttpResponse()


def visit(address):
    """The page at an address of the portal, with the portal's policy on what a
    page may load. The portal sends that as a header, and here the page has it,
    so that what a Theme's HTML can't do in the portal shows.
    """

    request = RequestFactory().get(address)
    request.user = AnonymousUser()
    request.csp_nonce = "theme-tuner"
    match = resolve(urlsplit(address).path)
    response = match.func(request, *match.args, **match.kwargs)
    if not getattr(response, "is_rendered", True):
        response.render()
    # Which pages may frame this one is for a header alone to say.
    policy = build_policy(replace={"frame-ancestors": None}, nonce=request.csp_nonce)
    meta = f'<head><meta http-equiv="Content-Security-Policy" content="{policy}">'
    return response.content.decode().replace("<head>", meta, 1)


def answer(address):
    """The page at an address of the portal, or the problem with it."""

    lacking.clear()
    problem = None
    try:
        page = visit(address)
    except Exception as error:
        debug = getattr(error, "template_debug", None)
        problem = (
            f"{place(debug['name'], debug['line'])}: {error}"
            if debug
            else traceback.format_exc()
        )
    if lacking:
        problem = "\n".join(
            [
                "The training portal's templates use what the theme tuner doesn't give them:",
                "",
                *dict.fromkeys(lacking),
                "",
                f"Give it to them in {__file__}, as the portal does.",
            ]
        )
    return {"problem": problem} if problem else {"page": page}


# The portal's context processors are found by their name in its settings.
sys.path.insert(0, str(source))
settings.configure(**portal_settings())
django.setup()

watch()

from django.contrib.auth.models import AnonymousUser, User  # noqa: E402

# Who the pages of the catalogue and of a session, which take a login, are for.
visitor = User(username="visitor")

# The addresses in the portal's project/urls.py and apps/workshops/urls.py which
# the pages are at, or which their templates have.
urlpatterns = [
    path("accounts/", include("django_registration.backends.one_step.urls")),
    path("accounts/", include("django.contrib.auth.urls")),
    path("workshops/finished/", finished, name="workshops_finished"),
    path("workshops/catalog/", catalog, name="workshops_catalog"),
    path("workshops/environment/<slug:name>/", elsewhere, name="workshops_environment"),
    path("workshops/session/<slug:name>/", session, name="workshops_session"),
    path("", elsewhere, name="index"),
]

json.dump({address: answer(address) for address in given["addresses"]}, sys.stdout)

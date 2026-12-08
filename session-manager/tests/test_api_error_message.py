"""Unit tests for the reason given in a status message when creating a
workshop object fails."""

from pykube.exceptions import HTTPError

from handlers.helpers import api_error_message


def test_gives_the_api_server_message():
    exc = HTTPError(
        400,
        'admission webhook "vpol.validate.kyverno.svc-fail" denied the request: '
        "Binding to cluster-admin is not allowed.",
    )

    assert api_error_message(exc) == (
        'admission webhook "vpol.validate.kyverno.svc-fail" denied the request: '
        "Binding to cluster-admin is not allowed."
    )


def test_falls_back_to_the_error_type():
    assert api_error_message(ValueError()) == "ValueError"

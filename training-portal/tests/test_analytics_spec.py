"""Unit tests for analytics spec construction in training-portal."""

import sys
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

try:
    import mod_wsgi  # noqa: F401
except ModuleNotFoundError:
    stub_operator = ModuleType("project.apps.workshops.manager.operator")
    stub_operator.background_task = lambda fn: fn  # type: ignore[attr-defined]
    sys.modules.setdefault("project.apps.workshops.manager.operator", stub_operator)

from project.apps.workshops.manager.analytics import build_analytics_spec


def test_build_analytics_spec_merges_non_empty_ids_and_skips_empty():
    fake_settings = SimpleNamespace(
        GOOGLE_TRACKING_ID="G-TEST123",
        CLARITY_TRACKING_ID="clarity-456",
        AMPLITUDE_TRACKING_ID="",
    )
    with patch("project.apps.workshops.manager.analytics.settings", fake_settings):
        assert build_analytics_spec() == {
            "google": {"trackingId": "G-TEST123"},
            "clarity": {"trackingId": "clarity-456"},
        }


def test_build_analytics_spec_includes_all_when_all_set():
    fake_settings = SimpleNamespace(
        GOOGLE_TRACKING_ID="G-1",
        CLARITY_TRACKING_ID="C-2",
        AMPLITUDE_TRACKING_ID="A-3",
    )
    with patch("project.apps.workshops.manager.analytics.settings", fake_settings):
        assert build_analytics_spec() == {
            "google": {"trackingId": "G-1"},
            "clarity": {"trackingId": "C-2"},
            "amplitude": {"trackingId": "A-3"},
        }


def test_build_analytics_spec_empty_when_all_blank():
    fake_settings = SimpleNamespace(
        GOOGLE_TRACKING_ID="",
        CLARITY_TRACKING_ID="",
        AMPLITUDE_TRACKING_ID="",
    )
    with patch("project.apps.workshops.manager.analytics.settings", fake_settings):
        assert build_analytics_spec() == {}

"""Unit tests for finding the icons a Theme gives the browser tab.

A page links the Theme's icons in place of Educates' own, so an icon found
which isn't there would leave the page without one.
"""

from project.theme_icons import theme_icons


def names(theme_directory):
    return [icon["name"] for icon in theme_icons(theme_directory)]


def test_finds_none_in_a_theme_without_icons(tmp_path):
    (tmp_path / "training-portal.css").write_text(":root {}")
    (tmp_path / "logo.svg").write_text("<svg/>")
    assert names(tmp_path) == []


def test_finds_none_when_no_theme_is_mounted(tmp_path):
    assert names(tmp_path / "theme") == []


def test_finds_an_icon_of_each_format(tmp_path):
    for name in ("favicon.ico", "favicon.png", "favicon.svg"):
        directory = tmp_path / name.replace(".", "-")
        directory.mkdir()
        (directory / name).write_bytes(b"icon")
        assert names(directory) == [name]


def test_lists_every_icon_with_the_svg_last(tmp_path):
    for name in ("favicon.svg", "favicon.png", "favicon.ico"):
        (tmp_path / name).write_bytes(b"icon")
    assert names(tmp_path) == ["favicon.ico", "favicon.png", "favicon.svg"]


def test_leaves_out_an_empty_icon(tmp_path):
    (tmp_path / "favicon.ico").write_bytes(b"")
    (tmp_path / "favicon.svg").write_text("<svg/>")
    assert names(tmp_path) == ["favicon.svg"]


def test_follows_the_symbolic_links_of_a_mounted_secret(tmp_path):
    (tmp_path / "..data").mkdir()
    (tmp_path / "..data" / "favicon.svg").write_text("<svg/>")
    (tmp_path / "favicon.svg").symlink_to("..data/favicon.svg")
    assert names(tmp_path) == ["favicon.svg"]

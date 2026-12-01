"""Tests for check_docs_style.py, standard library only.

Run from the repository root with:

    python3 -m unittest discover -s .claude/skills/educates-docs-writing/scripts

Each test lays files out in a temporary directory shaped like the
repository, runs the checker on them as a program and looks only at what it
prints and the status it exits with. The two exceptions, WordListTest and
RoutingTableTest, also read the checker's word lists and routing to prove
they are the ones SKILL.md and the style files state.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
CHECKER = os.path.join(HERE, "check_docs_style.py")
TESTDATA = os.path.join(HERE, "testdata")
SKILL = os.path.dirname(HERE)


class Result:
    def __init__(self, proc):
        self.status = proc.returncode
        self.stdout = proc.stdout
        self.stderr = proc.stderr
        self.findings = []
        for line in proc.stdout.splitlines():
            path, number, rule, message = line.split(":", 3)
            self.findings.append((path, int(number), rule, message))

    def rules(self):
        return [(path, number, rule) for path, number, rule, _ in
                self.findings]


class CheckerTestCase(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="docs-style-")
        self.addCleanup(shutil.rmtree, self.root)

    def write(self, path, text):
        full = os.path.join(self.root, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as f:
            f.write(text)

    def copy(self, fixture, path):
        """Copy a fixture into place. A fixture writes a character the
        style bans, such as an em dash, as {U+2014}, so that the files
        beside the checker stay free of them."""
        with open(os.path.join(TESTDATA, fixture), encoding="utf-8") as f:
            text = re.sub(r"\{U\+([0-9A-F]{4})\}",
                          lambda m: chr(int(m.group(1), 16)), f.read())
        self.write(path, text)

    def check(self, *args):
        proc = subprocess.run(
            [sys.executable, "-I", CHECKER] + list(args), cwd=self.root,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            universal_newlines=True)
        if proc.returncode not in (0, 1):
            self.fail("checker failed with status %d:\n%s"
                      % (proc.returncode, proc.stderr))
        return Result(proc)


PAGE = "project-docs/getting-started/example.md"

# Each fixture in testdata/project-docs breaks one rule once. Entries are
# (fixture, the rule it breaks, the line it breaks it on). A fixture whose
# name starts "resource-page" is placed as a custom resource page.
PAGE_RULE_FIXTURES = [
    ("banned-character-em-dash.md", "banned-character", 4),
    ("banned-character-en-dash.md", "banned-character", 4),
    ("banned-character-double-hyphen.md", "banned-character", 4),
    ("banned-character-semicolon.md", "banned-character", 4),
    ("banned-character-exclamation-mark.md", "banned-character", 4),
    ("banned-character-question-mark.md", "banned-character", 4),
    ("clause-colon.md", "clause-colon", 4),
    ("banned-word.md", "banned-word", 4),
    ("banned-opener.md", "banned-opener", 4),
    ("banned-heading.md", "banned-heading", 11),
    ("spelling.md", "spelling", 4),
    ("emphasis-bold.md", "emphasis", 4),
    ("emphasis-italics.md", "emphasis", 4),
    ("admonition-directive.md", "admonition", 4),
    ("admonition-colon-directive.md", "admonition", 4),
    ("admonition-alert.md", "admonition", 4),
    ("admonition-label.md", "admonition", 4),
    ("heading-syntax.md", "heading-syntax", 6),
    ("heading-level.md", "heading-level", 6),
    ("heading-underline.md", "heading-underline", 6),
    ("bullet-marker.md", "bullet-marker", 7),
    ("numbered-list.md", "numbered-list", 6),
    ("loose-list.md", "loose-list", 8),
    ("one-line-paragraph.md", "one-line-paragraph", 5),
    ("one-line-paragraph-item.md", "one-line-paragraph", 7),
    ("literal-style.md", "literal-style", 6),
    ("fence-tag-shell.md", "fence-tag", 6),
    ("fence-tag-script.md", "fence-tag", 14),
    ("fence-tag-yml.md", "fence-tag", 6),
    ("fence-tag-untagged-yaml.md", "fence-tag", 6),
    ("prompt.md", "prompt", 7),
    ("prompt-text.md", "prompt", 7),
    ("yaml-sequence.md", "yaml-sequence", 10),
    ("field-list.md", "field-list", 6),
    ("resource-page-opening.md", "resource-page-opening", 4),
    ("resource-page-opening-definition.md", "resource-page-opening", 4),
]


class PageRuleFixtureTest(CheckerTestCase):
    def test_each_fixture_reports_its_rule_on_its_line(self):
        for fixture, rule, number in PAGE_RULE_FIXTURES:
            with self.subTest(fixture=fixture):
                folder = "custom-resources" if \
                    fixture.startswith("resource-page") else "getting-started"
                path = "project-docs/%s/%s" % (folder, fixture)
                self.copy(os.path.join("project-docs", fixture), path)
                result = self.check("--all", path)
                self.assertEqual(result.rules(), [(path, number, rule)])
                self.assertEqual(result.status, 1)


# Each fixture in testdata/release-notes, testdata/developer-docs and
# testdata/readmes breaks one rule of its type once. Entries are (fixture,
# the rule it breaks, the line it breaks it on, and whether the finding is an
# error or a warning).
NOTES_RULE_FIXTURES = [
    ("line-length.md", "line-length", 7, "error"),
    ("hanging-indent.md", "hanging-indent", 8, "error"),
    ("hanging-indent-lazy.md", "hanging-indent", 8, "error"),
    ("bullet-spacing.md", "bullet-spacing", 8, "error"),
    ("entry-length.md", "entry-length", 7, "warning"),
    ("literal-style.md", "literal-style", 7, "error"),
    ("heading-syntax.md", "heading-syntax", 4, "error"),
    ("heading-level.md", "heading-level", 4, "error"),
    ("heading-underline.md", "heading-underline", 1, "error"),
    ("bullet-marker.md", "bullet-marker", 9, "error"),
    ("numbered-list.md", "numbered-list", 7, "error"),
    ("fence-tag.md", "fence-tag", 9, "error"),
    ("prompt.md", "prompt", 10, "error"),
    ("yaml-sequence.md", "yaml-sequence", 13, "error"),
    ("clause-colon.md", "clause-colon", 8, "error"),
    ("clause-colon-wrapped.md", "clause-colon", 8, "error"),
    ("section-heading-name.md", "section-heading", 9, "error"),
    ("section-heading-order.md", "section-heading", 10, "error"),
    ("split-literal.md", "split-literal", 7, "error"),
]

DEVELOPER_DOCS_RULE_FIXTURES = [
    ("one-line-paragraph.md", "one-line-paragraph", 5, "error"),
    ("numbered-list.md", "numbered-list", 6, "warning"),
    ("literal-style.md", "literal-style", 4, "error"),
    ("fence-tag.md", "fence-tag", 6, "error"),
    ("prompt.md", "prompt", 7, "error"),
    ("yaml-sequence.md", "yaml-sequence", 9, "error"),
    ("heading-syntax.md", "heading-syntax", 6, "error"),
    ("heading-level.md", "heading-level", 6, "error"),
    ("heading-underline.md", "heading-underline", 6, "error"),
    ("bullet-marker.md", "bullet-marker", 7, "error"),
    ("clause-colon.md", "clause-colon", 4, "error"),
    ("banned-opener.md", "banned-opener", 4, "error"),
    ("table.md", "table", 6, "error"),
]

README_RULE_FIXTURES = [
    ("line-length.md", "line-length", 5, "error"),
    ("numbered-list.md", "numbered-list", 6, "warning"),
    ("literal-style.md", "literal-style", 4, "error"),
    ("fence-tag.md", "fence-tag", 6, "error"),
    ("prompt.md", "prompt", 7, "error"),
    ("yaml-sequence.md", "yaml-sequence", 10, "error"),
    ("heading-syntax.md", "heading-syntax", 7, "error"),
    ("heading-level.md", "heading-level", 7, "error"),
    ("heading-underline.md", "heading-underline", 7, "error"),
    ("bullet-marker.md", "bullet-marker", 7, "error"),
    ("clause-colon.md", "clause-colon", 4, "error"),
    ("split-literal.md", "split-literal", 6, "error"),
    ("table.md", "table", 7, "error"),
]


class TypeRuleFixtureTest(CheckerTestCase):
    def check_fixtures(self, folder, place, fixtures):
        for fixture, rule, number, severity in fixtures:
            with self.subTest(fixture=fixture):
                path = place % fixture[:-3]
                self.copy(os.path.join(folder, fixture), path)
                result = self.check("--all", path)
                self.assertEqual(result.rules(), [(path, number, rule)])
                warning = result.findings[0][3].startswith("warning: ")
                self.assertEqual(warning, severity == "warning")
                self.assertEqual(result.status, 0 if warning else 1)

    def test_each_release_notes_fixture_reports_its_rule(self):
        self.check_fixtures("release-notes",
                            "project-docs/release-notes/%s.md",
                            NOTES_RULE_FIXTURES)

    def test_each_developer_docs_fixture_reports_its_rule(self):
        self.check_fixtures("developer-docs", "developer-docs/%s.md",
                            DEVELOPER_DOCS_RULE_FIXTURES)

    def test_each_readme_fixture_reports_its_rule(self):
        self.check_fixtures("readmes", "%s/README.md", README_RULE_FIXTURES)


NOTES = "project-docs/release-notes/version-9.9.9.md"
NOTES_TITLE = "Version 9.9.9\n=============\n\n"
NOTES_SECTION = "Bugs Fixed\n----------\n\n"


class ReleaseNotesTest(CheckerTestCase):
    def test_a_wrapped_line_opening_on_a_number_continues_the_entry(self):
        self.write(NOTES, NOTES_TITLE + NOTES_SECTION +
                   "* Pasting into the terminal stopped working in December\n"
                   "  2022. It is now possible to paste into the terminal.\n")
        self.assertEqual(self.check("--all", NOTES).rules(), [])

    def test_a_line_no_break_could_shorten_is_not_too_long(self):
        url = "https://github.com/educates/educates-training-platform/" \
              "releases/tag/3.0.0"
        self.write(NOTES, NOTES_TITLE + NOTES_SECTION +
                   "* The binaries for this release can be downloaded from\n"
                   "  <%s/assets/binaries>.\n\n" % url +
                   "* When a theme override was supplied, it was not applied "
                   "to the login or access  \n  pages.\n")
        self.assertEqual(self.check("--all", NOTES).rules(), [])

    def test_the_summary_list_a_release_opens_with_stays_tight(self):
        self.write(NOTES, NOTES_TITLE +
                   "The main changes in this release are:\n\n"
                   "* Installation using a Helm chart and an operator.\n"
                   "* A rewritten command line client.\n\n" + NOTES_SECTION +
                   "* Theme overrides were not being applied.\n")
        self.assertEqual(self.check("--all", NOTES).rules(), [])


# Verbatim passages of a core maintainer's pre-2026 text, read from the
# support/3.7.x branch at 98fe1681, placed at the path they came from.
# Entries are (fixture under testdata/core-maintainer, source lines), the lines
# prefixed with the commit on that line of history when a later rewrite
# replaced the text by 98fe1681.
CORE_MAINTAINER_FIXTURES = [
    ("README.md", "0f2a5533:1-31"),
    ("developer-docs/README.md", "e4cffaa0:1-19"),
    ("developer-docs/build-instructions.md", "1-104"),
    ("developer-docs/project-roadmap.md", "1-38"),
    ("developer-docs/release-procedures.md", "e4cffaa0:38-97"),
    ("lookup-service/README.md", "1-6"),
    ("project-docs/custom-resources/workshop-definition.md", "1-31"),
    ("project-docs/custom-resources/workshop-session.md", "1-169"),
    ("project-docs/getting-started/quick-start-guide.md", "51-92"),
    ("project-docs/portal-rest-api/client-authentication.md", "1-38"),
    ("project-docs/production-guides/review-guidelines.rst", "1-22"),
    ("project-docs/release-notes/version-3.0.0.md", "1-143"),
    ("project-docs/workshop-content/workshop-instructions.md", "69-106"),
    ("workshop-images/base-environment/opt/assets/README.md", "1-5"),
    ("workshop-images/conda-environment/README.md", "1-49"),
]


class ReferenceTextTest(CheckerTestCase):
    def test_core_maintainer_pages_report_no_errors(self):
        paths = []
        for fixture, _ in CORE_MAINTAINER_FIXTURES:
            self.copy(os.path.join("core-maintainer", fixture), fixture)
            paths.append(fixture)
        result = self.check("--all", *paths)
        errors = [f for f in result.findings
                  if not f[3].startswith("warning: ")]
        self.assertEqual(errors, [])
        self.assertEqual(result.status, 0)


# A paragraph wrapped over two lines, the second holding an em dash.
WRAPPED = ("Example\n=======\n\nThe workshop session expires after an hour\n"
           "unless it is extended \u2014 from the dashboard.\n")

# A bullet left on one line that runs past 80 columns.
UNWRAPPED = ("Example\n=======\n\n* The workshop session now expires after "
             "an hour unless the workshop user extends it.\n")


class RoutingTest(CheckerTestCase):
    def check_at(self, path):
        self.write(path, WRAPPED)
        return self.check("--all", path)

    def test_pages_and_developer_docs_keep_paragraphs_on_one_line(self):
        for path in ("project-docs/getting-started/example.md",
                     "project-docs/production-guides/example.rst",
                     "developer-docs/build-instructions.md",
                     "developer-docs/README.md"):
            with self.subTest(path=path):
                result = self.check_at(path)
                self.assertEqual(result.rules(), [
                    (path, 5, "banned-character"),
                    (path, 5, "one-line-paragraph")])

    def test_release_notes_are_wrapped_where_pages_are_not(self):
        page = "project-docs/getting-started/example.md"
        notes = "project-docs/release-notes/version-9.9.9.md"
        self.write(page, UNWRAPPED)
        self.write(notes, UNWRAPPED)
        self.assertEqual(self.check("--all", page).rules(), [])
        self.assertEqual(self.check("--all", notes).rules(),
                         [(notes, 4, "line-length")])
        self.assertEqual(self.check_at(notes).rules(),
                         [(notes, 5, "banned-character")])

    def test_other_types_get_the_shared_rules_only(self):
        for path in ("developer-docs/adr/README.md",
                     "README.md",
                     "session-manager/README.md"):
            with self.subTest(path=path):
                result = self.check_at(path)
                self.assertEqual(result.rules(),
                                 [(path, 5, "banned-character")])

    def test_a_readme_wraps_at_80_columns(self):
        unwrapped = ("Example\n=======\n\nThe workshop session expires after "
                     "an hour unless the workshop user extends it from the "
                     "workshop dashboard.\n")
        for path, rules in (("README.md", ["line-length"]),
                            ("session-manager/README.md", ["line-length"]),
                            ("project-docs/getting-started/example.md", []),
                            ("developer-docs/build-instructions.md", [])):
            with self.subTest(path=path):
                self.write(path, unwrapped)
                result = self.check("--all", path)
                self.assertEqual(result.rules(),
                                 [(path, 4, rule) for rule in rules])

    def test_a_readme_line_of_one_word_can_run_past_80_columns(self):
        url = "https://github.com/educates/educates-training-platform/" \
              "blob/develop/developer-docs/build-instructions.md"
        self.write("README.md", "Example\n=======\n\nThe build instructions "
                   "are at:\n\n* %s\n\nor at\n%s.\n" % (url, url))
        result = self.check("--all", "README.md")
        self.assertEqual(result.rules(), [])

    def test_a_path_with_no_type_is_skipped(self):
        for path in ("developer-docs/adr/0001-example.md", "AGENTS.md",
                     "hack/notes.md",
                     "workshop-samples/lab-example/workshop/content/01.md"):
            with self.subTest(path=path):
                result = self.check_at(path)
                self.assertEqual(result.rules(), [])
                self.assertEqual(result.status, 0)

    def test_a_path_is_routed_from_the_repository_root(self):
        self.write(PAGE, WRAPPED)
        git(self.root, "init", "-q")
        proc = subprocess.run(
            [sys.executable, "-I", CHECKER, "--all",
             "getting-started/example.md"],
            cwd=os.path.join(self.root, "project-docs"),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            universal_newlines=True)
        rules = [line.split(":")[2] for line in proc.stdout.splitlines()]
        self.assertEqual(rules, ["banned-character", "one-line-paragraph"])


ORIGINAL = ("Session Lifetime\n================\n\n"
            "The workshop session expires \u2014 after an hour.\n\n"
            "The ``expires`` setting gives how long it lasts.\n")


class DiffModeTest(CheckerTestCase):
    """By default only the lines changed since the merge-base of HEAD and
    develop are checked."""

    def setUp(self):
        super().setUp()
        self.write(PAGE, ORIGINAL)
        git(self.root, "init", "-q", "-b", "develop")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "base")
        git(self.root, "checkout", "-q", "-b", "feature")

    def commit(self, message="change"):
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", message)

    def test_only_changed_lines_are_reported(self):
        self.write(PAGE, ORIGINAL + "\nA session can be extended; once.\n")
        self.commit()
        self.assertEqual(self.check(PAGE).rules(),
                         [(PAGE, 8, "banned-character")])

    def test_all_reports_unchanged_lines_too(self):
        self.write(PAGE, ORIGINAL + "\nA session can be extended; once.\n")
        self.commit()
        self.assertEqual(self.check("--all", PAGE).rules(), [
            (PAGE, 4, "banned-character"), (PAGE, 8, "banned-character")])

    def test_uncommitted_changes_are_checked(self):
        self.write(PAGE, ORIGINAL + "\nA session can be extended; once.\n")
        self.assertEqual(self.check(PAGE).rules(),
                         [(PAGE, 8, "banned-character")])

    def test_an_unchanged_file_reports_nothing(self):
        result = self.check(PAGE)
        self.assertEqual(result.rules(), [])
        self.assertEqual(result.status, 0)

    def test_a_new_file_is_checked_whole(self):
        other = "project-docs/getting-started/other.md"
        self.write(other, ORIGINAL)
        self.assertEqual(self.check(other).rules(),
                         [(other, 4, "banned-character")])

    def test_base_overrides_develop(self):
        self.write(PAGE, ORIGINAL + "\nA session can be extended; once.\n")
        self.commit()
        git(self.root, "branch", "checkpoint")
        self.write(PAGE, ORIGINAL + "\nA session can be extended; once.\n"
                   "\nOr twice; at most.\n")
        self.commit()
        self.assertEqual(self.check("--base", "checkpoint", PAGE).rules(),
                         [(PAGE, 10, "banned-character")])

    def test_a_heading_is_checked_when_its_text_changes(self):
        self.write(PAGE, ORIGINAL.replace("Session Lifetime\n",
                                          "Session Lifetimes\n"))
        self.commit()
        self.assertEqual(self.check(PAGE).rules(),
                         [(PAGE, 1, "heading-underline")])

    def test_a_changed_line_keeps_the_page_literal_style(self):
        self.write(PAGE, ORIGINAL + "\nThe `overtime` setting extends it.\n")
        self.commit()
        self.assertEqual(self.check(PAGE).rules(),
                         [(PAGE, 8, "literal-style")])

    def test_a_page_keeps_its_literal_style_when_every_literal_changes(self):
        single = ORIGINAL.replace("``expires``", "`expires`")
        self.write(PAGE, single)
        self.commit()
        git(self.root, "branch", "checkpoint")
        self.write(PAGE, single.replace("gives how long it lasts",
                                        "sets how long it lasts"))
        self.assertEqual(self.check("--base", "checkpoint", PAGE).rules(),
                         [])

    def test_a_page_with_no_literals_takes_the_style_it_is_given(self):
        plain = ORIGINAL.replace("``expires``", "expires")
        self.write(PAGE, plain)
        self.commit()
        git(self.root, "branch", "checkpoint")
        self.write(PAGE, plain + "\nThe `overtime` setting extends it.\n")
        self.assertEqual(self.check("--base", "checkpoint", PAGE).rules(),
                         [])

    def test_a_page_added_since_the_base_is_new(self):
        other = "project-docs/getting-started/other.md"
        self.write(other, "Other Page\n==========\n\n"
                   "The `expires` setting gives how long it lasts.\n")
        self.commit()
        self.assertEqual(self.check(other).rules(),
                         [(other, 4, "literal-style")])

    def test_a_new_page_uses_double_backticks(self):
        other = "project-docs/getting-started/other.md"
        self.write(other, "Other Page\n==========\n\n"
                   "The `expires` setting gives how long it lasts.\n")
        self.assertEqual(self.check(other).rules(),
                         [(other, 4, "literal-style")])
        self.assertEqual(self.check("--all", other).rules(), [])


class ReleaseNotesDiffModeTest(CheckerTestCase):
    """A finding about a whole entry, or about the gap between two, is
    reported when a change touches any line of it."""

    def setUp(self):
        super().setUp()
        self.copy("release-notes/entry-length.md", NOTES)
        with open(os.path.join(self.root, NOTES), encoding="utf-8") as f:
            self.lines = f.read().splitlines(True)
        git(self.root, "init", "-q", "-b", "develop")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "base")
        git(self.root, "checkout", "-q", "-b", "feature")

    def test_an_unchanged_long_entry_is_not_reported(self):
        self.write(NOTES, "".join(self.lines) +
                   "\n* Updated Helm version to 3.14.0.\n")
        self.assertEqual(self.check(NOTES).rules(), [])

    def test_a_change_to_a_long_entry_reports_it_on_its_first_line(self):
        self.lines[14] = self.lines[14].replace("web browser", "browser")
        self.write(NOTES, "".join(self.lines))
        self.assertEqual(self.check(NOTES).rules(),
                         [(NOTES, 7, "entry-length")])

    def test_an_entry_added_directly_above_another_is_reported(self):
        self.lines.insert(6, "* Updated Helm version to 3.14.0.\n")
        self.write(NOTES, "".join(self.lines))
        self.assertEqual(self.check(NOTES).rules(),
                         [(NOTES, 8, "bullet-spacing")])

    def test_a_section_added_above_one_it_follows_is_reported(self):
        self.lines[3:3] = ["Bugs Fixed\n", "----------\n", "\n",
                           "* Updated Helm version to 3.14.0.\n", "\n"]
        self.write(NOTES, "".join(self.lines))
        self.assertEqual(self.check(NOTES).rules(),
                         [(NOTES, 9, "section-heading")])


def bullet(path, opening):
    """The text of the bullet in a skill file that starts with opening,
    its wrapped lines joined."""
    with open(os.path.join(SKILL, path), encoding="utf-8") as f:
        text = f.read()
    m = re.search(r"^\* %s(.*?)(?=^\* |^\s*$)" % re.escape(opening), text,
                  re.M | re.S)
    if not m:
        raise AssertionError("no bullet opening %r in %s" % (opening, path))
    return " ".join(m.group(1).split())


def literals(text):
    return re.findall(r"`([^`]+)`", text)


def spellings():
    """(what to write, [what not to write]) as SKILL.md lists them."""
    text = bullet("SKILL.md", "Spellings")
    return [(right, literals(wrong)) for right, wrong in
            re.findall(r"`([^`]+)` \(not ([^)]*)\)", text)]


class WordListTest(CheckerTestCase):
    """The checker's word lists are the ones SKILL.md and STYLE.md state,
    and the checker reports every item they list."""

    def setUp(self):
        super().setUp()
        sys.path.insert(0, HERE)
        self.addCleanup(sys.path.remove, HERE)
        import check_docs_style
        self.checker = check_docs_style

    def probe(self, lines):
        """Check a page holding each line as its own paragraph, returning
        the line numbers each rule was reported on."""
        text = "Probe Page\n==========\n"
        numbers = []
        for line in lines:
            text += "\n" + line + "\n"
            numbers.append(text.count("\n") - line.count("\n"))
        self.write(PAGE, text)
        reported = {}
        for _, number, rule, message in self.check("--all", PAGE).findings:
            reported.setdefault(rule, []).append((number, message))
        return numbers, reported

    def test_banned_words(self):
        listed = literals(bullet("SKILL.md", "Words and phrases:"))
        self.assertEqual(sorted(listed), sorted(
            word for _, word in self.checker.BANNED_WORDS))
        numbers, reported = self.probe(
            ["The portal is %s here." % word for word in listed])
        self.assertEqual([n for n, _ in reported["banned-word"]], numbers)

    def test_banned_openers(self):
        listed = literals(bullet("SKILL.md", "Sentence openers:"))
        self.assertEqual(listed, self.checker.BANNED_OPENERS)
        numbers, reported = self.probe(
            ["%s covers workshop sessions." % opener for opener in listed])
        self.assertEqual([n for n, _ in reported["banned-opener"]], numbers)

    def test_developer_docs_openers(self):
        listed = literals(bullet("developer-docs/STYLE.md",
                                 "Open the first paragraph on"))
        self.assertEqual(listed, self.checker.DEVELOPER_DOCS_OPENERS)
        text = "Example\n=======\n\n%s the build.\n" % listed[0]
        for path, rules in (("developer-docs/example.md", ["banned-opener"]),
                            (PAGE, [])):
            with self.subTest(path=path):
                self.write(path, text)
                self.assertEqual(self.check("--all", path).rules(),
                                 [(path, 4, rule) for rule in rules])

    def test_banned_headings(self):
        listed = literals(bullet("SKILL.md", "Section headings:"))
        self.assertEqual(listed, self.checker.BANNED_HEADINGS)
        numbers, reported = self.probe(
            ["%s\n%s" % (heading, "-" * len(heading)) for heading in listed])
        self.assertEqual([n for n, _ in reported["banned-heading"]], numbers)

    def test_spellings(self):
        listed = spellings()
        self.assertEqual(sorted(right for right, _ in listed), sorted(
            instead for _, instead in self.checker.SPELLINGS))
        cases = [(right, wrong) for right, wrongs in listed
                 for wrong in wrongs]
        numbers, reported = self.probe(
            ["The %s is shown." % wrong for _, wrong in cases])
        self.assertEqual([n for n, _ in reported["spelling"]], numbers)
        for (right, _), (_, message) in zip(cases, reported["spelling"]):
            self.assertIn("'%s'" % right, message)

    def test_oci_artifact_keeps_the_oci_spelling(self):
        numbers, reported = self.probe([
            "Publish the workshop as an OCI artifact.",
            "The OCI image artifacts are pulled at startup.",
            "Each build artifact is kept.",
        ])
        self.assertEqual([n for n, _ in reported.get("spelling", [])],
                         numbers[2:])

    def test_product_names_keep_their_spelling(self):
        numbers, reported = self.probe([
            "Mirror the images to Google Artifact Registry.",
            "A JFrog Artifactory virtual repository works too.",
            "Turn on the artifact cache of Azure Container Registry.",
            "The artifact store is a build artifact.",
        ])
        self.assertEqual([n for n, _ in reported.get("spelling", [])],
                         [numbers[3], numbers[3]])

    def test_shell_fence_tags(self):
        text = bullet("project-docs/STYLE.md", "Fence code with backticks.")
        listed = literals(re.search(r"untagged \(not ([^)]*)\)",
                                    text).group(1))
        self.assertEqual(listed, self.checker.SHELL_TAGS)
        numbers, reported = self.probe(
            ["```%s\nkubectl get pods\n```" % tag for tag in listed])
        self.assertEqual([n for n, _ in reported["fence-tag"]], numbers)

    def test_release_notes_sections(self):
        text = bullet("release-notes/STYLE.md", "Use the sections")
        listed = re.search(r"in this order: ([^.]*)\.", text).group(1)
        self.assertEqual(listed.split(", "), self.checker.NOTES_SECTIONS)
        notes = NOTES_TITLE + "".join(
            "%s\n%s\n\n* Updated Helm version to 3.14.0.\n\n"
            % (section, "-" * len(section)) for section in listed.split(", "))
        self.write(NOTES, notes)
        self.assertEqual(self.check("--all", NOTES).rules(), [])


class RoutingTableTest(unittest.TestCase):
    """The checker routes a path as SKILL.md's routing table does, the type
    id being the name of the type's folder."""

    def test_each_row_routes_to_its_folder(self):
        sys.path.insert(0, HERE)
        self.addCleanup(sys.path.remove, HERE)
        import check_docs_style
        with open(os.path.join(SKILL, "SKILL.md"), encoding="utf-8") as f:
            rows = re.findall(r"^\| (`.*?) \|[^|]*\|([^|]*)\|$", f.read(),
                              re.M)
        self.assertTrue(rows)
        for paths, folder in rows:
            kind = folder.strip(" `/") or None
            for pattern in literals(paths):
                path = pattern.replace("**/", "a/").replace("*", "example")
                with self.subTest(path=path):
                    self.assertEqual(check_docs_style.route(path), kind)


class UsageTest(CheckerTestCase):
    def test_changed_lines_need_a_repository(self):
        self.write(PAGE, ORIGINAL)
        proc = subprocess.run(
            [sys.executable, "-I", CHECKER, PAGE], cwd=self.root,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            universal_newlines=True)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("--all", proc.stderr)


def git(cwd, *args):
    env = dict(os.environ, GIT_AUTHOR_NAME="Test", GIT_AUTHOR_EMAIL="t@t",
               GIT_COMMITTER_NAME="Test", GIT_COMMITTER_EMAIL="t@t",
               GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
    subprocess.run(["git"] + list(args), cwd=cwd, env=env, check=True,
                   stdout=subprocess.PIPE, stderr=subprocess.PIPE)


class WarningTest(CheckerTestCase):
    def test_oxford_comma_is_a_warning_and_exits_0(self):
        self.copy("project-docs/oxford-comma.md", PAGE)
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [(PAGE, 4, "oxford-comma")])
        self.assertTrue(result.findings[0][3].startswith("warning: "))
        self.assertEqual(result.status, 0)

    def test_a_literal_renaming_what_precedes_it_is_not_an_oxford_comma(self):
        self.copy("project-docs/oxford-comma-appositive.md", PAGE)
        self.assertEqual(self.check("--all", PAGE).rules(),
                         [(PAGE, 6, "oxford-comma")])

    def test_a_list_of_literals_keeps_its_oxford_comma_warning(self):
        self.write(PAGE, "Example Page\n============\n\nSet ``expires``, "
                   "``overtime``, and ``deadline``.\n")
        self.assertEqual(self.check("--all", PAGE).rules(),
                         [(PAGE, 4, "oxford-comma")])

    def test_a_paragraph_over_three_sentences_is_a_warning(self):
        self.copy("project-docs/paragraph-length.md", PAGE)
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [(PAGE, 6, "paragraph-length")])
        self.assertTrue(result.findings[0][3].startswith("warning: "))
        self.assertEqual(result.status, 0)

    def test_a_list_item_over_three_sentences_is_a_warning(self):
        self.copy("project-docs/item-length.md", PAGE)
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [(PAGE, 6, "item-length")])
        self.assertTrue(result.findings[0][3].startswith("warning: "))
        self.assertEqual(result.status, 0)

    def test_a_release_notes_entry_over_100_words_is_a_warning(self):
        path = "project-docs/release-notes/version-9.9.9.md"
        self.copy("release-notes/entry-length.md", path)
        result = self.check("--all", path)
        self.assertEqual(result.rules(), [(path, 7, "entry-length")])
        self.assertTrue(result.findings[0][3].startswith("warning: "))
        self.assertIn("115 words", result.findings[0][3])
        self.assertEqual(result.status, 0)


class BannedCharacterTest(CheckerTestCase):
    def test_em_dash_in_a_page_is_an_error(self):
        self.write(PAGE, "Example Page\n============\n\n"
                   "Workshops run in a session \u2014 one per user.\n")
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [(PAGE, 4, "banned-character")])
        self.assertEqual(result.status, 1)

    def test_code_literals_and_links_are_not_prose(self):
        self.write(PAGE, "Example Page\n============\n\n"
                   "Run ``echo a; echo b`` and see "
                   "[the guide](https://example.com/a?b=c;d).\n\n"
                   "```\necho \u2014; echo done!\n```\n")
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [])
        self.assertEqual(result.status, 0)

    def test_a_field_named_like_a_label_is_not_an_admonition(self):
        self.write(PAGE, "Example Page\n============\n\n"
                   "* ``warning``: An event type the portal records.\n")
        self.assertEqual(self.check("--all", PAGE).rules(),
                         [(PAGE, 4, "field-list")])

    def test_a_field_written_with_a_colon_is_reported_once(self):
        self.write(PAGE, "Example Page\n============\n\n"
                   "* ``expires``: how long the session lasts.\n")
        self.assertEqual(self.check("--all", PAGE).rules(),
                         [(PAGE, 4, "field-list")])

    def test_html_is_skipped_but_a_paragraph_opening_on_a_link_is_not(self):
        self.write(PAGE, "Example Page\n============\n\n"
                   "<div class=\"note\">Keep this; it is markup.</div>\n\n"
                   "<https://educates.dev> hosts the docs; read them.\n")
        result = self.check("--all", PAGE)
        self.assertEqual(result.rules(), [(PAGE, 6, "banned-character")])


if __name__ == "__main__":
    unittest.main()

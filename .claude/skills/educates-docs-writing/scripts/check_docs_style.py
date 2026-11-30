#!/usr/bin/env python3
"""Check Educates documentation against the educates-docs-writing style.

Usage: check_docs_style.py [--all | --base REF] PATH...

Prints one path:line:rule:message line per finding and exits 1 when any
finding is an error, 0 otherwise. Never changes a file.
"""
import argparse
import bisect
import fnmatch
import os
import re
import subprocess
import sys

ERROR, WARNING = "error", "warning"

# ---------------------------------------------------------------------------
# Routing: a path relative to the repository root, first match wins. A path
# that matches no row, or a row whose type is None, has no type and is
# skipped. SKILL.md states the same table.

ROUTES = [
    ("project-docs/release-notes/*.md", "release-notes"),
    ("project-docs/*.md", "project-docs"),
    ("project-docs/*.rst", "project-docs"),
    ("developer-docs/adr/README.md", "readmes"),
    ("developer-docs/adr/*", None),
    ("developer-docs/*.md", "developer-docs"),
    ("README.md", "readmes"),
    ("*/README.md", "readmes"),
]


def route(path):
    """The id of the docs type of a path relative to the repository root,
    or None."""
    for pattern, type_id in ROUTES:
        if fnmatch.fnmatchcase(path, pattern):
            return type_id
    return None


def git(*args):
    """Run git, returning its output, or None when it fails."""
    try:
        proc = subprocess.run(["git"] + list(args), stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, encoding="utf-8",
                              errors="replace")
    except OSError:
        return None
    return proc.stdout if proc.returncode == 0 else None


def changed_lines(path, base):
    """The line numbers the working tree adds or modifies in a file since
    the base commit, or None when the file is not tracked, so that every
    line is new."""
    if git("ls-files", "--error-unmatch", "--", path) is None:
        return None
    diff = git("diff", "--unified=0", "--no-color", "--no-ext-diff",
               "--no-renames", base, "--", path)
    changed = set()
    for m in re.finditer(r"^@@ -\S+ \+(\d+)(?:,(\d+))? @@", diff or "",
                         re.M):
        start, count = int(m.group(1)), int(m.group(2) or 1)
        changed.update(range(start, start + count))
    return changed


def repository_path(path, root):
    """The path relative to the repository root, or to the current
    directory outside a repository, with '/' separators."""
    full = os.path.realpath(path)
    relative = os.path.relpath(full, os.path.realpath(root or os.curdir))
    return relative.replace(os.sep, "/")


# ---------------------------------------------------------------------------
# Rules each type applies, with their severity.

SHARED_RULES = {
    "banned-character": ERROR,
    "banned-word": ERROR,
    "banned-opener": ERROR,
    "banned-heading": ERROR,
    "spelling": ERROR,
    "emphasis": ERROR,
    "admonition": ERROR,
    "clause-colon": ERROR,
    "oxford-comma": WARNING,
}

PAGE_RULES = {
    "heading-syntax": ERROR,
    "heading-level": ERROR,
    "heading-underline": ERROR,
    "bullet-marker": ERROR,
    "numbered-list": ERROR,
    "one-line-paragraph": ERROR,
    "literal-style": ERROR,
    "fence-tag": ERROR,
    "prompt": ERROR,
    "yaml-sequence": ERROR,
    "field-list": ERROR,
    "resource-page-opening": ERROR,
    "loose-list": ERROR,
    "paragraph-length": WARNING,
    "item-length": WARNING,
}

# Release notes are built with the user docs pages, but wrapped at 80
# columns, and each change is an entry with rules of its own.
NOTES_RULES = {
    "heading-syntax": ERROR,
    "heading-level": ERROR,
    "heading-underline": ERROR,
    "bullet-marker": ERROR,
    "numbered-list": ERROR,
    "literal-style": ERROR,
    "fence-tag": ERROR,
    "prompt": ERROR,
    "yaml-sequence": ERROR,
    "line-length": ERROR,
    "hanging-indent": ERROR,
    "bullet-spacing": ERROR,
    "entry-length": WARNING,
    "section-heading": ERROR,
    "split-literal": ERROR,
}

# Developer docs and READMEs are plain GitHub Markdown, read on GitHub. They
# share these rules and differ in how they wrap.
GITHUB_MARKDOWN_RULES = {
    "heading-syntax": ERROR,
    "heading-level": ERROR,
    "heading-underline": ERROR,
    "bullet-marker": ERROR,
    # The reference holds one numbered list, for a strict ordered procedure.
    "numbered-list": WARNING,
    "literal-style": ERROR,
    "fence-tag": ERROR,
    "prompt": ERROR,
    "yaml-sequence": ERROR,
    "table": ERROR,
}

DEVELOPER_DOCS_RULES = {**GITHUB_MARKDOWN_RULES, "one-line-paragraph": ERROR}

# Sentence openers developer docs ban beyond BANNED_OPENERS. The reference
# uses this one once, in a user docs page.
DEVELOPER_DOCS_OPENERS = ["This document covers"]

README_RULES = {**GITHUB_MARKDOWN_RULES, "line-length": ERROR,
                "split-literal": ERROR}


class DocsType:
    """A type of docs text: its name in messages, the rules it applies with
    their severity, the markup the reference keeps the same across the whole
    type, and the sentence openers it bans beyond BANNED_OPENERS. A type
    that sets neither flag takes the user docs pages' behaviour: a page
    keeps the literal style it was written in, and a YAML fence is tagged
    'yaml'."""

    def __init__(self, name, rules, single_backticks=False,
                 untagged_fences=False, openers=()):
        self.name, self.rules = name, rules
        self.single_backticks = single_backticks
        self.untagged_fences = untagged_fences
        self.openers = list(openers)


# Keyed by the type id route() gives.
TYPES = {
    "project-docs": DocsType("user docs pages",
                             dict(SHARED_RULES, **PAGE_RULES)),
    "release-notes": DocsType("release notes",
                              dict(SHARED_RULES, **NOTES_RULES),
                              single_backticks=True),
    "developer-docs": DocsType("developer docs",
                               dict(SHARED_RULES, **DEVELOPER_DOCS_RULES),
                               single_backticks=True, untagged_fences=True,
                               openers=DEVELOPER_DOCS_OPENERS),
    "readmes": DocsType("READMEs", dict(SHARED_RULES, **README_RULES),
                        single_backticks=True, untagged_fences=True),
}

# ---------------------------------------------------------------------------
# Word and character lists. The style files state the same lists.

# (regular expression, name) for characters prose never uses.
BANNED_CHARACTERS = [
    (r"\u2014", "em dash"),
    (r"\u2013", "en dash"),
    (r"\s--\s", "double hyphen used as a dash"),
    (r";", "semicolon"),
    (r"(?<!\[)!(?!\[)", "exclamation mark"),
    (r"\?", "question mark"),
]

# (regular expression, the word or phrase as SKILL.md lists it). Matched
# without regard to case.
BANNED_WORDS = [
    (r"\bseamless(ly)?\b", "seamless"),
    (r"\brobust(ly|ness)?\b", "robust"),
    (r"\bpowerful(ly)?\b", "powerful"),
    (r"\bleverag(e|es|ed|ing)\b", "leverage"),
    (r"\bcomprehensive(ly)?\b", "comprehensive"),
    (r"\bcrucial(ly)?\b", "crucial"),
    (r"\beffortless(ly)?\b", "effortless"),
    (r"\butili[sz](e|es|ed|ing|ation)\b", "utilize"),
    (r"\bkey decisions?\b", "key decision"),
    (r"\bkey concepts?\b", "key concept"),
    (r"\bkey considerations?\b", "key consideration"),
    (r"\bgoal is to help\b", "the goal is to help"),
]

# Sentence openers, matched with their case at the start of a sentence.
BANNED_OPENERS = ["This page", "This guide", "This section"]

# Section headings, matched without regard to case against the whole text.
BANNED_HEADINGS = ["Overview", "Introduction", "Summary", "Conclusion",
                   "Next steps", "Key concepts"]

# Directives that draw a box around text, in a backtick or colon fence.
ADMONITIONS = ["admonition", "attention", "caution", "danger", "error",
               "hint", "important", "note", "seealso", "tip", "warning",
               "deprecated", "versionadded", "versionchanged"]

# The sections of a release notes file, in the order they come in.
NOTES_SECTIONS = ["Known Issues", "Upcoming Changes", "New Features",
                  "Features Changed", "Features Deprecated", "Features Removed",
                  "Bugs Fixed"]

# Fence tags for shell commands, which are left untagged.
SHELL_TAGS = ["bash", "console", "sh", "shell", "shell-session", "zsh"]

# Labels that open a paragraph in place of a "Note that" sentence.
ADMONITION_LABELS = ["Note", "Warning", "Important", "Tip", "Caution"]

# (regular expression, what to write instead, as SKILL.md lists it).
# Matched without regard to case.
SPELLINGS = [
    (r"\bbehavior", "behaviour"),
    # Terms owned elsewhere keep their spelling: the OCI specification's
    # "OCI artifact", and the product names Artifact Registry, Artifactory
    # and the artifact cache of Azure Container Registry.
    (r"(?<!oci )(?<!oci image )\bartifact(?!ory|\s+registry|\s+cache)",
     "artefact"),
    (r"\bfavor", "favour"),
    (r"\bwebsites?\b", "web site"),
    (r"\bsidecars?\b", "side car"),
    (r"\b(front-end|frontend)s?\b", "front end"),
    (r"\bbuilt-in\b", "builtin"),
    (r"\bcommand-line\b", "command line"),
    (r"\be\.g\.", "for example"),
    (r"\bi\.e\.", "that is"),
]


# ---------------------------------------------------------------------------
# The scanner: classifies each line of a Markdown (MyST) file.

FENCE = re.compile(r"^(\s*)(`{3,}|~{3,}|:{3,})\s*(.*?)\s*$")
UNDERLINE = re.compile(r"^ {0,3}(=+|-+)\s*$")
ATX = re.compile(r"^ {0,3}#{1,6}(\s|$)")
LIST_MARKER = re.compile(r"^\s*([*+-]|\d+[.)])\s+")
LIST_ITEM = re.compile(r"^\s*([*+-]|\d+[.)])\s+\S")
LABEL = re.compile(r"^\([A-Za-z0-9_.:-]+\)=\s*$")
OPTION = re.compile(r"^\s*:[\w-]+:")
HTML = re.compile(r"^</?[A-Za-z][\w-]*[\s/>]|^<!")
OXFORD = re.compile(
    r"([^\s,]+(?: [^\s,]+){0,2}), ([^\s,]+(?: [^\s,]+){0,2}), (?:and|or) ")
CODESPAN = re.compile(r"(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)")
ROLE = re.compile(r"\{[\w:-]+\}`[^`]*`")
QUOTE = re.compile(r"^\s*(>\s?)+")

# What mask() writes in place of a literal or a role.
CODE_PLACEHOLDER = "CODE"


def indentation(text):
    """The number of whitespace characters a line opens with."""
    return len(text) - len(text.lstrip())


def mask(text):
    """Return text with literals, roles, URLs and link targets made inert,
    so that the prose rules see only prose."""
    text = ROLE.sub(CODE_PLACEHOLDER, text)
    text = CODESPAN.sub(CODE_PLACEHOLDER, text)
    text = re.sub(r"\]\([^)]*\)", "]", text)
    text = re.sub(r"<https?://[^>]*>|https?://\S+", "URL", text)
    return text


class Line:
    def __init__(self, n, text):
        self.n = n
        self.text = text
        self.kind = None        # see Document.scan
        self.fence = None       # the fence a code line belongs to
        self.underline = None   # the underline below a heading
        self.item = None        # '*', '-' or '+' for a bullet, '1.' numbered
        self.quote = False      # inside a blockquote

    @property
    def content(self):
        """The text without blockquote, list and ATX heading markers."""
        if ATX.match(self.text):
            return re.sub(r"^ {0,3}#{1,6}\s*", "", self.text)
        return LIST_MARKER.sub("", QUOTE.sub("", self.text), count=1)

    @property
    def prose(self):
        return mask(self.content)


class Fence:
    def __init__(self, char, length, info):
        self.char, self.length = char, length
        self.info = info    # the tag, or a colon fence's directive
        self.body = []      # the code lines inside the fence


class Document:
    """A file split into classified lines.

    Line kinds:

    * blank, frontmatter, comment (an HTML comment), html, label (a MyST
      target), option (a directive option line) and rst (a
      reStructuredText directive and its indented body): structure the
      prose rules skip.
    * fence (a code fence's opening or closing line), code (a line inside
      a code fence) and directive (a colon fence's opening or closing line,
      whose body stays Markdown).
    * heading (setext text or ATX) and underline.
    * table (a pipe table row) and prose (paragraph and list item text,
      blockquotes included)."""

    def __init__(self, path, docs_type, text):
        self.path, self.type = path, docs_type
        self.rst = path.endswith(".rst")
        self.lines = [Line(n, t) for n, t in enumerate(text.splitlines(), 1)]
        # The literal style the page was written in, as the number of
        # backticks around a literal, or None for a new page.
        self.literal_style = None
        self.scan()

    def scan(self):
        fence = None
        frontmatter = bool(self.lines) and self.lines[0].text == "---"
        comment = rst = False
        for i, line in enumerate(self.lines):
            text = line.text
            if frontmatter:
                line.kind = "frontmatter"
                if i > 0 and text == "---":
                    frontmatter = False
                continue
            if comment:
                line.kind = "comment"
                comment = "-->" not in text
                continue
            if rst:
                if not text.strip() or text[0].isspace():
                    line.kind = "rst"
                    continue
                rst = False
            m = FENCE.match(text)
            if fence:
                if m and m.group(2)[0] == fence.char and \
                        len(m.group(2)) >= fence.length and not m.group(3):
                    line.kind, fence = "fence", None
                else:
                    line.kind, line.fence = "code", fence
                    fence.body.append(line)
                continue
            if m and m.group(2)[0] == ":":
                # A colon fence opens or closes a directive whose body is
                # Markdown, so the lines inside it stay prose.
                line.kind = "directive"
                line.fence = Fence(":", len(m.group(2)), m.group(3))
                continue
            if m:
                line.kind = "fence"
                fence = Fence(m.group(2)[0], len(m.group(2)), m.group(3))
                line.fence = fence
                continue
            stripped = text.strip()
            above = self.lines[i - 1] if i > 0 else None
            if not stripped:
                line.kind = "blank"
            elif stripped.startswith("<!--"):
                line.kind = "comment"
                comment = "-->" not in stripped
            elif self.rst and stripped.startswith(".."):
                line.kind, rst = "rst", True
            elif HTML.match(stripped):
                line.kind = "html"
            elif LABEL.match(text):
                line.kind = "label"
            elif OPTION.match(text):
                line.kind = "option"
            elif stripped.startswith("|"):
                line.kind = "table"
            elif ATX.match(text):
                line.kind = "heading"
            elif UNDERLINE.match(text) and above and above.kind == "prose" \
                    and not above.item and not above.quote:
                line.kind = "underline"
                above.kind, above.underline = "heading", line
            else:
                line.kind = "prose"
                line.quote = stripped.startswith(">")
                m = LIST_ITEM.match(QUOTE.sub("", text))
                if m:
                    marker = m.group(1)
                    if marker in "*+-":
                        line.item = marker
                    elif not self.wrapped_number(i, marker):
                        line.item = "1."

    def wrapped_number(self, i, marker):
        """Whether a number opening line i, such as a year, is text wrapped
        from the paragraph above. A numbered list can interrupt a paragraph
        only by starting at 1, unless the paragraph is a numbered item."""
        if int(marker[:-1]) == 1:
            return False
        j = i - 1
        while j >= 0 and self.lines[j].kind == "prose":
            if self.lines[j].item == "1.":
                return False
            j -= 1
        return j < i - 1

    def prose_lines(self):
        """Lines the voice rules read: headings, paragraphs, list items,
        blockquotes and table rows."""
        return [line for line in self.lines
                if line.kind in ("prose", "heading", "table")]

    def paragraphs(self):
        """The lines of each paragraph, list item, heading and table row. A
        paragraph or list item wrapped over several lines is one
        paragraph."""
        para = []
        for line in self.lines:
            if para and line.kind == "prose" and not line.item and \
                    para[-1].kind == "prose" and line.quote == para[-1].quote:
                para.append(line)
                continue
            if para:
                yield para
            para = [line] if line.kind in ("prose", "heading", "table") \
                else []
        if para:
            yield para

    def headings(self):
        return [line for line in self.lines if line.kind == "heading"]

    def fence_openings(self):
        """The opening line of every code fence and colon directive."""
        return [line for line in self.lines if line.fence and
                line.kind in ("fence", "directive") and
                (line.fence.info or line.kind == "fence")]

    def code_fences(self):
        """(opening line, fence) for every code fence."""
        return [(line, line.fence) for line in self.fence_openings()
                if line.kind == "fence"]


class Finding:
    """A rule broken on a line. A finding about a construct spanning
    several lines, such as a setext heading, names the others in also, and
    a change to any of them reports it."""

    def __init__(self, line, rule, message, also=()):
        self.line, self.rule, self.message = line, rule, message
        self.lines = set([line]) | set(also)


def check_banned_characters(doc):
    for line in doc.prose_lines():
        text = line.prose
        for pattern, name in BANNED_CHARACTERS:
            if re.search(pattern, text):
                yield Finding(line.n, "banned-character", name)


def check_banned_words(doc):
    for line in doc.prose_lines():
        for pattern, word in BANNED_WORDS:
            if re.search(pattern, line.prose, re.I):
                yield Finding(line.n, "banned-word", "'%s'" % word)


def check_banned_openers(doc):
    for line in doc.prose_lines():
        for opener in BANNED_OPENERS + doc.type.openers:
            if re.search(r"(^|[.:]\s)\W*%s\b" % opener, line.prose):
                yield Finding(line.n, "banned-opener",
                              "sentence opens '%s'" % opener)


def check_spellings(doc):
    for line in doc.prose_lines():
        for pattern, instead in SPELLINGS:
            for m in re.finditer(pattern, line.prose, re.I):
                yield Finding(line.n, "spelling",
                              "'%s', write '%s'" % (m.group(0), instead))


def check_banned_headings(doc):
    banned = [h.lower() for h in BANNED_HEADINGS]
    for line in doc.headings():
        if line.content.strip().rstrip(".:").lower() in banned:
            yield Finding(line.n, "banned-heading",
                          "'%s' section" % line.content.strip())


def check_headings(doc):
    titles = 0
    for line in doc.headings():
        if not line.underline:
            yield Finding(line.n, "heading-syntax",
                          "'#' heading, use a setext underline and two "
                          "levels")
            continue
        under = line.underline.text.strip()
        if under.startswith("="):
            titles += 1
            if titles > 1:
                yield Finding(line.n, "heading-level",
                              "a second '===' title, use '---' for sections")
        text = line.text.strip()
        if len(under) != len(text):
            yield Finding(line.n, "heading-underline",
                          "underline is %d long, heading text is %d"
                          % (len(under), len(text)),
                          also=[line.underline.n])


BOLD = re.compile(r"\*\*\S|__\w")
ITALICS = [
    re.compile(r"(?<![\w*\\])\*(?=[^\s*])[^*]+?(?<=\S)\*(?![\w*])"),
    re.compile(r"(?<![\w\\])_(?=\S)[^_]+?(?<=\S)_(?!\w)"),
]


def check_emphasis(doc):
    for line in doc.prose_lines():
        text = line.prose
        if BOLD.search(text) or any(p.search(text) for p in ITALICS):
            yield Finding(line.n, "emphasis", "bold or italics")


def directive_name(info):
    m = re.match(r"^\{([\w:-]+)\}", info)
    return m.group(1) if m else None


def check_admonitions(doc):
    for line in doc.fence_openings():
        name = directive_name(line.fence.info)
        if name in ADMONITIONS:
            yield Finding(line.n, "admonition",
                          "{%s} directive, write a 'Note that' sentence"
                          % name)
    labels = "|".join(ADMONITION_LABELS)
    for line in doc.prose_lines():
        if re.match(r"^\s*>\s*\[!\w+\]", line.text) or re.match(
                r"^\W*(%s)\W*:" % labels, line.prose, re.I):
            yield Finding(line.n, "admonition",
                          "admonition label, write a 'Note that' sentence")


def check_oxford_commas(doc):
    before = None
    for line in doc.lines:
        if line.kind not in ("prose", "heading"):
            before = None
            continue
        text = line.prose
        # An Oxford comma can straddle a line break in wrapped text.
        joined = (before.rstrip() + " " + text.lstrip()) if before else text
        tail = len(joined) - len(text.lstrip())
        for m in OXFORD.finditer(joined):
            if m.group(2) == CODE_PLACEHOLDER and \
                    not m.group(1).endswith(CODE_PLACEHOLDER):
                continue    # a literal renaming what precedes it
            if m.end() > tail:
                yield Finding(line.n, "oxford-comma",
                              "Oxford comma in '%s'" % m.group(0).strip())
        before = text


def check_lists(doc):
    for line in doc.prose_lines():
        if line.item in ("-", "+"):
            yield Finding(line.n, "bullet-marker",
                          "'%s' bullet, use '*'" % line.item)
        elif line.item == "1.":
            yield Finding(line.n, "numbered-list",
                          "numbered list, write the steps as prose or '*' "
                          "bullets")


def check_loose_lists(doc):
    """Report a list item parted from the item before it by blank lines
    alone."""
    item, blank = None, False
    for line in doc.lines:
        if line.kind == "blank":
            blank = item is not None
            continue
        if line.kind == "prose" and line.item and not line.quote:
            indent = indentation(line.text)
            if item is not None and blank and item == indent:
                yield Finding(line.n, "loose-list",
                              "blank line between list items, keep a list "
                              "tight")
            item, blank = indent, False
            continue
        item, blank = None, False


def check_one_line_paragraphs(doc):
    for i, line in enumerate(doc.lines):
        if i == 0 or line.kind != "prose" or line.item or line.quote:
            continue
        above = doc.lines[i - 1]
        if above.kind == "prose" and not above.quote:
            yield Finding(line.n, "one-line-paragraph",
                          "paragraph continues from the line above, put "
                          "each paragraph and list item on one line")


# The column a hard-wrapped type wraps its prose at.
WRAP_COLUMN = 80


def check_line_length(doc):
    """Report a prose line that runs past the wrap column, unless it is a
    single word, such as a long URL, which no wrapping can shorten."""
    for line in doc.lines:
        length = len(line.text.rstrip())
        if line.kind == "prose" and length > WRAP_COLUMN and \
                len(line.content.split()) > 1:
            yield Finding(line.n, "line-length",
                          "line is %d characters, wrap prose at %d columns"
                          % (length, WRAP_COLUMN))


def check_split_literals(doc):
    """Report a line of wrapped prose that ends inside a literal. A literal
    opens on a run of backticks and closes on the next run as long, which
    can fall on a later line of the same paragraph or list item."""
    open_run = None     # the backticks of a literal still open
    for line in doc.lines:
        if line.kind != "prose" or line.item:
            open_run = None
        if line.kind != "prose":
            continue
        for m in re.finditer(r"`+", line.content):
            if open_run is None:
                open_run = len(m.group(0))
            elif len(m.group(0)) == open_run:
                open_run = None
        if open_run is not None:
            yield Finding(line.n, "split-literal",
                          "line ends inside a literal, keep each literal on "
                          "one line")


def check_tables(doc):
    """Report a pipe table on its first row."""
    rows = []
    for line in doc.lines + [None]:
        if line is not None and line.kind == "table":
            rows.append(line)
            continue
        if rows:
            yield Finding(rows[0].n, "table",
                          "pipe table, %s carry no tables, write it as prose "
                          "or a list" % doc.type.name,
                          also=[row.n for row in rows])
        rows = []


def literal_spans(doc):
    """(line number, backticks) for each literal in single or double
    backticks."""
    spans = []
    for line in doc.prose_lines():
        for m in CODESPAN.finditer(line.content):
            if m.start() > 0 and line.content[m.start() - 1] == "}":
                continue    # a role such as {ref}`label`
            if len(m.group(1)) in (1, 2):
                spans.append((line.n, len(m.group(1))))
    return spans


def written_style(doc):
    """The literal style most of a page's literals use, or None when it has
    none. A tie goes to double backticks."""
    ticks = [k for _, k in literal_spans(doc)]
    if not ticks:
        return None
    return 1 if ticks.count(1) > ticks.count(2) else 2


def check_literal_style(doc):
    if doc.type.single_backticks:
        style, why = 1, "%s use single backticks" % doc.type.name
    elif doc.literal_style:
        style = doc.literal_style
        why = "this page uses %s backticks" % ("single" if style == 1
                                               else "double")
    else:
        style, why = 2, "a new page uses double backticks"
    for n, k in literal_spans(doc):
        if k != style:
            yield Finding(n, "literal-style", "%s backticks, %s"
                          % ("single" if k == 1 else "double", why))


def looks_like_yaml(fence):
    body = [line.text for line in fence.body
            if line.text.strip() and not line.text.lstrip().startswith("#")]
    if not body:
        return False
    if re.match(r"^(apiVersion|kind):\s", body[0]):
        return True
    # A bare lower case key over an indented line. Capitalised keys are
    # more often command output, such as from kubectl describe.
    return bool(re.match(r"^[a-z_][\w.-]*:\s*$", body[0])) and \
        len(body) > 1 and body[1][:1].isspace()


def is_script(fence):
    """Whether a fence holds a script file, its first line a '#!' shebang."""
    return bool(fence.body) and fence.body[0].text.startswith("#!")


def check_fences(doc):
    for line, fence in doc.code_fences():
        tag = fence.info
        if doc.type.untagged_fences:
            if tag:
                yield Finding(line.n, "fence-tag",
                              "'%s' fence, %s leave every fence untagged"
                              % (tag, doc.type.name))
        elif tag in SHELL_TAGS and is_script(fence):
            if tag != "shell":
                yield Finding(line.n, "fence-tag",
                              "'%s' fence, tag a script 'shell' or leave it "
                              "untagged" % tag)
        elif tag in SHELL_TAGS:
            yield Finding(line.n, "fence-tag",
                          "'%s' fence, leave command fences untagged" % tag)
        elif tag == "yml":
            yield Finding(line.n, "fence-tag",
                          "'yml' fence, tag YAML fences 'yaml'")
        elif not tag and looks_like_yaml(fence):
            yield Finding(line.n, "fence-tag",
                          "untagged YAML, tag YAML fences 'yaml'")
        for code in fence.body:
            if re.match(r"^\s*\$ ", code.text):
                yield Finding(code.n, "prompt",
                              "'$ ' prompt, give the command alone")
        if tag == "yaml" or (doc.type.untagged_fences and not tag
                             and looks_like_yaml(fence)):
            for finding in check_yaml_sequences(fence):
                yield finding


def check_yaml_sequences(fence):
    """Report a sequence indented under its key rather than flush with it."""
    key = None          # (indent, bare) of the last key line
    scalar = None       # indent of a key whose block scalar is open
    for line in fence.body:
        text = line.text
        if not text.strip() or text.lstrip().startswith("#"):
            continue
        indent = indentation(text)
        if scalar is not None:
            if indent > scalar:
                continue
            scalar = None
        item = re.match(r"^\s*-(\s|$)", text)
        if item and key and key[1] and indent > key[0]:
            yield Finding(line.n, "yaml-sequence",
                          "sequence indented under its key, put '- ' "
                          "flush with the key")
        if item:
            indent += 2     # "- key:" puts the key two columns in
        bare = bool(re.match(r"^\s*(- )?[^\s:#][^:#]*:\s*(#.*)?$", text))
        key = (indent, bare)
        if re.search(r":\s*[|>][-+0-9]*\s*(#.*)?$", text):
            scalar = indent


def check_field_lists(doc):
    for line in doc.prose_lines():
        if line.item == "*" and re.match(
                r"^(`{1,2})[^`]+\1\s*[:=]|^\*\*[^*]+\*\*\s*[:=]",
                line.content):
            yield Finding(line.n, "field-list",
                          "write a field as '* ``name`` - Description.'")


# A colon inside a sentence with a clause after it, as opposed to one that
# ends a sentence to introduce a block or a list.
CLAUSE_COLON = re.compile(r"[\w)'\"]: [a-z]")


def check_clause_colons(doc):
    """Check each paragraph joined across its lines, reporting the line the
    colon is on."""
    for para in doc.paragraphs():
        joined, starts = "", []
        for line in para:
            starts.append(len(joined))
            joined += line.prose.strip() + " "
        # A field written with a colon is for field-list to report.
        field = re.match(r"^%s\s*:" % CODE_PLACEHOLDER, joined)
        start = field.end() if para[0].item and field else 0
        reported = set()
        for m in CLAUSE_COLON.finditer(joined, start):
            colon = m.start() + 1
            line = para[bisect.bisect_right(starts, colon) - 1]
            if line.n not in reported:
                reported.add(line.n)
                yield Finding(line.n, "clause-colon",
                              "colon joining two clauses, write two "
                              "sentences")


# The most sentences a paragraph holds, and where one sentence ends and the
# next starts in masked prose.
MAX_SENTENCES = 3
SENTENCE_END = re.compile(r"[.!?][\"')]*\s+(?=[\"'(]*[A-Z])")


def check_paragraph_lengths(doc):
    """Report a paragraph or list item of a page, which is a single line,
    holding more sentences than MAX_SENTENCES."""
    for line in doc.lines:
        if line.kind != "prose" or line.quote:
            continue
        sentences = len(SENTENCE_END.findall(line.prose.strip())) + 1
        if sentences <= MAX_SENTENCES:
            continue
        if line.item:
            yield Finding(line.n, "item-length",
                          "list item of %d sentences, keep to %d"
                          % (sentences, MAX_SENTENCES))
        else:
            yield Finding(line.n, "paragraph-length",
                          "paragraph of %d sentences, keep to %d"
                          % (sentences, MAX_SENTENCES))


def check_resource_page_opening(doc):
    if not fnmatch.fnmatchcase(doc.path, "project-docs/custom-resources/*"):
        return
    opening, raw = None, False
    for line in doc.lines:
        if line.kind == "heading" and line.underline and \
                line.underline.text.strip().startswith("-"):
            break
        if line.kind == "prose" and not line.item:
            opening = opening or line
            if line.text.startswith("The raw custom resource definition"):
                raw = True
    if opening is None:
        return
    if not re.match(r"^The (`{1,2})\w+\1 custom resource\b", opening.text):
        yield Finding(opening.n, "resource-page-opening",
                      "open with 'The ``X`` custom resource ...'")
    elif not raw:
        yield Finding(opening.n, "resource-page-opening",
                      "follow the opening with 'The raw custom resource "
                      "definition for the ``X`` custom resource can be "
                      "viewed by running:' and its command")


def check_hanging_indent(doc):
    """Report a line of a bullet's text, after its first, that is not
    indented exactly two spaces, under the text that follows '* '."""
    inside = blank = False
    for line in doc.lines:
        if line.kind == "blank":
            blank = True
            continue
        if line.kind == "code":
            continue
        indent = indentation(line.text)
        if line.item and indent == 0:
            inside = True
        elif line.kind in ("heading", "underline") or (blank and not indent):
            inside = False
        elif inside and line.kind == "prose" and indent != 2:
            yield Finding(line.n, "hanging-indent",
                          "indented %d, indent a bullet's later lines two "
                          "spaces" % indent)
        blank = False


# The words a release-notes entry runs to before it warns.
ENTRY_WORDS = 100


def entries(doc):
    """The lines of each entry: a bullet under a section heading, with the
    lines that continue it and any indented paragraph or code below it."""
    entry, section, blank = None, False, False
    for line in doc.lines:
        if line.kind == "blank":
            blank = True
            continue
        top = not line.text[:1].isspace() and line.kind != "code"
        if line.kind in ("heading", "underline") or (blank and top) or \
                (line.item and top):
            if entry:
                yield entry
            entry = None
        if line.kind == "underline" and line.text.strip().startswith("-"):
            section = True
        if section and line.item and top:
            entry = []
        if entry is not None:
            entry.append(line)
        blank = False
    if entry:
        yield entry


def check_bullet_spacing(doc):
    """Report an entry that follows the one above it with no blank line
    between them. The summary list a release opens with, before its first
    section, is not made of entries and stays tight."""
    for entry in entries(doc):
        above = doc.lines[entry[0].n - 2]
        if above.kind in ("prose", "fence"):
            yield Finding(entry[0].n, "bullet-spacing",
                          "no blank line above the entry, separate entries "
                          "with a blank line", also=[above.n])


def check_entry_length(doc):
    for entry in entries(doc):
        text = " ".join(line.content for line in entry
                        if line.kind == "prose")
        words = len(mask(text).split())
        if words > ENTRY_WORDS:
            yield Finding(entry[0].n, "entry-length",
                          "entry is %d words, keep it near 45 and move the "
                          "detail into the docs page it links" % words,
                          also=[line.n for line in entry])


def check_section_headings(doc):
    """Report a release notes section NOTES_SECTIONS does not name, or one
    out of its order. A section out of order is reported on its heading and
    on the heading of the section it follows."""
    order = "use the sections in this order: " + ", ".join(NOTES_SECTIONS)
    last = None
    for line in doc.headings():
        if not line.underline or \
                not line.underline.text.strip().startswith("-"):
            continue
        name = line.content.strip()
        if name not in NOTES_SECTIONS:
            yield Finding(line.n, "section-heading",
                          "'%s' section, %s" % (name, order))
            continue
        if last and NOTES_SECTIONS.index(name) <= \
                NOTES_SECTIONS.index(last.content.strip()):
            yield Finding(line.n, "section-heading",
                          "'%s' section after '%s', %s"
                          % (name, last.content.strip(), order),
                          also=[last.n])
        last = line


CHECKS = [check_banned_characters, check_banned_words, check_banned_openers,
          check_spellings, check_banned_headings, check_emphasis,
          check_admonitions, check_oxford_commas, check_headings,
          check_lists, check_loose_lists, check_one_line_paragraphs,
          check_line_length, check_split_literals, check_tables,
          check_literal_style, check_fences, check_field_lists,
          check_resource_page_opening, check_clause_colons,
          check_paragraph_lengths, check_hanging_indent, check_bullet_spacing,
          check_entry_length, check_section_headings]


def check_file(path, type_id, text, changed=None, base=None):
    """Findings for a file of a type, as (finding, severity). With changed,
    a set of line numbers, only findings on those lines are kept, and base,
    the file's text at the base commit, sets the page's literal style. A
    file the base has no copy of, base None, is a new page."""
    docs_type = TYPES[type_id]
    rules = docs_type.rules
    doc = Document(path, docs_type, text)
    if changed is None:
        doc.literal_style = written_style(doc)
    elif base is not None:
        # A page with no literals at the base takes the style of the ones
        # the change adds.
        doc.literal_style = written_style(Document(path, docs_type, base)) \
            or written_style(doc)
    found = []
    for check in CHECKS:
        for finding in check(doc):
            if finding.rule not in rules:
                continue
            if changed is not None and not finding.lines & changed:
                continue
            found.append((finding, rules[finding.rule]))
    found.sort(key=lambda item: item[0].line)
    return found


def fail(message):
    print("check_docs_style: " + message, file=sys.stderr)
    return 2


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Check Educates docs against the educates-docs-writing "
        "style. Prints path:line:rule:message for each finding and exits 1 "
        "when any is an error.")
    parser.add_argument("--all", action="store_true",
                        help="check every line, not only changed lines")
    parser.add_argument("--base", default="develop", metavar="REF",
                        help="check the lines changed since the merge-base "
                        "of HEAD and REF (default: develop)")
    parser.add_argument("paths", nargs="+", metavar="PATH")
    args = parser.parse_args(argv)
    root = git("rev-parse", "--show-toplevel")
    root = root.strip() if root else None
    base = None
    if not args.all:
        base = git("merge-base", "HEAD", args.base)
        if base is None:
            return fail("no merge-base of HEAD and %s, name another with "
                        "--base or check every line with --all" % args.base)
        base = base.strip()
    errors = warnings = 0
    for path in args.paths:
        name = repository_path(path, root)
        type_id = route(name)
        if type_id is None:
            print("check_docs_style: %s: skipped, not a type of docs text"
                  % path, file=sys.stderr)
            continue
        try:
            with open(path, encoding="utf-8") as f:
                text = f.read()
        except OSError as e:
            return fail("%s: %s" % (path, e.strerror))
        changed = original = None
        if base:
            changed = changed_lines(path, base)
            if changed is None:
                changed = set(range(1, len(text.splitlines()) + 1))
            else:
                original = git("show", "%s:%s" % (base, name))
        for finding, severity in check_file(name, type_id, text, changed,
                                            original):
            message = finding.message
            if severity == WARNING:
                message = "warning: " + message
                warnings += 1
            else:
                errors += 1
            print("%s:%d:%s:%s" % (path, finding.line, finding.rule,
                                   message))
    if errors or warnings:
        print("check_docs_style: %d errors, %d warnings"
              % (errors, warnings), file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())

Theme Tuner
===========

This directory holds the theme tuner, a tool for working on a theme for the
training portal, the workshop dashboard and the workshop instructions. It has a
command line, and a page in the web browser to edit the theme on, which is
called the tuner below. You can run it from a checkout of Educates, on a theme
kept in a directory of its own, as "Providing a theme" on the workshop themes
page of the main Educates documentation describes. No cluster is needed.

If you maintain Educates, you can also use the theme tuner to change the values
that Educates itself gives the pages. The sections from "Tuning Educates' own
defaults" on are for maintainers.

Running the theme tuner
-----------------------

`theme-tuner.ts` needs Node.js 24, the version the workshop gateway uses.
Node.js runs its TypeScript as it is, so there is nothing to build.

The commands are:

* `brand` - Reads the colours, fonts and corner radii of a company's web site.
  It needs a network.
* `draft` - Writes a whole theme from the colours of a brand.
* `font` - Adds an openly licensed font to a theme. It needs a network.
* `tune` - Opens a theme in the tuner, to edit it on the pages of Educates. It
  needs the packages of the workshop gateway, and the tools that "Opening a
  theme in the tuner" below names.
* `check` - Checks a theme for mistakes, and for text that is hard to read.
* `check-components` - Checks the component map of the theme tuner against the
  theme tokens of Educates.
* `check-tuner` - Checks the tuner in Chrome. It needs what `tune` does, and
  what "Checking the tuner in Chrome" below names.

To list the commands, and the options of one of them, you can run:

```
hack/theme-tuner/theme-tuner.ts --help
hack/theme-tuner/theme-tuner.ts check --help
```

Every command other than `tune`, which runs until you stop it, runs to
completion without prompting, so an agent or a script can drive it. A command
exits 0 when it succeeds, 1 when what it checks is not sound or it can't do its
work, and 2, with its usage, when the command line is misused.

Having an agent make the theme
------------------------------

The `educates-theme-authoring` skill, in
`.claude/skills/educates-theme-authoring/`, has an AI agent use the theme tuner
for you. You can give it the address of a company's web site, the values of a
brand, or a theme you have, including one written for version 3 of Educates. If
you use Claude Code, start it in the checkout and run:

```
/educates-theme-authoring https://www.example.com/
```

The agent reads the web site, shows you the values it chose for the brand and
drafts the theme once you agree to them. It then opens the theme in the tuner
for you to edit, and goes through what `check` finds with you. If you want, it
also installs the theme on a local cluster, where you can see it in a workshop
session.

A theme which the agent drafts goes in a directory you choose, outside of the
checkout. This is because the repository is public, and the brand of a company
has no place in it.

Reading a brand from a web site
-------------------------------

To find the colours, fonts and corner radii of a company's web site, you can
run:

```
hack/theme-tuner/theme-tuner.ts brand <address>
```

with the `http` or `https` address of one of its pages, usually the home page.
This will read the page as the web site serves it, with the stylesheets and the
web app manifest it links, and print the candidates it finds as JSON. It
chooses none of them, as which colour is the brand's is for you to judge.

```
{
  "url": "https://www.example.com/",
  "page": { "url": "https://www.example.com/", "status": 200, "textLength": 2310 },
  "refusal": null,
  "colors": [
    {
      "role": "button",
      "value": "#0f766e",
      "count": 2,
      "found": [
        {
          "url": "https://www.example.com/css/main.css",
          "where": ".btn-primary",
          "property": "background-color",
          "via": "--teal-700"
        },
        ...
      ]
    },
    ...
  ],
  "fonts": [ ... ],
  "radii": [ ... ],
  "manifest": null,
  "stylesheets": [ { "url": "https://www.example.com/css/main.css", "status": 200 } ]
}
```

The keys of the JSON are:

* `url` - The address you gave.
* `page` - The address the page came from after any redirects, the HTTP
  `status` it answered with and, as `textLength`, how many characters of text
  it shows.
* `refusal` - Null when the page could be read and judged. Otherwise its `kind`
  is `refused` or `thin`, and its `reason` says why.
* `colors` - Each colour, as a hexadecimal `value`, for each `role` it plays.
  The roles are `theme-color` for the page's metadata and manifest,
  `custom-property`, `button`, `link`, `header` and `background`.
* `fonts` - The `family` that the text and the headings `use`, the whole
  `stack` it comes from, and the `sources` the web site loads it from. A source
  is a `font-face` with the address of a font file, or a `stylesheet` of a font
  service. There are none when the web site relies on a font the reader has.
* `radii` - The corner radii that `buttons` and `cards` `use`, where one length
  rounds all four corners.
* `manifest` - What became of the web app manifest, or null when the page links
  none.
* `stylesheets` - What became of each stylesheet that the page links or another
  stylesheet imports.

Each colour, font and radius has a `count` of how often the page gives it, and
under `found` the first five places it does. A place has the `url` of the file
and, as `where`, the place in it, such as a selector. One in a style also has
the `property` set there and, as `via`, the first custom property its value
comes through. The `count` of a custom property is how often the styles use it.
Only opaque colours are listed, and only those a screen shows in the light
scheme.

The page's own host, and the one its redirects end on, are the only hosts read.
A stylesheet or manifest on another host is listed with the reason it was
`skipped`, and one that can't be read has its `status` or an `error`. If the
styles of the web site are on another host, such as its CDN, you can add it with
`--host`, once for each host:

```
hack/theme-tuner/theme-tuner.ts brand https://www.example.com/ --host cdn.example.com
```

A page is `refused` when it can't be reached, answers with an error or isn't
HTML, as when a web site turns away anything other than a web browser. It is
`thin` when it shows fewer than 200 characters of text, as when a script draws
the page in the web browser, or when its styles give no colour other than a
background. What was found on a thin page is still listed, but care should be
taken before building a theme on it.

Note that the command exits 0 for a page it could not read too, so a script
should look at `refusal` rather than the exit code.

Drafting a theme
----------------

To write a whole theme from the colours of a brand, you can run:

```
hack/theme-tuner/theme-tuner.ts draft --brand-color "#777777" --header-color "#ffffff" <directory>
```

with the directory to write the theme to. This will write every file a theme can
hold, with the HTML and JavaScript files empty, and say what became of each
colour:

```
Wrote a Theme with light and dark modes to theme.
Accent in light mode: #767676, moved from #777777 so that it reads well
Accent in dark mode: #848484, moved from #777777 so that it reads well
Links in light mode: #656565, moved from #777777 so that it reads well
Links in dark mode: #8e8e8e, moved from #777777 so that it reads well
Header in light mode: #ffffff, as given
Header in dark mode: Educates' own, since #ffffff needs dark text
```

The text of the notes has a line of its own when the draft had to move that too,
which it does with a pale or very bright brand colour.

The brand colour is the only value you have to give. The theme offers light and
dark modes, and the same values always give the same files.

The directory has to be new or empty. When it holds anything the command exits 1
and leaves it as it was, so a draft never replaces a theme you have.

The values you can give are:

* `--brand-color <color>` - The colour of the brand, which the accent takes, as
  on the primary buttons. Links take it too, darker or lighter where they need
  to be.
* `--header-color <color>` - The colour of the header, which is the bar at the
  top of the instructions and of the pages of the training portal. If you leave
  it out, the header follows the accent as Educates' own does.
* `--font <family>` - The font of the text. Educates' own fonts follow it, for
  a web browser that doesn't have it.
* `--heading-font <family>` - The font of the headings, when it isn't that of
  the text.
* `--card-radius <length>` - The corners of cards, such as `12px`.
* `--control-radius <length>` - The corners of buttons and other controls.

A colour is written as in CSS, such as `#0f766e`, `teal` or `rgb(15 118 110)`,
and has to be opaque. Quote one that starts with `#`, as a shell can take it for
a comment. The values `brand` prints for a web site can be used as they are.

The other options are:

* `--from <file>` - Take the values from a JSON file, as "Keeping the values in
  a file" below describes.
* `--json` - Print a JSON object in place of the text. Its `tokens` holds the
  values the draft gave the tokens in `light` and in `dark` mode, except those
  of the terminals, and `written` the name of every file. It doesn't say which
  colours moved.
* `--checkout <dir>` - Take Educates' own colours and its default theme from
  another checkout of Educates, such as one of the release you install the theme
  on. By default, they come from the checkout the theme tuner is in.

Note that the draft names the font but doesn't add it to the theme. To have the
theme serve it, run the `font` command on the same directory afterwards, as
"Adding a font" below describes.

Keeping the values in a file
----------------------------

If you want to keep the values you chose for a brand, you can write them to a
JSON file and give that to `draft`:

```
hack/theme-tuner/theme-tuner.ts draft --from brand.json <directory>
```

The file can have comments, so that it says why each value was chosen, and a
comma after the last value:

```
{
  "brandColor": "#6b46c1", // The sign up button, rather than the links.
  "headerColor": "#1f1633",
  "font": "Open Sans", // The closest open font to the one of the web site.
  "headingFont": "Source Serif 4",
  "cardRadius": "12px",
  "controlRadius": "6px",
}
```

Its keys are named for the options of the values, and each can be left out. An
option you give as well as the file wins over the value in the file, so you can
try another colour without changing it. The brand colour has to come from one of
the two.

A key the file doesn't know, or a value which can't be used, is named with its
line, and nothing is written:

```
theme-tuner draft: brand.json:2: brandColour isn't one of a brand's keys, which are brandColor, headerColor, font, headingFont, cardRadius and controlRadius
```

Keep the file beside the directory of the theme and not inside it. This is
because a secret created from the directory takes every file it holds.

How a draft chooses its colours
-------------------------------

A draft sets the accent, the strong accent of the links, the text on the accent,
the header and the text on the header, each with a value for light mode and one
for dark mode. It keeps a colour as you gave it where white or dark text has a
contrast of at least 4.5:1 on it. Otherwise the colour is made darker or
lighter, only as far as that takes, and keeps its hue.

In dark mode the accent is also made lighter until it stands out from the pages
at 3:1. A header colour which needs dark text is used in light mode alone, and
in dark mode the header is Educates' own, which mixes the accent into the
background.

The strong accent is the accent, made darker in light mode and lighter in dark
mode until links have a contrast of at least 4.5:1 on the pages and in the
notes, warnings and dangers of the instructions. All of this is measured against
Educates' own backgrounds, read from its stylesheets.

Note that a draft doesn't judge two texts which the instructions mix from these
colours, the title of the page in the bar and the current page in the open table
of contents. No token gives either of them a colour of its own, and with some
brand colours they are hard to read in light mode. To see whether that is so for
your draft, run the check on it.

The accent and the strong accent are set together with Bootstrap's
`--bs-primary-rgb` and `--bs-link-color-rgb`, so that classes such as
`bg-primary` in the content of a workshop follow them. The terminals take the
colours of Educates' default theme in both modes.

The tokens which Educates mixes from the accent, such as the headers of
clickable actions and the notes, are left unset and follow it. The exception is
the text of the notes, `--educates-admonition-note-ink`. With a pale or very
bright brand colour, such as a yellow, Educates' own mix is hard to read in
light mode. The draft then sets the token to that mix made darker, until it has
a contrast of 4.5:1 on the background of the notes. It also writes out Educates'
own mix for dark mode, where that reads well. This is because dark mode would
otherwise keep the light value.

Note that a text which the draft set for the notes no longer follows the accent.
If you change the accent in the tuner afterwards, select "Back to Educates' own"
for the token, and look at whether its contrast is still low.

Adding a font
-------------

To have a theme serve a font itself, so that its pages ask no other host for it,
you can run:

```
hack/theme-tuner/theme-tuner.ts font "Open Sans" <directory>
```

with the name of the font family and the directory that holds the files of the
theme. This will print the licence of the font and each file it writes:

```
Open Sans is openly licensed, under the SIL Open Font License 1.1.
Wrote theme/open-sans.woff2, weight 400 to 700
Wrote theme/fonts.css
Wrote theme/workshop-dashboard.css
Wrote theme/workshop-instructions.css
Wrote theme/training-portal.css
```

The `fonts.css` file holds the `@font-face` rules that load the font, and each
of the three stylesheets imports it. The rest of each stylesheet stays as it is,
and one that the theme leaves out is created. The font tokens are not set, so to
use the font you need to name it in `--educates-font-sans` or
`--educates-font-heading`.

Only a family in the catalogue of Google Fonts can be added. This is because the
catalogue files each family under its licence and holds only openly licensed
ones. For any other family the command says so and exits 1. You can then pick
the closest family the catalogue holds, or add the files yourself where their
licence allows it.

The files hold the latin characters of the font alone, in `woff2`. A variable
font is one file, which covers the weights you ask for and those between them.
Any other font has a file for each weight, and a weight the font lacks is left
out.

Running the command again for the same family changes nothing, and another
family is added beside the first. If you ask for a weight the theme does not
serve yet, it is added to those it does.

Nothing is written when the font can't be added. Besides a family outside the
catalogue, this is the case when a download fails, when the theme would hold
more than the 1 MiB a secret can, or when the theme has a file of its own with
the name of one to write.

The options are:

* `--weight <weight>` - A weight to download, from 1 to 1000. You can give it
  more than once. By default, the weights are 400, 500, 600 and 700, which are
  those the pages use.
* `--json` - Print a JSON object in place of the text. Its `inCatalogue` is
  false for a family outside the catalogue. Otherwise it has the `family` as the
  catalogue spells it, the code of its `licence`, such as `OFL`, the `fonts`
  added, each with its `file`, `weight` and `bytes`, and the name of every file
  `written`.
* `--catalogue <url>` and `--css2-api <url>` - The addresses of the two services
  of Google Fonts that are read, the catalogue and the CSS2 API which serves the
  files. The tests use them to stand in for both.

Opening a theme in the tuner
----------------------------

To see a theme on the pages of Educates and edit it there, you can run:

```
make theme-tuner THEME=<directory>
```

with the directory that holds the files of the theme. The first time, this will
install the packages of the workshop gateway from its lock file. It will then
print the address of the tuner, `http://127.0.0.1:8766/`, which you can open in
a web browser. The tuner runs until you stop it with Ctrl+C.

Some of the previews need another tool, which renders their pages as Educates
does. The preview of the workshop instructions needs Hugo, which you can install
as https://gohugo.io/installation/ describes, and ytt, which you can install as
https://carvel.dev/ytt/docs/latest/install/ describes. The preview of the
training portal needs uv, which you can install as
https://docs.astral.sh/uv/getting-started/installation/ describes. When a tool
is missing, the tuner names it and doesn't start.

Every preview is open by default. If you want to open only some of them, you can
name them in `PREVIEWS`, separated by spaces, such as `PREVIEWS="dashboard"`.
A tool that only the other previews need can then be missing.

The port is the same each time, since the web browser keeps your unsaved changes
by address. When another program has it, the tuner says so and doesn't start.
You can then stop that program, or give another port with `PORT`, as you would
to have two themes open. Note that your changes from one port don't show at
another.

Once the packages are installed you can also run the command itself:

```
hack/theme-tuner/theme-tuner.ts tune <directory>
```

Note that the command doesn't install the packages. When they are missing, or
aren't the versions the lock file has, it says how to get them and doesn't
start.

Its options are:

* `--defaults` - Edit Educates' own defaults, in place of a theme, as "Tuning
  Educates' own defaults" below describes.
* `--preview <name>` - A preview to open. You can give it more than once. By
  default, every preview is open. They are `dashboard` for the workshop
  dashboard, `instructions` for the workshop instructions and `portal` for the
  pages of the training portal.
* `--port <port>` - The port to listen on, or 0 for any free one. By default, it
  is 8766.
* `--checkout <dir>` - Take the pages and the theme tokens from another checkout
  of Educates, such as one of the release you install the theme on. By default,
  they come from the checkout the theme tuner is in. The packages of the
  workshop gateway have to be installed in it.

Each preview has a frame for each mode the theme offers, light beside dark. The
pages are those of a workshop session and of the training portal, with the
stylesheet, the HTML, the scripts, the fonts and the images of the theme on
them, and example data in place of the session and the workshops.

The preview of the workshop dashboard is the page the workshop gateway serves.
You can have it show its menu, its dialogs and its startup cover, which a
workshop user sees only at times. Its panel has the workshop instructions when
that preview is open too, and is otherwise blank.

The terminals are drawn by the terminal emulator that a workshop session uses.
They show the sixteen colours as text and as background, and take each colour
as they would in a session. A value they can't read counts as unset, so they
keep their own colour.

The preview of the workshop instructions is a page with everything a theme
colours, such as clickable actions, code blocks and admonitions. It shows a
clickable action before it is run, while it runs and once it has succeeded or
failed. You can have it show its table of contents and the title of the page in
its bar. Note that the button to continue is dimmed until you scroll to the end
of the page, as it is in a session.

The pages which follow it are those of the `dashboard-styling` workshop in
`hack/harnesses/session-acceptance/fixtures/`. To go to them, turn off "A click
in a preview selects its component" and use the button to continue or the table
of contents. Nothing is run when you click on an action.

The workshop instructions are rendered with the configuration and the Hugo theme
that a workshop session uses. If you change `workshop-instructions.html` in the
theme, select "Reload the previews" to have them rendered again.

The preview of the training portal has five of its pages, which are the
catalogue, login, registration, the page shown when a workshop session has
finished and the cover shown while one starts. They are rendered from the
templates of the training portal, with no cluster. The catalogue is made up. It
has a workshop the visitor has a session of, one with room for more and one that
is full. You can have the catalogue and the finished page show each of their
notices, such as the one for a session that was deleted.

uv downloads the packages which render the templates the first time, at the
versions the training portal uses, so the pages take longer to show then and
need a network. When they can't be rendered, the reason is shown in place of the
page.

The catalogue and the cover of a session hold what is in `training-portal.html`,
as they do in the training portal. The login, registration and finished pages
are shown without it, since the training portal leaves it out of them. Look at
the catalogue or the cover for what you put in that file.

Note that the training portal only lets a page use styles, scripts and fonts
which it serves itself. A `<style>` element in `training-portal.html`, or a font
from another web site, therefore has no effect in the preview either.

Note that what the tuner serves is there for your own web browser alone. It
listens on the loopback address, and refuses a request which comes through
another address or from another web site. Use the address it prints, as it
refuses `localhost` too.

Editing a theme
---------------

Click a part of a preview to select its component, or pick it from the list of
components. The previews then outline it, and the tuner shows its theme tokens
and the contrast of its text. When you want to use the page rather than select
from it, turn off "A click in a preview selects its component". To see the theme
tokens of every component, select "Show all tokens".

The components of a page whose preview isn't open are listed apart, by the page
they are on. You can edit their theme tokens all the same, but won't see the
change on a page.

Each token says where its value comes from, with the file and line. This is
either the theme or Educates' own default. It also says so when:

* The stylesheets of the theme give the token different values. A change made in
  the tuner gives them all the same one.
* Dark mode has the light value, because the theme sets no dark one.
* The theme also sets the token in a rule for a part of a page, or in one inside
  `@media`, which the tuner leaves alone. Where such a rule applies, its value
  shows in the previews and not your change.

A colour can be edited in each mode the theme offers. You can pick it, write it
as text, or move the slider of its opacity. A `color-mix()` has a slider for the
share of its first colour instead. The previews and the terminals follow at
once. Text that can't be the value of a CSS property, such as one with a
semicolon in it, isn't taken, and the tuner says why beside the field. The same
goes for text that can't be a colour, such as `#4985ff#9dbcff`. Every colour a
web browser reads is taken, even when the tuner can't work it out itself.

When a change gives the accent or the strong accent another colour, Bootstrap's
`--bs-primary-rgb` or `--bs-link-color-rgb` moves with it. This is so too where
the accent refers to the token you changed. The triplet then has the colour of
the accent in every mode the theme offers, also in one you didn't edit. When a
theme gives a triplet another colour than its accent, it stays as it is until
the accent changes.

The tuner can't work out the triplet of a colour written with `lab()` or
`color()`, or of a `color-mix()` in another colour space than `srgb`. It then
leaves the triplet as it is and says so, with a way to write the colour that
moves both.

When you change the light value of a colour in a theme with both modes, and a
stylesheet has no dark value for it, dark mode is given one there too. This is
because it would otherwise take the light value. The dark value is the one
another stylesheet of the theme has, or else Educates' own.

To take a token out of the theme, select "Back to Educates' own". To take back
what you did in the tuner, select "Undo" beside a value, or discard every change
at the end of the editor.

The switch at the top of the editor has the theme offer light and dark, light
only or dark only. Only the modes it offers are previewed. When the stylesheets
of the theme don't declare the same modes, none is selected and the tuner says
what each declares.

Your changes are kept in the web browser, for that theme and port, so they are
still there after you reload the page or restart the tuner. They aren't in the
files of the theme until you save them. When you edit the files yourself, select
"Reload the previews" to see them, with your changes on top.

Saving your changes
-------------------

To write your changes to the files of the theme, select "Save to the Theme" at
the end of the editor. The tuner first shows a diff of each file against what is
on disk, and writes nothing. When you select "Write this to the files", it
writes that diff and shows the previews again from the files.

The tuner only writes the three stylesheets of the theme. A role token is saved
in all three, a component token in those of the workshop dashboard and the
workshop instructions, and a terminal token in that of the workshop dashboard.
The modes the theme offers are saved in all three. A stylesheet that is missing
is created when it is needed.

The light value is saved in the rule for `:root`, and the dark value in the one
for `[data-bs-theme="dark"]`. A stylesheet with no such rule is given one after
its imports. The triplet of an accent is saved beside it. A token that goes back
to Educates' own is taken out, with its triplet. It is only written out where
the page would otherwise get another value, such as from a stylesheet the theme
imports. Everything else in a file stays as it is, byte for byte, including its
comments and line ends.

A rule for `:root` can name dark mode too, such as one for
`:root, :root[data-bs-theme="dark"]`. It then takes precedence over the rule for
dark mode, so your dark value is saved in a new one after it, for
`:root[data-bs-theme="dark"]`.

A token that is set in any other rule, such as one on `html`, `.card`,
`[data-bs-theme="light"]` or inside `@media`, is left alone there. When that
rule can keep the value you save from showing, the tuner says so above the diff,
with the file, the line and the rule. It says the same of a rule for `:root`
when even the new rule for dark mode doesn't take precedence over it. It also
says when a value is saved for something else than the page, as it is in a rule
on `:root, .card`, and when Bootstrap's triplet can't follow an accent.

The tuner refuses to save, and gives the reason, when:

* A stylesheet has changed on disk since the diff was made. This includes one
  that the theme imports from its own directory. Select "Show a new diff" to
  compare your changes with the files as they are now.
* The directory of the theme was moved while the tuner was open, or a symbolic
  link took its place.
* A stylesheet it has to write is a symbolic link, is read-only or is in UTF-16.
* A value needs a new rule to show, and the last rule, comment or text of the
  stylesheet has no end, such as one that lacks its last `}`. Close it first.
* The theme passes the `check` command, and wouldn't with your changes.

No file is written then, and your changes are kept. All of the files are looked
at before the first one is written, and each is replaced in one step with the
permissions it had. Be aware that the disk can still fail between two files. The
tuner then names those it wrote, and a new diff shows what is left.

Note that a file which is replaced loses its access control list and its
extended attributes, such as the tags of the macOS Finder. Set them again after
a save when you need them.

Checking a theme
----------------

To check a theme before you install it, you can run:

```
hack/theme-tuner/theme-tuner.ts check <directory>
```

with the directory that holds the files of the theme. This will print a line for
each mistake it finds, with the file and the line the mistake is on, then the
number of mistakes. It exits 0 when it finds none, and 1 otherwise. It also
prints a line for each warning about contrast, which "Contrast warnings" below
describes, and which leaves the exit status as it is.

```
theme/workshop-dashboard.css:9: --educates-color-acent isn't one of Educates' theme tokens
1 mistake found.
```

Most of these mistakes show no error in the web browser. Each has a name, which
`--json` gives as its `rule`:

* `unknown-token` - A property whose name starts with `--educates-` that is
  not a theme token, where a stylesheet sets it or reads it with `var()`.
* `terminal-value` - A terminal colour that is not written as the terminals need
  it, such as a `color-mix()` or a transparent colour other than a hexadecimal
  value or `rgba()`, or a terminal font size that is not in pixels. One given as
  a `var()` is judged by what that resolves to, as described below.
* `missing-dark` - A colour token which a stylesheet sets on `:root` with no
  dark value under `[data-bs-theme="dark"]`, in a theme that offers both
  modes. Fonts, corner radii and the font size of the terminals need no dark
  value.
* `color-modes` - A stylesheet that declares other modes in
  `--educates-color-modes` than the rest, or none when another declares them.
* `late-import` - An `@import` that follows another rule, which web browsers
  ignore.
* `stray-file` - A file that is not one of those a theme can hold, and that no
  file of the theme refers to, or a directory or symbolic link, which a secret
  created from the directory leaves out.
* `too-big` - Files that hold more than 1 MiB together, the most a secret can
  hold.

A theme can leave out any of its files, or leave them empty. Note that once one
of the three stylesheets declares the modes, one that is left out or empty is
reported as `color-modes`. This is because a page opened in a window of its own
takes its modes from the stylesheet it loads, and stays light only without them.

Note that web browsers ignore a value they can't read, such as one that ends in
a misspelt `!important`, so a dark value like that counts as none.

The terminals read the value of a token once the web browser has replaced each
`var()` in it. A terminal colour can therefore be a reference which resolves to
a plain colour in each mode the theme offers, through as many other references
as there are. For example, `var(--educates-color-ink)` can be used even when the
theme doesn't set that token, as Educates' own value is a plain colour. When a
value resolves to a `color-mix()`, or to nothing, the mistake says so:

```
theme/workshop-dashboard.css:4: --educates-terminal-red is var(--educates-color-accent-soft), which in light mode resolves to color-mix(in srgb, rgb(13,110,253) 20%, #fff), and that isn't a colour written as the terminals need it, such as #fdf6e3 or rgba(9, 105, 218, 0.2)
```

Note that a reference is resolved with the values of the workshop dashboard,
since that is the page with the terminals. It has no value of its own for the
tokens of the workshop instructions, such as `--educates-code-ink`, so set those
in `workshop-dashboard.css` too if a terminal colour refers to them.

What a stylesheet of the theme imports counts as its own, so tokens which the
three stylesheets share can sit in a file which each of them imports.

The options are:

* `--json` - Print a JSON object in place of the text. Its `sound` is true when
  there are no mistakes, and its `mistakes` lists each with its `rule`, `file`,
  `line` and `message`. The `file` and `line` are null where the mistake has
  none. Its `warnings` lists each warning about contrast.
* `--checkout <dir>` - Take the theme tokens from another checkout of Educates,
  such as one of the release you install the theme on. By default, they come
  from the checkout the theme tuner is in.

The tokens are read from the stylesheets of the workshop dashboard, the workshop
instructions and the training portal, and from the list of terminal tokens in
the source of the workshop dashboard, each time the command runs. A token added
to Educates is therefore known with no change to the theme tuner.

Contrast warnings
-----------------

The `check` command also warns about text that is hard to read. It takes each
pair of text and background on the pages, such as links on the instructions'
page, and works out its contrast in each mode the theme offers. A colour the
theme leaves unset counts with the value Educates gives it. The command warns
about each pair with less than 4.5:1, the least the Web Content Accessibility
Guidelines ask for, and names the pair, the mode, the ratio and the parts of
the pages it is seen in:

```
theme/workshop-instructions.css:3: warning: --educates-color-on-accent on --educates-color-accent has a contrast of 2.85:1 in light mode, below 4.5:1 (Continue button, Table of contents, Primary buttons)
No mistakes found, and 1 warning.
```

A warning doesn't make the command fail, so whether to accept it is up to you.
The file and line are where the theme sets the text, or else the background. A
warning that names the directory alone is about two colours the theme leaves
unset.

Educates' default theme has seven warnings. In light mode they are for links,
which have 4.27:1 on the instructions' page, 3.42:1 in a note, 4.30:1 in a
warning and 3.70:1 in a danger, and for the title of the page in the bar of the
instructions at 3.67:1. In dark mode they are for the black of the terminals at
3.00:1 and the labels in the body of a clickable action at 4.15:1.

Two texts of the instructions have no token of their own, and are named by how
their stylesheet mixes them from one. The title of the page in the bar is the
text on the header at 85%, with the header showing through. The current page in
the open table of contents is the accent at 80%, mixed with black in light mode
and with white in dark mode, on a row which has a tenth of the accent. To make
one of them easier to read, change the token it is mixed from, or for the title
the header.

The colours are resolved as a web browser does. A `var()` takes the value the
page has for that property, or its fallback when the property has none. One
that refers back to itself has none. A `color-mix()` in `srgb` is mixed, and a
transparent colour is laid over what is under it. The accent and the strong
accent follow Bootstrap's `--bs-primary-rgb` and `--bs-link-color-rgb`, whether
the theme sets them or not.

The contrast is judged with the values the root element of a page has, from the
rules on `:root`, on `html` and on `[data-bs-theme="dark"]`, alone or together.
When a theme sets a token a pair uses in any other rule, such as one on `.card`
or one inside `@media`, the command warns that the contrast with that value
wasn't judged, and gives the file, the line and the rule:

```
theme/training-portal.css:12: warning: --educates-color-surface is set under .card, which isn't read here, so the contrast with this value wasn't judged (Menus, Catalogue cards)
```

You will then need to check the text there yourself. Be aware that only the
stylesheets in the directory of the theme are read, so the command doesn't know
of a token set by its HTML files, by its scripts or by a stylesheet it imports
from another host.

When a colour can't be resolved, such as one written with `lch()`, the command
warns that the contrast can't be told and gives the reason. You will then need
to check that pair yourself. When a value can't be a colour at all, the warning
says that it isn't one, and you will need to correct it.

Note that a terminal colour which the theme leaves unset in light mode is the
terminal's own default, made for a black background. Some of those defaults are
below 4.5:1 even there, so a theme which sets no terminal colours is warned
about them. Care should be taken to set all of the terminal colours when you
change the background.

With `--json`, each warning has the `rule`, `file`, `line` and `message` of a
mistake, and in `components` the parts of the pages it is seen in. Its `rule` is
one of these:

* `low-contrast` - A pair below 4.5:1. The warning also has the tokens of its
  `text` and `background`, or the `color-mix()` of one, its `mode` and its
  `ratio`.
* `unknown-contrast` - A pair whose contrast can't be told. The warning has the
  same fields, with a `ratio` that is null.
* `unread-token` - A token set in a rule that isn't read. The warning has its
  name as `token` in place of the fields above.

Tuning Educates' own defaults
-----------------------------

If you maintain Educates, you can edit the values it gives the theme tokens in
the same way as a theme. To open the tuner on them, you can run:

```
make theme-tuner DEFAULTS=true
```

or `tune --defaults` when you run the command itself. The tuner never opens them
because the directory of a theme was left out. `PREVIEWS` and `PORT` work as
they do for a theme.

Be aware that a save then changes the stylesheets of your checkout, which every
install of Educates takes its colours, fonts and corner radii from. The tuner
says so at the top of the editor. To leave your checkout alone, give the
directory of another one with `--checkout`.

The files it edits are:

* The stylesheets of the workshop dashboard, the workshop instructions and the
  training portal. They give the theme tokens their values.
* The stylesheets of Educates' default theme, in the chart of the session
  manager. They colour the terminals. The previews wear this theme.

Each token shows its light and its dark value, with every stylesheet that sets
it. You can also edit the colour mixes that Educates has in custom properties
which aren't theme tokens, such as the hover shades of the primary buttons. They
come after the tokens, and are listed with the component they are of too. Note
that a mix which is the value of an ordinary property, such as `color`, isn't
among them, nor is one that you replaced by a reference to a token.

A value you change is saved in every stylesheet that sets it for that mode, so
that they keep the same values. When none of them has a dark value yet, it is
added to those that have the light one. For a mix in a rule such as
`.btn-primary`, this is a rule for dark mode after it. A token that no
stylesheet sets, as is the case for the font size of the terminals, can't be
edited.

The accent and the strong accent are saved as Bootstrap's `--bs-primary-rgb` and
`--bs-link-color-rgb` alone, since the tokens take their value from these. They
therefore have to be opaque, and written in a way the tuner can read. When you
only change the light one, the dark one is written out beside it, as the light
one would otherwise replace it.

As well as for the reasons "Saving your changes" above gives, the tuner refuses
to save a value that another rule of a stylesheet would keep from showing, and
one which refers to a theme token there isn't.

Updating what repeats the defaults
----------------------------------

Other files repeat the values of the defaults, and the tuner doesn't write them.
After a save it lists what is left to do in two of them, for every value that
has changed since you opened it:

* `project-docs/installation-guides/workshop-themes.md` gives the light and dark
  values of the theme tokens. The tuner names each line which gives an old value
  or a colour that follows from one, with the new value. It also names each line
  which describes a token you changed, for you to read again.
* `installer/operator/internal/controller/platform/website_theme_test.go` checks
  the terminal colours of the default theme, such as their contrast. To run it,
  you can use `make ci-operator`.

The list is made again at each save, so a line you have updated by then is no
longer in it. It is gone once you reload the page of the tuner, so work through
it before you do.

You will then need to look at the following yourself, since the tuner doesn't:

* The comments in the stylesheets, which describe some of the colours in words.
* The files `theme-tokens.mjs` and `color-mode-probes.mjs`, with their tests, in
  `hack/harnesses/session-acceptance/src/`. They hold the text, the borders and
  the dark background that a workshop session is expected to show.
* `hack/harnesses/session-acceptance/README.md`, which gives the same values of
  the text and the borders.
* The tests of the theme tuner, some of which expect the values that Educates
  has.
* The release notes, since a new default changes what a user sees.

To check that the stylesheets agree, and to run the tests of the theme tuner,
you can run `make ci-workshop-gateway`, which "What CI checks" below describes.

Checking the component map
--------------------------

The component map, in `lib/components.ts`, names the parts of the pages. For
each one, such as the tabs of the dashboard, it lists the theme tokens which
colour it, the selectors that find it on each page and its pairs of text and
background. The contrast warnings are worked out from it.

To check that the map agrees with the theme tokens, you can run:

```
hack/theme-tuner/theme-tuner.ts check-components
```

This will print a line for each theme token that belongs to no component, with
the file and line which declares it, and for each component with a token that
does not exist. It exits 0 when there are none, and 1 otherwise. To read the
theme tokens from another checkout of Educates, set `--checkout`.

When you add, rename or remove a theme token, change the map as well, as CI
fails until they agree. The declaration of the colour modes,
`--educates-color-modes`, needs no component, since it colours nothing.

Note that this doesn't look at the selectors, which "Checking the tuner in
Chrome" below does, or at whether a component has every token which colours it.

Checking the tuner in Chrome
----------------------------

When you change the pages of Educates that the tuner previews, the component map
or the tuner itself, you should check that the tuner still works on those pages.
To do this, you can run:

```
make verify-theme-tuner
```

This will open the tuner in headless Chrome on a theme of its own, with every
preview. It uses the tuner as a person does, with the mouse and the keyboard,
and takes about a minute. It prints a line for each step, with what is wrong
below it:

```
ok    The previews load in both modes, with the Theme
WRONG The selectors of every component match an element
        Tabs: #workarea-nav .nav-tab matches no element on the dashboard in light mode
...
1 of 15 steps went wrong.
```

It exits 0 when nothing is wrong, and 1 otherwise. The steps are about:

* The previews - Each one loads in both modes, with no error on the console of
  the web browser and no request that fails. Every component of the map is found
  on the pages it names. A click on a page selects its component, and the page
  can be used once clicks don't select.
* The editor - A colour is changed as text, with the sliders and with the colour
  picker, and shows on the pages and in the terminals of its mode alone. A
  change can be undone, and stays when the page is loaded again. The switch of
  the modes has only the previews of those modes shown.
* The save - The diff is shown before anything is written, and the files then
  have what it says. A file which has changed since the diff isn't written over.

Note that the check opens a theme, so it doesn't go through what is particular
to tuning Educates' own defaults.

A selector has to match an element on one of the pages it is for. An element
which the page hides counts, such as a dialog that isn't open, since it is still
in the page. Note that some elements are only added a while after a page has
loaded. The hint to click on an action takes over five seconds, so the check
waits for up to 15 seconds before it reports a selector.

The check needs the tools of every preview, Google Chrome and Puppeteer.
Puppeteer comes with the packages of the session acceptance harness, which you
can install by running `npm ci` in `hack/harnesses/session-acceptance`. When
something is missing, the check names it and starts nothing. Chrome is expected
at its usual place. If yours is somewhere else, you can set `CHROME_PATH` to its
path, or run the command itself with `--chrome`:

```
hack/theme-tuner/theme-tuner.ts check-tuner --chrome <path>
```

Note that CI doesn't run this check, and no test looks at the page of the tuner.
Care should therefore be taken to run the check yourself before you commit such
a change.

The check never writes to the checkout or to a theme of yours, as its theme is
in a temporary directory. When it ends, it stops the tuner and Chrome, and
removes that directory. It does the same when you interrupt it with Ctrl+C. A
step which doesn't come to an end is given up, and the whole check stops by
itself after about six minutes.

Note that the check can't clean up when it is killed with `kill -9`. The tuner
then keeps running, and the directory `theme-tuner-check-*` stays in the
temporary directory of your machine, so you should stop and remove them
yourself.

The steps are in `tuner-check/steps/`, and the theme is in
`tuner-check/theme.ts`. When you add a way to edit or to save to the tuner, add
a step for it too. A step should use the mouse and the keyboard, through
`tuner-check/tuner-page.ts`, as setting a value from a script works even on a
control that a person can't use.

Running the tests
-----------------

To run the tests of the theme tuner, you can run:

```
make test-theme-tuner
```

This will run the command line on small themes and check what it prints and how
it exits, and what the tuner serves. The packages of the workshop gateway are
installed first when they are missing. The tests themselves need no web browser.

The tests open the tuner with the preview of the dashboard alone, so that they
need no other tool. A test of a preview that needs one should open that preview
by name, and be skipped with the reason where the tool is missing. The tests of
the workshop instructions are skipped where Hugo or ytt is missing, and those of
the training portal where uv is, so care should be taken to run them with all
three installed when you change those previews.

The tests use no network other than the loopback address, apart from those of
the training portal, which need one the first time. This is because uv then
downloads its packages.

The tests of tuning Educates' own defaults save on a copy of the stylesheets.
Never open the tuner with `--defaults` on the checkout itself in a test, as
`copiedCheckout` in `test/defaults.ts` makes a copy to use.

The web sites that `brand` is tested on are in `test/fixtures/sites/`, and are
served from the loopback address. The companies and their fonts are made up.
Never save a page of a real company there, since this repository is public. The
tests of `font` run against a stand-in for Google Fonts, in
`test/fake-google-fonts.ts`.

What CI checks
--------------

The workshop gateway workflow checks the theme tuner with the checks of the
workshop gateway. It runs when the theme tuner or a stylesheet that it reads
changes. To run the same checks, you can run:

```
make ci-workshop-gateway
```

The checks which concern the theme tuner are:

* The tests, which `make test-theme-tuner` runs. The CI job has none of Hugo,
  ytt and uv, so it skips the tests of the previews which need them.
* The component map, which `make verify-theme-tuner-components` checks by
  running `check-components`.
* The role tokens, which have to have the same values in the stylesheets of the
  workshop dashboard, the workshop instructions and the training portal. This is
  a part of `make test-workshop-gateway`.

The `check-tuner` command isn't among them, since it needs Chrome and the tools
of every preview.

Adding a command
----------------

Each command is a module of its own in `commands/`, which exports its `usage`
and a `run` function that takes its arguments and returns its exit code. To add
one, name it in the table of `theme-tuner.ts`, with a summary for the usage.
What the commands share is in `lib/`, and the tests of a command are in
`test/<command>.test.ts`.

The code that reads a brand, works out the tokens of a draft and downloads a
font is in `brand/`, so that another project can copy the directory whole.
Nothing in it imports from outside the directory, or from an installed package.
It is given the colours of Educates that a brand's are measured against, which
`lib/educates-look.ts` reads.

A command is loaded only when it is asked for. Care should be taken that one
which needs installed packages imports them itself, and not through `lib/`, so
that the others keep running with Node.js alone.

Adding a preview
----------------

The tuner is in `tuner/`, where `server.ts` serves its page, the previews and
what they load. The page itself is in `tuner/page/`. What it changes in a
preview is worked out in `tuner/values.ts`, which uses nothing of Node.js, so
that the page and the server can share it. What a save writes to the files is
worked out from it too, in `tuner/saving/`.

Each kind of preview is a module in `tuner/previews/`, listed in
`tuner/previews.ts`. It says which page of Educates it shows, the tools it needs
and how to get them, the views it has, the parts that can be shown on request
and how each file is served. The tools are only looked for when the preview is
opened. A preview should take the page from the sources of Educates rather than
hold a copy, so that it can't differ from the real one.

The tuner adds a script to each page, `tuner/previews/frame.ts`, which sets the
changed tokens and outlines the selected component. A preview whose own script
has to follow a change, as the terminals do, can listen for the event named in
`tuner/previews/messages.ts`.

The page with everything a theme colours in the workshop instructions is
`tuner/previews/instructions-tour.md`. When you add a component of the workshop
instructions to the component map, add an element it finds to that page too, so
that the component can be seen in the tuner. "Checking the tuner in Chrome"
above reports a component which has none.

Note that the packages come from the workshop gateway, and the theme tuner has
no `package.json` of its own. To try a change in the page or in a preview,
restart the tuner, as it bundles their scripts when it starts. When you are
done, check the tuner in Chrome, as no test covers the page.

Changing the training portal's pages
------------------------------------

The pages of the `portal` preview are rendered by
`tuner/previews/portal-render.py`, which uv runs. It reads the templates and the
settings of the training portal each time. The versions of the packages are
those in the `uv.lock` of the training portal. A change to a template, a notice
added to one or an upgrade of Django therefore shows with no change to the
tuner.

The views of the training portal need its database, so the script has views of
its own, which give the templates the same values. When a template comes to use
a value or an address which the script doesn't give it, the page is replaced by
an error with the template, the line and what it lacks:

```
training-portal/src/project/templates/registration/login.html:9: the value support_address
```

You will then need to add it to the view of the page or to the addresses in the
script. This is so even where the template only tests the value with `if`, since
the page would otherwise show without what depends on it.

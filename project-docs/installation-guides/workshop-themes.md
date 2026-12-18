Workshop Themes
===============

A theme changes the look of the training portal, the workshop dashboard and the workshop instructions, such as to match the site a workshop is embedded in. It is a set of HTML, JavaScript and CSS files, which each of those pages loads in addition to its own.

An install of Educates can hold several themes. It uses one of them as its default, and a training portal can select another.

The workshop dashboard and the workshop instructions take their colours, fonts and corner radii from theme tokens, CSS custom properties which a theme sets. A theme can also style the elements of the pages by their classes.

(overriding-styling-of-the-workshop)=
Providing a theme
-----------------

A theme is a secret holding the files of the theme under these keys. A file the theme does not need can be left empty.

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: workshops-example-com-theme
  namespace: themes
stringData:
  workshop-dashboard.html: ""
  workshop-dashboard.css: ""
  workshop-dashboard.js: ""
  workshop-instructions.html: ""
  workshop-instructions.css: ""
  workshop-instructions.js: ""
  workshop-started.html: ""
  workshop-finished.html: ""
  training-portal.html: ""
  training-portal.css: ""
  training-portal.js: ""
```

To make the theme available, add an entry naming its secret under ``themes`` in the spec of the ``SessionManager`` custom resource. If you deploy with a configuration of the CLI other than ``EducatesConfig``, list the ``name`` and ``namespace`` of the secret under ``websiteStyling.themeDataRefs`` instead.

```yaml
spec:
  themes:
  - name: workshops-example-com-theme
    source:
      type: Secret
      secretRef:
        name: workshops-example-com-theme
        namespace: themes
```

To use the theme as the default of the install, set ``defaultTheme``, or ``websiteStyling.defaultTheme`` in a configuration of the CLI, to the name of its entry. A training portal can select a theme of its own with ``portal.theme.name``, as [Selecting the user interface theme](selecting-the-user-interface-theme) describes.

Note that every item of the secret is made available to the training portal and the workshop dashboard. You can therefore add further files to the secret, such as images, and refer to them from the HTML, JavaScript or CSS of the theme.

(workshop-theme-tokens)=
Styling with theme tokens
-------------------------

A theme sets the theme tokens on ``:root`` in its ``workshop-dashboard.css`` file for the workshop dashboard, and in its ``workshop-instructions.css`` file for the workshop instructions. The two are separate pages, so a theme which wants both to follow a token sets it in both files.

```css
:root {
  --educates-color-accent: #7b33ea;
  --educates-color-header: #12012a;
  --educates-color-on-header: #ffffff;
  --educates-font-sans: "Figtree", system-ui, sans-serif;
}
```

The tokens come in two layers. The role tokens name what a value is for, such as the accent or the text, and every element of that role follows them, so a theme setting a dozen role tokens restyles the whole of both pages. The component tokens each name one element, such as the header of a clickable action, and a theme sets one to change that element alone.

Educates sets none of the role tokens. Where a theme leaves a role token unset, each element reading it keeps its own colour, so a theme which sets no token leaves the pages with Educates' own colours.

Note that the training portal's own pages don't read the tokens. A theme styles them in ``training-portal.css`` by their classes.

Role tokens
-----------

Each role token below says what follows it, and the value each of those elements keeps where the theme leaves it unset. The role tokens also set Bootstrap's own variables, which Bootstrap's components follow, such as the dialogs and dropdown menus.

* ``--educates-color-background`` - The background of the pages, which sets ``--bs-body-bg``, ``#fff``. It is also the background of images in the instructions, ``#fff``, and of code and code blocks, ``lightyellow``, through their component tokens.
* ``--educates-color-surface`` - The background of panels, which sets ``--bs-tertiary-bg``, ``#f8f9fa``, as in the steps of the table of contents. It is also the background of the instructions' page, ``#fafafa``, through its component token.
* ``--educates-color-ink`` - The text, which sets ``--bs-body-color``, ``#212529``. It is also the text of the instructions' page, ``#555``, and of its headings, ``#222``, and the text of code, code blocks, clickable actions and notes, through their component tokens.
* ``--educates-color-ink-muted`` - Secondary text, which sets ``--bs-secondary-color``, ``rgba(33, 37, 41, 0.75)``. It is also the text of blockquotes, ``#6a737d``, and of the step count and the table of contents button in the bottom bar of the instructions, ``#555``.
* ``--educates-color-line`` - Borders, which sets ``--bs-border-color``, ``#dee2e6``. It is also the border of the instructions' page and of the terminals, ``#e9e9e9``, of images, ``#d6d6d6``, of blockquotes, ``#dfe2e5``, of code blocks and clickable actions, ``#eee``, and of the table of contents button, ``#adb5bd``.
* ``--educates-color-accent`` - The brand colour, which sets ``--bs-primary``, otherwise the colour of ``--bs-primary-rgb``, ``#0d6efd``. The current page and the step ring in the instructions follow ``--bs-primary``, and the primary buttons, the selected tab of the dashboard and the selected item of a dropdown menu keep ``#0d6efd`` without the accent. It is also the colour of the pulse around the next clickable action, ``#1e90ff``.
* ``--educates-color-accent-strong`` - Links and other text in the brand colour, which sets ``--bs-link-color``, ``#0d6efd``, and ``--bs-link-hover-color``, ``#0a58ca``. It colours the links of the pages, which otherwise take Bootstrap's link colour, and the hint shown on the first clickable action, ``#1a5276``.
* ``--educates-color-on-accent`` - The text on the accent, as on the primary buttons, the selected tab and the step of the current page, ``#fff``.
* ``--educates-color-accent-soft`` - A pale shade of the accent, which sets ``--bs-primary-bg-subtle``, ``#cfe2ff``. It is also the background of the header of clickable actions, ``lightskyblue``, and of notes, ``#e2f0f7``, through their component tokens.
* ``--educates-color-header`` - The bar of the instructions, the backdrops of the dashboard's dialogs and the cover shown while a workshop session starts. Without it they take the accent, which is ``#0d6efd`` for the bar and ``#007bff`` for the backdrops and the cover.
* ``--educates-color-on-header`` - The icons and text on the header, ``#fff``, such as the titles in the bar of the instructions, and the spinner of the cover.
* ``--educates-font-sans`` - The font of the pages, which sets ``--bs-font-sans-serif``, Bootstrap's system font stack.
* ``--educates-font-heading`` - The font of headings. Without it, headings take the font of the pages.
* ``--educates-radius-card`` - The corners of cards, which sets ``--bs-border-radius-lg``, ``0.5rem``, as in the dialogs. It is also the corners of the instructions' page and of admonitions, ``0``, of images, ``4px``, and of the top of the table of contents, ``12px``.
* ``--educates-radius-control`` - The corners of controls, which sets ``--bs-border-radius``, ``0.375rem``, and ``--bs-border-radius-sm``, ``0.25rem``, as in buttons.

The hover and pressed shades of the primary buttons are the accent mixed with black.

Note that Bootstrap's classes which read a colour as a triplet of numbers, such as ``bg-primary`` and ``text-primary``, which read ``--bs-primary-rgb``, don't follow the role tokens. This is because CSS can't compute a triplet from a colour. A theme whose workshop content uses those classes sets the triplets as well, and the elements of the instructions which take their colour from ``--bs-primary-rgb`` still follow it where the theme sets no accent.

Component tokens
----------------

Each component token below defaults to a role token, and to the colour given where the theme sets that role token neither. A token with no role token has its colour alone.

* ``--educates-page-background`` - The background of the instructions' page. Defaults to ``--educates-color-surface``, or ``#fafafa``.
* ``--educates-code-ink`` - The text of inline code. Defaults to ``--educates-color-ink``, or ``#555``.
* ``--educates-code-background`` - The background of inline code. Defaults to ``--educates-color-background``, or ``lightyellow``.
* ``--educates-code-block-ink`` - The text of code blocks. Defaults to ``--educates-color-ink``, or ``#657b83``.
* ``--educates-code-block-background`` - The background of code blocks. Defaults to ``--educates-color-background``, or ``lightyellow``.
* ``--educates-action-header-ink`` - The text in the header of a clickable action. Defaults to ``--educates-color-ink``, or the colour of the text around the action.
* ``--educates-action-header-background`` - The header of a clickable action which has not run. Defaults to ``--educates-color-accent-soft``, or ``lightskyblue``.
* ``--educates-action-success-background`` - The header of a clickable action which succeeded, ``yellowgreen``.
* ``--educates-action-running-background`` - The header of a clickable action which is running, ``orange``. It is also the colour of the pulse around a failed clickable action waiting to be run again.
* ``--educates-action-failure-background`` - The header of a clickable action which failed, ``orangered``.
* ``--educates-action-body-ink`` - The text of the body of a clickable action. Defaults to ``--educates-code-block-ink``.
* ``--educates-action-body-background`` - The background of the body of a clickable action, and of its form. Defaults to ``--educates-code-block-background``.
* ``--educates-admonition-note-ink`` - The text of a note. Defaults to ``--educates-color-ink``, or ``#2e6b89``.
* ``--educates-admonition-note-background`` - The background of a note. Defaults to ``--educates-color-accent-soft``, or ``#e2f0f7``.
* ``--educates-admonition-note-line`` - The border of a note. Defaults to ``--educates-color-accent-soft``, or ``#bce8f1``.
* ``--educates-admonition-warning-ink`` - The text of a warning, ``#7a6032``.
* ``--educates-admonition-warning-background`` - The background of a warning, ``#fffae5``.
* ``--educates-admonition-warning-line`` - The border of a warning, ``#fbeed5``.
* ``--educates-admonition-danger-ink`` - The text of a danger admonition, ``#7f3130``.
* ``--educates-admonition-danger-background`` - The background of a danger admonition, ``#fde3e3``.
* ``--educates-admonition-danger-line`` - The border of a danger admonition, ``#eed3d7``.

The terminals have component tokens of their own, ``--educates-terminal-*``, which keep the defaults of the terminal where a theme leaves them unset, as [Terminal colours and font size](terminal-colours-and-font-size) describes.

The names of the tokens are kept stable from one release to the next, and a token which has to go is deprecated first.

(terminal-colours-and-font-size)=
Terminal colours and font size
------------------------------

The terminals of a workshop session take their colours and font size from the theme. To set them, set the ``--educates-terminal-*`` custom properties on ``:root`` in the ``workshop-dashboard.css`` file of the theme.

```css
:root {
  --educates-terminal-background: #fdf6e3;
  --educates-terminal-foreground: #073642;
  --educates-terminal-cursor: #586e75;
  --educates-terminal-selection-background: #93a1a1;
  --educates-terminal-red: #dc322f;
  --educates-terminal-green: #859900;
  --educates-terminal-font-size: 14px;
}
```

Each property sets a key of the theme of xterm.js, the terminal emulator of the workshop dashboard. A property the theme leaves unset, or sets to an empty value, keeps the default of xterm.js, so a theme which sets none of them gives terminals white text on black.

```text
| Custom property                          | xterm.js key        | Default                  |
|------------------------------------------|---------------------|--------------------------|
| --educates-terminal-background           | background          | #000000                  |
| --educates-terminal-foreground           | foreground          | #ffffff                  |
| --educates-terminal-cursor               | cursor              | #ffffff                  |
| --educates-terminal-cursor-accent        | cursorAccent        | #000000                  |
| --educates-terminal-selection-background | selectionBackground | rgba(255, 255, 255, 0.3) |
| --educates-terminal-black                | black               | #2e3436                  |
| --educates-terminal-red                  | red                 | #cc0000                  |
| --educates-terminal-green                | green               | #4e9a06                  |
| --educates-terminal-yellow               | yellow              | #c4a000                  |
| --educates-terminal-blue                 | blue                | #3465a4                  |
| --educates-terminal-magenta              | magenta             | #75507b                  |
| --educates-terminal-cyan                 | cyan                | #06989a                  |
| --educates-terminal-white                | white               | #d3d7cf                  |
| --educates-terminal-bright-black         | brightBlack         | #555753                  |
| --educates-terminal-bright-red           | brightRed           | #ef2929                  |
| --educates-terminal-bright-green         | brightGreen         | #8ae234                  |
| --educates-terminal-bright-yellow        | brightYellow        | #fce94f                  |
| --educates-terminal-bright-blue          | brightBlue          | #729fcf                  |
| --educates-terminal-bright-magenta       | brightMagenta       | #ad7fa8                  |
| --educates-terminal-bright-cyan          | brightCyan          | #34e2e2                  |
| --educates-terminal-bright-white         | brightWhite         | #eeeeec                  |
| --educates-terminal-font-size            | fontSize            | 15px                     |
```

The colours from ``--educates-terminal-black`` to ``--educates-terminal-bright-white`` are the sixteen colours a program in the terminal selects by number, such as for a coloured shell prompt.

Give a colour as a hexadecimal value, such as ``#fdf6e3``, or with ``rgba()`` for one that is partly transparent. A value which xterm.js cannot read as a colour keeps the default. Note that xterm.js draws an opaque selection background at 30 percent opacity, so that the text under it stays readable.

The ``--educates-terminal-font-size`` property gives the font size in pixels, written with its unit, such as ``14px``. A size in another unit, such as ``1rem``, keeps the default. This is because the value of a custom property is read as it is written, and is not converted to pixels.

The terminal page the workshop user opens with Open Terminal in the menu of the workshop dashboard also loads ``workshop-dashboard.css``, so its terminal takes the same colours and font size. When the workshop user leaves full screen, the terminals take the colours of the theme again.

Note that the font of the terminals is that of Educates, and a theme cannot change it.

(styling-the-classes-of-the-pages)=
Styling the classes of the pages
--------------------------------

A theme can style the pages by their classes and element IDs as well. Its files are loaded after the pages' own styles, so a rule as specific as the one it overrides wins over the colour the tokens give. For example, a rule on ``.clickable-action__header`` sets the header of every clickable action which has not run.

The bar of the instructions keeps Bootstrap's ``bg-primary`` class, and its colour from the tokens is set with ``!important`` to override that class. A theme's rule on the bar with ``!important``, such as one for ``.header.page-navbar.bg-primary``, still wins over it.

The bar of the instructions shows the title of the workshop and, once the heading of the page has scrolled out of sight, the title of the page, as [Titles in the bar of the instructions](titles-in-the-bar-of-the-instructions) describes. Each has a class of its own, so that a theme whose header carries its own branding can hide either:

* ``header-titles`` - Both titles.
* ``header-workshop-title`` - The title of the workshop.
* ``header-page-title`` - The title of the page, with the separator before it.
* ``header-title-separator`` - The separator between the titles, inside ``header-page-title``.

For example, to show only the title of the page, hide the title of the workshop and the separator.

```css
.header-workshop-title,
.header-title-separator {
  display: none;
}
```

Note that the classes and element IDs of the pages are not part of the theme contract, and can change between releases. A theme which does what it needs through the tokens needs no change when the markup of the pages changes.

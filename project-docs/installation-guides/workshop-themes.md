Workshop Themes
===============

A theme changes the look of the training portal, the workshop dashboard and the workshop instructions, such as to match the site a workshop is embedded in. It is a set of HTML, JavaScript and CSS files, which each of those pages loads in addition to its own.

An install of Educates can hold several themes. It uses one of them as its default, and a training portal can select another.

The training portal, the workshop dashboard and the workshop instructions take their colours, fonts and corner radii from theme tokens, CSS custom properties which a theme sets. A theme can also style the elements of the pages by their classes.

To build a theme of your own step by step, see [Creating a workshop theme](creating-a-workshop-theme).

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

If the training portal selects no theme, and the install names no default theme, the training portal uses Educates' default theme, as [Educates' default theme](educates-default-theme) describes.

Note that every item of the secret is made available to the training portal and the workshop dashboard. You can therefore add further files to the secret, such as images, and refer to them from the HTML, JavaScript or CSS of the theme.

(workshop-theme-tokens)=
Styling with theme tokens
-------------------------

A theme sets the theme tokens on ``:root`` in its ``training-portal.css`` file for the pages of the training portal, in its ``workshop-dashboard.css`` file for the workshop dashboard and in its ``workshop-instructions.css`` file for the workshop instructions. They are separate pages, so a theme which wants them all to follow a token sets it in each file.

```css
:root {
  --educates-color-accent: #a0522d;
  --educates-color-header: #2f4f4f;
  --educates-color-on-header: #ffffff;
  --educates-font-sans: "Noto Sans", system-ui, sans-serif;
}
```

The tokens come in two layers. The role tokens name what a value is for, such as the accent or the text, and every element of that role follows them, so a theme setting a dozen role tokens restyles the whole of each page. The component tokens each name one element, such as the header of a clickable action, and a theme sets one to change that element alone.

Educates gives every role token a value of its own, taken from the light colours of Bootstrap, which the training portal, the workshop dashboard and the workshop instructions are built with. A theme which sets no token keeps those values, and a rule of the theme's own can read any role token, whether the theme sets it or not. For example, a rule colouring an element of the theme with ``var(--educates-color-line)`` gets the colour of Educates' borders where the theme leaves that token unset.

Note that the training portal's pages read the role tokens alone. The component tokens style elements of the workshop dashboard and the workshop instructions.

(workshop-theme-role-tokens)=
Role tokens
-----------

Each role token below gives its value in Educates in light mode and says what follows it. The role tokens also set Bootstrap's own variables, which Bootstrap's components follow, such as the dialogs and dropdown menus.

* ``--educates-color-background`` - The background of the pages and of images in the instructions, ``#fff``, which sets ``--bs-body-bg``. Code and code blocks take it mixed with yellow, through their component tokens.
* ``--educates-color-surface`` - The background of panels, ``#f8f9fa``, which sets ``--bs-tertiary-bg``. The steps of the table of contents and the band behind the cards of the training portal's catalogue follow it, and the instructions' page through its component token.
* ``--educates-color-ink`` - The text, ``#212529``, which sets ``--bs-body-color``. It is also the text of the instructions' page and its headings, and of inline code and the headers of clickable actions, through their component tokens.
* ``--educates-color-ink-muted`` - Secondary text, ``rgba(33, 37, 41, 0.75)``, which sets ``--bs-secondary-color``. The table of contents and blockquotes follow it, as do the step count and the table of contents button in the bottom bar of the instructions. It is also the text of code blocks and of the bodies of clickable actions in light mode, through their component tokens.
* ``--educates-color-line`` - Borders, ``#dee2e6``, which sets ``--bs-border-color``. The borders of the instructions' page, images, blockquotes, the terminals, the table of contents button, the fields of forms and the cards of the training portal's catalogue follow it.
* ``--educates-color-accent`` - The brand colour, which sets ``--bs-primary``, and whose value is the colour of ``--bs-primary-rgb``, ``#0d6efd``. The primary buttons, the selected tab of the dashboard, the selected item of a dropdown menu and the focus ring of the fields of the training portal's forms follow it, as do the current page, the step ring and the pulse around the next clickable action in the instructions. The headers of clickable actions and the borders and text of notes take it mixed with the background or the text, through their component tokens.
* ``--educates-color-accent-strong`` - Links and other text in the brand colour, such as the hint shown on the first clickable action. It sets ``--bs-link-color`` to its value and ``--bs-link-hover-color`` to its value mixed with 20 percent of black. Its value is the colour of ``--bs-link-color-rgb``, ``#0d6efd``.
* ``--educates-color-on-accent`` - The text on the accent, ``#fff``, as on the primary buttons, the selected tab and the step of the current page.
* ``--educates-color-accent-soft`` - A pale shade of the accent, which sets ``--bs-primary-bg-subtle``. Its value is the accent mixed with 80 percent of the background, ``#cfe2ff``, so a theme which sets only the accent changes it too. It is also the background of notes, through their component token.
* ``--educates-color-header`` - The bar of the instructions, the bar at the top of the training portal's pages, the backdrops of the dashboard's dialogs and the covers which the training portal and the dashboard show while a workshop session starts. Its value is the accent.
* ``--educates-color-on-header`` - The icons and text on the header, ``#fff``, such as the titles in the bar of the instructions and of the training portal, and the spinner of the covers.
* ``--educates-font-sans`` - The font of the pages, Bootstrap's system font stack, which sets ``--bs-font-sans-serif``.
* ``--educates-font-heading`` - The font of headings. Its value is the font of the pages.
* ``--educates-radius-card`` - The corners of cards, ``0.5rem``, which sets ``--bs-border-radius-lg``, as in the dialogs. The instructions' page, admonitions, images, the top of the table of contents and the cards of the training portal's catalogue follow it.
* ``--educates-radius-control`` - The corners of controls, ``0.375rem``, as in buttons. It sets ``--bs-border-radius`` to its value and ``--bs-border-radius-sm`` to two thirds of it. The copy and run icons of clickable actions have corners of half of it.

The hover and pressed shades of the primary buttons are the accent mixed with black.

Note that Bootstrap's classes which read a colour as a triplet of numbers, such as ``bg-primary`` and ``text-primary``, which read ``--bs-primary-rgb``, don't follow the role tokens. This is because CSS can't compute a triplet from a colour. A theme whose workshop content uses those classes sets the triplets as well.

The accent and the strong accent take their values from the triplets ``--bs-primary-rgb`` and ``--bs-link-color-rgb``, so a theme which sets a triplet and not the role token changes everything which follows that role token. A theme which sets the role token as well gives it the colour the theme sets.

(workshop-theme-component-tokens)=
Component tokens
----------------

Each component token below defaults to a role token, or to a mix of role tokens, or has a colour of its own where no role token fits the element.

* ``--educates-page-background`` - The background of the instructions' page. Defaults to ``--educates-color-surface``.
* ``--educates-code-ink`` - The text of inline code. Defaults to ``--educates-color-ink``.
* ``--educates-code-background`` - The background of inline code. Defaults to ``--educates-color-background`` mixed with 12 percent of yellow, which is ``lightyellow`` on a white background.
* ``--educates-code-block-ink`` - The text of code blocks. Defaults to ``--educates-color-ink-muted``.
* ``--educates-code-block-background`` - The background of code blocks. Defaults to ``--educates-code-background``.
* ``--educates-action-header-ink`` - The text in the header of a clickable action. Defaults to ``--educates-color-ink``.
* ``--educates-action-header-background`` - The header of a clickable action which has not run. Defaults to ``--educates-color-accent`` mixed with 60 percent of ``--educates-color-background``, ``#9ec5fe``.
* ``--educates-action-success-background`` - The header of a clickable action which succeeded, ``yellowgreen``.
* ``--educates-action-running-background`` - The header of a clickable action which is running, ``orange``. It is also the colour of the pulse around a failed clickable action waiting to be run again.
* ``--educates-action-failure-background`` - The header of a clickable action which failed, ``orangered``.
* ``--educates-action-body-ink`` - The text of the body of a clickable action. Defaults to ``--educates-code-block-ink``.
* ``--educates-action-body-background`` - The background of the body of a clickable action, and of its form. Defaults to ``--educates-code-block-background``.
* ``--educates-admonition-note-ink`` - The text of a note. Defaults to ``--educates-color-accent`` mixed with 40 percent of ``--educates-color-ink``, ``#1551a8``.
* ``--educates-admonition-note-background`` - The background of a note. Defaults to ``--educates-color-accent-soft``.
* ``--educates-admonition-note-line`` - The border of a note. Defaults to ``--educates-color-accent`` mixed with 60 percent of ``--educates-color-background``, ``#9ec5fe``.
* ``--educates-admonition-warning-ink`` - The text of a warning, ``#7a6032``.
* ``--educates-admonition-warning-background`` - The background of a warning, ``#fffae5``.
* ``--educates-admonition-warning-line`` - The border of a warning, ``#fbeed5``.
* ``--educates-admonition-danger-ink`` - The text of a danger admonition, ``#7f3130``.
* ``--educates-admonition-danger-background`` - The background of a danger admonition, ``#fde3e3``.
* ``--educates-admonition-danger-line`` - The border of a danger admonition, ``#eed3d7``.

Note that a code block whose fence names its language, such as ``yaml``, is highlighted for that language, and takes the colours of the highlighting style in place of the code block tokens.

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

Each property sets a key of the theme of xterm.js, the terminal emulator of the workshop dashboard. A property the theme leaves unset, or sets to an empty value, keeps the default of xterm.js, so a theme which sets none of them gives terminals white text on black. In dark mode, a property the theme leaves unset takes the dark value Educates gives it instead, as [Light and dark modes](workshop-theme-color-modes) describes.

Be aware that a property the theme sets on ``:root`` alone keeps its value in dark mode too, beside the dark values Educates gives the others. A theme which offers dark mode therefore also gives the dark value of each terminal property it sets, under ``[data-bs-theme="dark"]``.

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

The terminal page the workshop user opens with Open Terminal in the menu of the workshop dashboard also loads ``workshop-dashboard.css``, so its terminal takes the same colours and font size. Going in and out of full screen leaves the colours of the terminals as they are, so colours which a program in a terminal sets survive it.

Note that the font of the terminals is that of Educates, and a theme cannot change it.

(workshop-theme-color-modes)=
Light and dark modes
--------------------

A theme can offer the workshop user a dark mode as well as a light one. To do so, declare the modes the theme supports with ``--educates-color-modes`` on ``:root`` in both ``workshop-dashboard.css`` and ``workshop-instructions.css``. To offer the modes on the pages of the training portal too, declare them in ``training-portal.css`` as well.

```css
:root {
  --educates-color-modes: light dark;
}
```

A value of ``light dark`` lets the workshop user choose Light, Dark or System from a menu in the bar of the workshop dashboard, as [Choosing light or dark mode](choosing-light-or-dark-mode) describes, and from the same menu in the bar of the training portal's pages when ``training-portal.css`` declares it. A value of ``dark`` makes the pages always dark, with no menu. A theme which declares nothing, or ``light``, is light only, with no menu.

Note that the declaration has to be in each file. This is because the instructions and the terminal page, when the workshop user opens one in a window of its own, each read it from the one file they load, ``workshop-instructions.css`` or ``workshop-dashboard.css``, as the training portal's pages read it from ``training-portal.css``.

A page in dark mode has its ``data-bs-theme`` attribute set to ``dark``, which Bootstrap's own components follow. A theme gives its dark value for a token under ``[data-bs-theme="dark"]``, beside its light value on ``:root``.

```css
:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
  --educates-terminal-background: #fdf6e3;
  --educates-terminal-foreground: #073642;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
  --educates-terminal-background: #1c2626;
  --educates-terminal-foreground: #e0eeee;
}
```

Educates gives its role tokens dark values of its own, and dark values too for the component tokens which have a colour of their own and for the terminal tokens, so a theme which sets only some tokens still has a whole dark page. Educates sets its dark values under ``[data-bs-theme="dark"]`` as well, and the files of the theme are loaded after Educates' own, so the dark values of the theme win over them.

Be aware that a token which a theme sets on ``:root`` alone keeps that value in dark mode too. This is because the theme's rule on ``:root`` comes after Educates' dark values and is as specific as they are. A theme which offers dark mode therefore gives a dark value for each token it sets.

The role tokens take these values in dark mode, on the training portal's pages as on the workshop dashboard and the workshop instructions:

* ``--educates-color-background`` - ``#0d1117``.
* ``--educates-color-surface`` - ``#161b22``.
* ``--educates-color-ink`` - ``#e6edf3``.
* ``--educates-color-ink-muted`` - ``#9198a1``.
* ``--educates-color-line`` - ``#30363d``.
* ``--educates-color-accent`` - The colour of ``--bs-primary-rgb``, as in light mode.
* ``--educates-color-accent-strong`` - The colour of ``--bs-link-color-rgb``, which Bootstrap sets to ``#6ea8fe`` in dark mode. Links take it mixed with 20 percent of white on hover.
* ``--educates-color-on-accent`` - ``#fff``.
* ``--educates-color-accent-soft`` - The accent mixed with 80 percent of the background, as in light mode.
* ``--educates-color-header`` - The accent mixed with 65 percent of the background.
* ``--educates-color-on-header`` - ``#fff``.

The soft accent and the header mix the accent into the background, so a theme which sets only the accent, or its triplet, colours them in dark mode too. The component tokens which mix the accent into the background or the text do so in dark mode as well.

The component tokens which have a colour of their own, and the text of code blocks, take these values in dark mode, and the others follow their role tokens:

* ``--educates-code-background`` - ``--educates-color-background`` mixed with 14 percent of amber, ``#d29922``, which ``--educates-code-block-background`` follows.
* ``--educates-code-block-ink`` - ``--educates-color-ink``, since the muted text reads too dimly on the dark code blocks.
* ``--educates-action-success-background`` - ``#3d5a1a``.
* ``--educates-action-running-background`` - ``#7a4a00``.
* ``--educates-action-failure-background`` - ``#7f1d1d``.
* ``--educates-admonition-warning-ink``, ``--educates-admonition-warning-background`` and ``--educates-admonition-warning-line`` - ``#e3b341``, ``#2a2111`` and ``#5c4813``.
* ``--educates-admonition-danger-ink``, ``--educates-admonition-danger-background`` and ``--educates-admonition-danger-line`` - ``#ff7b72``, ``#2c1416`` and ``#6b2b2e``.

The terminal tokens take these values in dark mode, in place of the defaults of xterm.js. The font size keeps its default.

```text
| Custom property                          | Dark value              |
|------------------------------------------|-------------------------|
| --educates-terminal-background           | #0d1117                 |
| --educates-terminal-foreground           | #e6edf3                 |
| --educates-terminal-cursor               | #58a6ff                 |
| --educates-terminal-cursor-accent        | #0d1117                 |
| --educates-terminal-selection-background | rgba(56, 139, 253, 0.4) |
| --educates-terminal-black                | #5a626c                 |
| --educates-terminal-red                  | #ff7b72                 |
| --educates-terminal-green                | #3fb950                 |
| --educates-terminal-yellow               | #d29922                 |
| --educates-terminal-blue                 | #58a6ff                 |
| --educates-terminal-magenta              | #bc8cff                 |
| --educates-terminal-cyan                 | #39c5cf                 |
| --educates-terminal-white                | #b1bac4                 |
| --educates-terminal-bright-black         | #7d8590                 |
| --educates-terminal-bright-red           | #ffa198                 |
| --educates-terminal-bright-green         | #56d364                 |
| --educates-terminal-bright-yellow        | #e3b341                 |
| --educates-terminal-bright-blue          | #79c0ff                 |
| --educates-terminal-bright-magenta       | #d2a8ff                 |
| --educates-terminal-bright-cyan          | #56d4dd                 |
| --educates-terminal-bright-white         | #ffffff                 |
```

The workshop dashboard sets the mode on itself, and on the instructions in its frame, as it loads and each time the workshop user changes the mode. The instructions and the terminal page, opened in a window of their own, take the mode from the choice the workshop user made in the dashboard. Each page sets its mode before it is first shown, so a dark page never shows light first.

The terminals take the colours of the theme again each time the mode changes, which replaces any colours a program in a terminal set.

Each page of the training portal sets its mode before it is first shown too, from the same choice, so a mode the workshop user chooses in the training portal holds in the workshop dashboard, and one chosen in the dashboard holds back in the training portal. The catalogue, its notices, the login and registration pages, the page shown once a workshop session has finished and the cover shown while a workshop session starts all follow the mode. The pages of the training portal's admin site stay light.

Note that the training portal shares the choice with the workshop sessions only when its host name is under the ingress domain of the install, as it is unless ``portal.ingress.hostname`` gives it a domain of its own. This is because the choice is kept in a cookie on the ingress domain.

Note that the instructions rendered outside a workshop session, such as by ``educates workshop render``, are always light.

(educates-default-theme)=
Educates' default theme
-----------------------

Educates' default theme offers light, dark and system modes, so a training portal using it shows the workshop user the menu of modes in the bar of its own pages and of the workshop dashboard. Its pages keep Educates' own values for the theme tokens in each mode.

Its terminals are dark text on white in light mode. In dark mode they take the dark navy of Educates' dark pages, the dark values of the terminal tokens which [Light and dark modes](workshop-theme-color-modes) lists, so that a terminal matches the page around it.

Each of the sixteen colours of its terminals has a contrast of at least 4.5 to 1 against the background of the terminal, in both modes, except for black in dark mode. Black stays dark, since programs draw it as text on the other colours, such as ``ls`` does for some directories.

The terminal tokens of Educates' default theme take these values in light mode. The font size keeps its default.

```text
| Custom property                          | Light value             |
|------------------------------------------|-------------------------|
| --educates-terminal-background           | #ffffff                 |
| --educates-terminal-foreground           | #1f2328                 |
| --educates-terminal-cursor               | #0969da                 |
| --educates-terminal-cursor-accent        | #ffffff                 |
| --educates-terminal-selection-background | rgba(9, 105, 218, 0.2)  |
| --educates-terminal-black                | #1f2328                 |
| --educates-terminal-red                  | #cf222e                 |
| --educates-terminal-green                | #116329                 |
| --educates-terminal-yellow               | #4d2d00                 |
| --educates-terminal-blue                 | #0969da                 |
| --educates-terminal-magenta              | #8250df                 |
| --educates-terminal-cyan                 | #1b7c83                 |
| --educates-terminal-white                | #59636e                 |
| --educates-terminal-bright-black         | #393f46                 |
| --educates-terminal-bright-red           | #a40e26                 |
| --educates-terminal-bright-green         | #1a7f37                 |
| --educates-terminal-bright-yellow        | #633c01                 |
| --educates-terminal-bright-blue          | #0550ae                 |
| --educates-terminal-bright-magenta       | #6639ba                 |
| --educates-terminal-bright-cyan          | #1d7f99                 |
| --educates-terminal-bright-white         | #6e7781                 |
```

Note that a theme of your own does not start from Educates' default theme. It is light only, with terminals white text on black, until it declares its modes and sets the terminal tokens.

If you install the runtime chart without the operator, as [Installing the runtime chart without the operator](helm-based-installation-runtime-chart) describes, you can add CSS to Educates' default theme with the ``session-manager.websiteStyling.inline`` values of the chart. The ``style`` values of ``workshopDashboard``, ``workshopInstructions`` and ``trainingPortal`` follow Educates' defaults in the ``workshop-dashboard.css``, ``workshop-instructions.css`` and ``training-portal.css`` files of the theme, so the CSS adds to the defaults rather than replacing them.

```yaml
session-manager:
  websiteStyling:
    inline:
      workshopDashboard:
        style: |
          :root {
            --educates-color-accent: #a0522d;
            --educates-terminal-font-size: 14px;
          }
      workshopInstructions:
        style: |
          :root {
            --educates-color-accent: #a0522d;
          }
```

This will give the workshop dashboard and the workshop instructions a brown accent, and the terminals a font size of 14 pixels, while they keep the modes and the terminal colours of Educates' default theme. To give the training portal's pages the same accent, set it in the ``style`` value of ``trainingPortal`` too.

Be aware that a token which the CSS sets on ``:root`` alone keeps that value in dark mode too, as it does for any theme. To change a colour of the terminals in both modes, set it on ``:root`` and give its dark value under ``[data-bs-theme="dark"]``.

Note that the operator sets no inline styling, so an install which the operator deploys, such as with the ``educates`` CLI, uses Educates' default theme as it is. This is because the ``SessionManager`` custom resource has no field for it. To style such an install, provide a theme of your own and make it the default of the install, as [Providing a theme](overriding-styling-of-the-workshop) describes.

(styling-the-classes-of-the-pages)=
Styling the classes of the pages
--------------------------------

A theme can style the pages by their classes and element IDs as well. Its files are loaded after the pages' own styles, so a rule as specific as the one it overrides wins over the colour the tokens give. For example, a rule on ``.clickable-action__header`` sets the header of every clickable action which has not run.

The icons in the header of a clickable action are buttons with classes of their own, ``clickable-action__copy`` for the copy icon and ``clickable-action__run`` for the icon which runs the action, as [Icons of clickable actions](icons-of-clickable-actions) describes. The icon inside ``clickable-action__run`` keeps its ``clickable-action__icon`` class, so a rule on that class still applies to it.

The bar of the instructions keeps Bootstrap's ``bg-primary`` class, and its colour from the tokens is set with ``!important`` to override that class. A theme's rule on the bar with ``!important``, such as one for ``.header.page-navbar.bg-primary``, still wins over it.

Note that a rule of an existing theme which styles the training portal's pages through Bootstrap's ``bg-dark``, ``bg-light`` or ``text-white`` classes with ``!important``, such as one for ``.navbar.bg-dark`` on the bar at the top of the pages, keeps working. This is because the rules which give those elements their colours from the tokens are no more specific than those classes.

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

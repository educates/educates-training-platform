Workshop Themes
===============

A theme changes the look of the training portal, the workshop dashboard and the workshop instructions, such as to match the site a workshop is embedded in. It is a set of HTML, JavaScript and CSS files, which each of those pages loads in addition to its own.

An install of Educates can hold several themes. It uses one of them as its default, and a training portal can select another.

The training portal, the workshop dashboard and the workshop instructions take their colours, fonts and corner radii from theme tokens, CSS custom properties which a theme sets. A theme can also style the elements of the pages by their classes, and add scripts of its own where the tokens can't do what it needs. If you have a theme written for version 3 of Educates, see [Migrating a theme from version 3](migrating-a-theme-from-v3) as well.

(overriding-styling-of-the-workshop)=
Providing a theme
-----------------

A theme is a secret holding the files of the theme, one key for each file. While you build it, keep the files in a directory of their own, named as the keys of the secret, so that you can create the secret from the directory.

```text
theme/
  training-portal.css
  training-portal.html
  training-portal.js
  workshop-dashboard.css
  workshop-dashboard.html
  workshop-dashboard.js
  workshop-finished.html
  workshop-instructions.css
  workshop-instructions.html
  workshop-instructions.js
  workshop-started.html
```

A file the theme does not need can be left empty. The pages of the training portal load the ``training-portal`` files, the workshop dashboard and its terminals the ``workshop-dashboard`` files, and the workshop instructions the ``workshop-instructions`` files. Each page adds the HTML file of the theme to its head, and loads the CSS file after its own styles and the JavaScript file after its own scripts.

Note that a terminal opened in a browser window of its own loads only the ``workshop-dashboard.css`` file. The HTML and JavaScript files are left out, since they are written for the workshop dashboard.

To create the secret from the directory, in a namespace of your own, run:

```
kubectl create namespace themes
kubectl create secret generic workshops-example-com-theme --namespace themes --from-file=theme/ --dry-run=client -o yaml | kubectl apply --server-side --force-conflicts -f -
```

This will create the secret ``workshops-example-com-theme`` with a key for each file of the directory, the fonts and images included. Run the same command again after you change the files, to update the secret.

Be aware that ``kubectl apply`` without ``--server-side`` can fail on a theme holding fonts or images. This is because it keeps a copy of the whole secret in an annotation of the secret, and the annotations of a resource can hold at most 262144 bytes. Creating the secret with ``kubectl create``, or with server-side apply as above, keeps no such copy.

The ``--force-conflicts`` option lets the command update a secret created first with ``kubectl create``, or by an apply under another field manager. Without it, the update fails with a conflict on each file you changed.

To make the theme available to the install, add an entry naming its secret under ``themes`` in the spec of the ``SessionManager`` custom resource.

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

If you deploy with a configuration of the CLI other than ``EducatesConfig``, list the ``name`` and ``namespace`` of the secret under ``websiteStyling.themeDataRefs`` instead, which the CLI turns into an entry named after the secret.

```yaml
websiteStyling:
  themeDataRefs:
  - name: workshops-example-com-theme
    namespace: themes
```

Selecting a theme
-----------------

To use the theme as the default of the install, for every training portal which selects no theme, set ``defaultTheme`` in the ``SessionManager`` custom resource, or ``websiteStyling.defaultTheme`` in a configuration of the CLI, to the name of its entry.

To use the theme for one training portal only, set ``portal.theme.name`` in its ``TrainingPortal`` definition, as [Selecting the user interface theme](selecting-the-user-interface-theme) describes, or create the training portal with ``educates cluster portal create --theme-name``.

Note that ``portal.theme.name`` names the secret of the theme, while ``defaultTheme`` names its entry under ``themes``. If you write the ``themes`` entries yourself, give each the name of its secret, as the CLI does, so that one name serves for both.

If the training portal selects no theme, and the install names no default theme, the training portal uses Educates' default theme, as [Educates' default theme](educates-default-theme) describes.

A training portal takes its theme when it is created. A training portal created before you make the theme the default, or before you change its ``portal.theme.name``, therefore keeps the theme it had until you delete it and create it again.

(workshop-theme-tuner)=
Using the theme tuner
---------------------

The theme tuner is a tool for making a theme, and for changing one you have, without installing it on a cluster each time you want to look at it. It can read the colours, fonts and corner radii of a company's web site, draft a theme from them, add an openly licensed font to a theme and check a theme for the mistakes a web browser doesn't report.

It can also open a theme on the pages of Educates in your web browser, in light and dark mode side by side. There you can change the theme tokens, see the pages follow and save the changes to the files of the theme.

The theme tuner is not part of the ``educates`` CLI, and runs from a clone of the [Educates repository](https://github.com/educates/educates-training-platform). Its [README](https://github.com/educates/educates-training-platform/blob/develop/hack/theme-tuner/README.md), in the ``hack/theme-tuner`` directory of the repository, says what it needs installed and how to use it.

(workshop-theme-tokens)=
Styling with theme tokens
-------------------------

A theme sets the theme tokens on ``:root`` in its ``training-portal.css`` file for the pages of the training portal, in its ``workshop-dashboard.css`` file for the workshop dashboard and in its ``workshop-instructions.css`` file for the workshop instructions. They are separate pages, so a theme which wants them all to follow a token sets it in each file.

```css
:root {
  --educates-color-accent: #a0522d;
  --educates-color-accent-strong: #8b4513;
  --educates-color-header: #2f4f4f;
  --educates-color-on-header: #ffffff;
  --educates-font-sans: "Noto Sans", system-ui, sans-serif;
}
```

This will give the primary buttons, the selected tab of the dashboard and the number of the current page in the table of contents a brown accent, links a darker brown and the bars of the instructions and the training portal a dark slate. The text of every page takes the Noto Sans font where the web browser has it. The pale shades of the accent, such as the headers of clickable actions and the notes, mix the accent into the background, so they follow it without a token of their own.

The tokens come in two layers. The role tokens name what a value is for, such as the accent or the text, and every element of that role follows them, so a theme setting a dozen role tokens restyles the whole of each page. The component tokens each name one element, such as the header of a clickable action, and a theme sets one to change that element alone.

Educates gives every role token a value of its own, taken from the light colours of Bootstrap, which the training portal, the workshop dashboard and the workshop instructions are built with. A theme which sets no token keeps those values, and a rule of the theme's own can read any role token, whether the theme sets it or not. For example, a rule colouring an element of the theme with ``var(--educates-color-line)`` gets the colour of Educates' borders where the theme leaves that token unset.

Note that the training portal's pages read the role tokens alone. The component tokens style elements of the workshop dashboard and the workshop instructions.

(workshop-theme-role-tokens)=
Role tokens
-----------

The accent, the header and the text on the header are the role tokens a brand most often needs. For the background, the panels, the text and the borders, set ``--educates-color-background``, ``--educates-color-surface``, ``--educates-color-ink``, ``--educates-color-ink-muted`` and ``--educates-color-line`` as well.

Each role token below gives its value in Educates in light mode and says what follows it. The role tokens also set Bootstrap's own variables, which Bootstrap's components follow, such as the dialogs and dropdown menus.

* ``--educates-color-background`` - The background of the pages and of images in the instructions, ``#fff``, which sets ``--bs-body-bg``. Code and code blocks take it mixed with yellow, through their component tokens.
* ``--educates-color-surface`` - The background of panels, ``#f8f9fa``, which sets ``--bs-tertiary-bg``. The cards of the training portal's catalogue and the steps of the table of contents follow it, and the instructions' page through its component token. It is also the background of the row under the pointer in the table of contents and of the item under the pointer in a dropdown menu, which show only while it differs from ``--educates-color-background``.
* ``--educates-color-ink`` - The text, ``#1c1c1c``, which sets ``--bs-body-color``. The title of the current page in the table of contents follows it. It is also the text of the instructions' page and its headings, and of inline code and the headers of clickable actions, through their component tokens.
* ``--educates-color-ink-muted`` - Secondary text, ``rgba(65, 84, 104, 0.81)``, which sets ``--bs-secondary-color``. The table of contents and blockquotes follow it, as do the step count and the table of contents button in the bottom bar of the instructions. It is also the text of code blocks and of the bodies of clickable actions in light mode, through their component tokens.
* ``--educates-color-line`` - Borders, ``#dee2e6``, which sets ``--bs-border-color``. The borders of the instructions' page, images, blockquotes, the terminals, the table of contents button, the fields of forms and the cards of the training portal's catalogue follow it.
* ``--educates-color-accent`` - The brand colour, which sets ``--bs-primary``, and whose value is the colour of ``--bs-primary-rgb``, ``#0d6efd``. The primary buttons, the selected tab of the dashboard, the selected item of a dropdown menu and the focus ring of the fields of the training portal's forms follow it, as do the number and the row of the current page in the table of contents, the step ring and the pulse around the next clickable action in the instructions. The headers of clickable actions and the borders and text of notes take it mixed with the background or the text, through their component tokens.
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

Note that Bootstrap's classes which read a colour as a triplet of numbers, such as ``bg-primary`` and ``text-primary``, which read ``--bs-primary-rgb``, don't follow the role tokens. This is because CSS can't compute a triplet from a colour. A theme whose workshop content uses those classes sets the triplets as well, such as ``--bs-primary-rgb`` to the triplet of its accent.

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
* ``--educates-admonition-note-ink`` - The text of a note. Defaults to ``--educates-color-accent`` mixed with 40 percent of ``--educates-color-ink``, ``#134da3``.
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

The terminals of a workshop session take their colours and font size from the theme. To set them, set the ``--educates-terminal-*`` custom properties on ``:root`` in the ``workshop-dashboard.css`` file of the theme. Set at least the background, the text and the cursor, to match the workshop dashboard.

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

The colours from ``--educates-terminal-black`` to ``--educates-terminal-bright-white`` are the sixteen colours a program in the terminal selects by number, such as for a coloured shell prompt. If you change the background, check each of them against it, and set those which read too faintly.

Educates darkens or lightens text which has less than 4.5 to 1 contrast against the background of its cell, keeping its hue, until it has 4.5 to 1. This keeps text readable where a program draws one of these colours on another, as ``ls`` does for a directory which other users can write to.

Give a colour as a hexadecimal value, such as ``#fdf6e3``, or with ``rgba()`` for one that is partly transparent. A value which xterm.js cannot read as a colour keeps the default. Note that xterm.js draws an opaque selection background at 30 percent opacity, so that the text under it stays readable.

A colour can also be a reference to another token, such as ``var(--educates-color-ink)``, as long as it resolves to a colour written in one of these ways. Be aware that the value of some tokens, such as ``--educates-color-accent-soft``, is a ``color-mix()``. Care should be taken not to refer to one of these, as whether the terminals can read it depends on the web browser.

The ``--educates-terminal-font-size`` property gives the font size in pixels, written with its unit, such as ``14px``. A size in another unit, such as ``1rem``, keeps the default. This is because the value of a custom property is read as it is written, and is not converted to pixels.

The terminal page the workshop user opens with Open Terminal in the menu of the workshop dashboard also loads ``workshop-dashboard.css``, so its terminal takes the same colours and font size. Going in and out of full screen leaves the colours of the terminals as they are, so colours which a program in a terminal sets survive it.

Note that the font of the terminals is that of Educates, and a theme cannot change it.

(workshop-theme-color-modes)=
Light and dark modes
--------------------

A theme can offer the workshop user a dark mode as well as a light one. To do so, declare the modes the theme supports with ``--educates-color-modes`` on ``:root`` in each of its three CSS files, ``training-portal.css``, ``workshop-dashboard.css`` and ``workshop-instructions.css``.

```css
:root {
  --educates-color-modes: light dark;
}
```

A value of ``light dark`` lets the workshop user choose Light, Dark or System from a menu in the bar of the workshop dashboard, as [Choosing light or dark mode](choosing-light-or-dark-mode) describes, and from the same menu in the bar of the training portal's pages when ``training-portal.css`` declares it. A value of ``dark`` makes the pages always dark, with no menu. A theme which declares nothing, or ``light``, is light only, with no menu.

Note that the declaration has to be in each file, with the same modes. This is because a page takes its modes from the one file it loads, and stays light only when that file lacks the declaration. The training portal's pages load ``training-portal.css``, the workshop dashboard and the terminal page load ``workshop-dashboard.css``, and the instructions load ``workshop-instructions.css``.

Inside the workshop dashboard, the instructions and the terminals take the mode of the dashboard instead. What their own file declares counts when the workshop user opens one of them in a window of its own.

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
* ``--educates-color-surface`` - ``#1c1c1c``.
* ``--educates-color-ink`` - ``#f5f5f5``.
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

* ``--educates-code-background`` - ``--educates-color-background`` mixed with 14 percent of amber, ``#d29922``.
* ``--educates-code-block-background`` - ``#363636``, which ``--educates-action-body-background`` follows.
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
| --educates-terminal-background           | #202b3c                 |
| --educates-terminal-foreground           | #e6edf3                 |
| --educates-terminal-cursor               | #58a6ff                 |
| --educates-terminal-cursor-accent        | #0d1117                 |
| --educates-terminal-selection-background | rgba(56, 139, 253, 0.4) |
| --educates-terminal-black                | #6a747f                 |
| --educates-terminal-red                  | #e66b62                 |
| --educates-terminal-green                | #30ab41                 |
| --educates-terminal-yellow               | #bb8818                 |
| --educates-terminal-blue                 | #58a6ff                 |
| --educates-terminal-magenta              | #bc8cff                 |
| --educates-terminal-cyan                 | #39c5cf                 |
| --educates-terminal-white                | #b1bac4                 |
| --educates-terminal-bright-black         | #8a929c                 |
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

Adding fonts and images
-----------------------

Every file of the secret is served beside the files of the theme, so a font or an image can be added to the theme as a file of its own. A CSS file of the theme refers to it by a relative URL, which works on every page, since each page loads the CSS file from the directory holding the other files.

To use a font of your own, add its files to the directory of the theme, and describe them in a CSS file of their own, such as ``fonts.css``:

```css
@font-face {
  font-family: "Example Sans";
  src: url("example-sans.woff2") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
```

Then import that file at the top of each of the three CSS files, and name the font in the font tokens:

```css
@import url("fonts.css");

:root {
  --educates-font-sans: "Example Sans", system-ui, sans-serif;
  --educates-font-heading: "Example Sans", system-ui, sans-serif;
}
```

Note that an ``@import`` rule has to come before the other rules of the file. This is because a web browser ignores an ``@import`` rule which follows another rule.

An image goes in the same way, referenced from CSS by a relative URL, such as ``url("logo.svg")``. From the HTML or JavaScript files of the theme, refer to a file by its full path, ``/static/workshops/theme/<file>`` on the pages of the training portal and ``/static/theme/<file>`` in a workshop session.

Care should be taken with the size of the theme. A secret holds at most about 1 MiB, so prefer ``woff2`` fonts holding only the characters and weights you use, and compressed images.

(workshop-theme-browser-tab-icon)=
Setting the icon of the browser tab
-----------------------------------

The tab of the web browser shows the Educates icon for the pages of the training portal, the workshop dashboard and its terminals, and the workshop instructions. To show an icon of your own, add it to the directory of the theme under one of these names:

* ``favicon.ico`` - An icon in the ICO format.
* ``favicon.png`` - A PNG image, which should be square.
* ``favicon.svg`` - An SVG image, which should be square and stays sharp at every size.

The pages then link the icon of the theme in place of the Educates icon, so the HTML files of the theme need no link to it. An icon file which is empty counts as none.

If the theme holds more than one of them, the pages link each and the web browser chooses, so use the same design for all. Note that Safari shows an SVG icon only from version 26 on. To cover older versions, add ``favicon.ico`` or ``favicon.png`` beside ``favicon.svg``.

Be aware that a web browser can keep showing the previous icon for a while after you change the file. This is because it caches icons apart from the pages.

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

Adding scripts
--------------

Use the JavaScript files of the theme only for what the tokens and the classes of the pages can't do, such as adding a button of your own to a page. A script which only changes colours or spacing is better written as rules of the CSS file, which apply before the page is first shown.

A script should find the elements it changes by their element IDs and classes, rather than by where they sit in the page. For example, a script adding a label above every code block which is not a clickable action can tell the two apart by the ``clickable-action`` class:

```javascript
document.querySelectorAll("pre").forEach(function (pre) {
  if (pre.closest(".clickable-action")) {
    return;
  }

  var label = document.createElement("div");
  label.className = "example-code-label";
  label.textContent = "Example";
  pre.before(label);
});
```

Be aware that a script relies on the classes and element IDs of the pages as much as a rule on them does, and they can change between releases. Check each script against a new release of Educates before you move to it.

(educates-default-theme)=
Educates' default theme
-----------------------

Educates' default theme offers light, dark and system modes, so a training portal using it shows the workshop user the menu of modes in the bar of its own pages and of the workshop dashboard. Its pages keep Educates' own values for the theme tokens in each mode.

Its terminals are dark text on ivory in light mode. In dark mode they take the dark values of the terminal tokens which [Light and dark modes](workshop-theme-color-modes) lists, light text on a slate blue a shade lighter than Educates' dark pages.

Each of the sixteen colours of its terminals has a contrast of at least 4.5 to 1 against the background of the terminal, in both modes, except for black in dark mode. Black stays dark, since programs draw it as text on the other colours, such as ``ls`` does for some directories.

The terminal tokens of Educates' default theme take these values in light mode. The font size keeps its default.

```text
| Custom property                          | Light value             |
|------------------------------------------|-------------------------|
| --educates-terminal-background           | #fffff5                 |
| --educates-terminal-foreground           | #1f2328                 |
| --educates-terminal-cursor               | #0969da                 |
| --educates-terminal-cursor-accent        | #ffffff                 |
| --educates-terminal-selection-background | rgba(9, 105, 218, 0.2)  |
| --educates-terminal-black                | #1f2328                 |
| --educates-terminal-red                  | #cf222e                 |
| --educates-terminal-green                | #116329                 |
| --educates-terminal-yellow               | #7d7900                 |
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

(workshop-theme-local-cluster)=
Checking a theme on a local cluster
-----------------------------------

A local cluster lets you check the theme on every page before you install it elsewhere. With the cluster running, create the secret on it as [Providing a theme](overriding-styling-of-the-workshop) describes. Then add the theme to the configuration of the local cluster, by running:

```
educates local config edit
```

and adding the ``websiteStyling.themeDataRefs`` entry for the secret. The ``educates local config set`` command does not set a list, so the entry is added in the editor. To apply the configuration to the cluster, run:

```
educates admin platform deploy --local-config
```

To check the theme without making it the default of the cluster, create a training portal which selects it, deploy a workshop to the training portal and open it:

```
educates cluster portal create --theme-name workshops-example-com-theme
educates cluster workshop deploy --file <workshop>
educates cluster portal open
```

The ``--file`` option takes the directory of a workshop, or its definition file. Choose a workshop whose instructions have clickable actions.

Start a workshop session and look at each page the theme styles. These are the pages of the training portal, the workshop dashboard and its terminals, and the workshop instructions.

In the instructions, check a clickable action before it runs, while it runs and after it succeeds or fails, the bar at the bottom with its table of contents, and the last page. If the theme offers dark mode, choose each mode from the menu in the bar of the workshop dashboard and check each page in both.

After you change the files of the theme, run the command creating the secret again. The training portal and the workshop dashboard take the new files once the copies of the secret are updated, which can take a minute. A workshop session renders its instructions with the files it finds when it starts, so to check a change to the instructions, start a new workshop session.

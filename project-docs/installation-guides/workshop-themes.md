Workshop Themes
===============

A theme changes the look of the training portal, the workshop dashboard and the workshop instructions, such as to match the site a workshop is embedded in. It is a set of HTML, JavaScript and CSS files, which each of those pages loads in addition to its own.

An install of Educates can hold several themes. It uses one of them as its default, and a training portal can select another.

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

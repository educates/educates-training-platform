(creating-a-workshop-theme)=
Creating a Workshop Theme
=========================

A theme of your own gives the training portal, the workshop dashboard and the workshop instructions the colours, fonts and images of your brand. You build it mostly from theme tokens, which every page of Educates follows, and add rules and scripts of your own only where the tokens can't do what you need.

The sections below take you through building a theme, from its colours to checking it on a local cluster. Each points to the part of [Workshop themes](workshop-themes) that gives the full detail. If you have a theme written for version 3 of Educates, see [Migrating a theme from version 3](migrating-a-theme-from-v3) instead.

Starting the files of the theme
-------------------------------

A theme is a set of files, which an install of Educates reads from a secret, as [Providing a theme](overriding-styling-of-the-workshop) describes. While you build it, keep the files in a directory of their own, one file for each key of the secret, so that you can create the secret from the directory.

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

Setting the role tokens
-----------------------

Start the theme with the role tokens, which name what a colour, a font or a corner radius is for. Every element of a role follows its token, so a theme setting a handful of them restyles the whole of each page. Set them on ``:root`` in each of ``training-portal.css``, ``workshop-dashboard.css`` and ``workshop-instructions.css``, since each page loads only its own file.

```css
:root {
  --educates-color-accent: #a0522d;
  --educates-color-accent-strong: #8b4513;
  --educates-color-header: #2f4f4f;
  --educates-color-on-header: #ffffff;
  --educates-font-sans: "Noto Sans", system-ui, sans-serif;
}
```

This will give the primary buttons, the selected tab of the dashboard and the current page of the instructions a brown accent, links a darker brown and the bars of the instructions and the training portal a dark slate. The text of every page takes the Noto Sans font where the web browser has it. The pale shades of the accent, such as the headers of clickable actions and the notes, mix the accent into the background, so they follow it without a token of their own.

The accent, the header and the text on the header are the tokens a brand most often needs. For the background, the panels, the text and the borders, set ``--educates-color-background``, ``--educates-color-surface``, ``--educates-color-ink``, ``--educates-color-ink-muted`` and ``--educates-color-line`` as well. Each role token, and what follows it, is in [Role tokens](workshop-theme-role-tokens).

If an element needs a colour of its own, set the component token which names it, such as ``--educates-action-header-background`` for the header of a clickable action which has not run. The component tokens are in [Component tokens](workshop-theme-component-tokens).

Note that Bootstrap's classes which read a colour as a triplet of numbers, such as ``bg-primary`` and ``text-primary``, don't follow the role tokens. If your workshop content uses them, set ``--bs-primary-rgb`` to the triplet of your accent as well, as [Role tokens](workshop-theme-role-tokens) describes.

Colouring the terminals
-----------------------

The terminals of a workshop session take their colours and font size from the ``--educates-terminal-*`` tokens in ``workshop-dashboard.css``. A theme which sets none of them gives terminals white text on black, so set at least the background, the text and the cursor to match the dashboard.

```css
:root {
  --educates-terminal-background: #fdf6e3;
  --educates-terminal-foreground: #073642;
  --educates-terminal-cursor: #586e75;
  --educates-terminal-selection-background: #93a1a1;
  --educates-terminal-font-size: 14px;
}
```

If you change the background, check the sixteen colours a program in the terminal selects by number against it, and set those which read too faintly, from ``--educates-terminal-black`` to ``--educates-terminal-bright-white``. Each terminal token and its default is in [Terminal colours and font size](terminal-colours-and-font-size).

Offering light and dark modes
-----------------------------

A theme is light only until it declares the modes it supports. To let the workshop user choose between light, dark and the mode of their operating system, declare ``--educates-color-modes`` in ``workshop-dashboard.css`` and ``workshop-instructions.css``, and in ``training-portal.css`` too to offer the modes on the pages of the training portal.

Then give the dark value of each token the theme sets, under ``[data-bs-theme="dark"]``, beside its light value on ``:root``:

```css
:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
  --educates-color-header: #2f4f4f;
  --educates-terminal-background: #fdf6e3;
  --educates-terminal-foreground: #073642;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
  --educates-color-header: #1c2626;
  --educates-terminal-background: #1c2626;
  --educates-terminal-foreground: #e0eeee;
}
```

Educates gives every role token, and the terminal tokens, dark values of its own, so a token the theme leaves unset still has a dark value. Be aware that a token the theme sets on ``:root`` alone keeps that value in dark mode too. This is because the rule of the theme comes after Educates' dark values and is as specific as they are, so a theme which offers dark mode gives a dark value for every token it sets.

The workshop user chooses the mode from a menu in the bar of the workshop dashboard and of the training portal's pages. How each page takes the mode, and the dark values of Educates, are in [Light and dark modes](workshop-theme-color-modes).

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

Note that the terminals keep the font of Educates, which a theme cannot change.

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

The classes of clickable actions are described in [Styling the classes of the pages](styling-the-classes-of-the-pages) and [Icons of clickable actions](icons-of-clickable-actions).

Be aware that the classes and element IDs of the pages are not part of the theme contract, and can change between releases, where the theme tokens are kept stable. Check each script and each rule on a class against a new release of Educates before you move to it.

(creating-theme-installing)=
Installing the theme
--------------------

To install the theme, create the secret from the directory of the theme in a namespace of your own:

```
kubectl create namespace themes
kubectl create secret generic workshops-example-com-theme --namespace themes --from-file=theme/ --dry-run=client -o yaml | kubectl apply --server-side --force-conflicts -f -
```

This will create the secret ``workshops-example-com-theme`` with a key for each file of the directory, the fonts and images included. Run the same command again after you change the files, to update the secret.

Be aware that ``kubectl apply`` without ``--server-side`` can fail on a theme holding fonts or images. This is because it keeps a copy of the whole secret in an annotation of the secret, and the annotations of a resource can hold at most 262144 bytes. Creating the secret with ``kubectl create``, or with server-side apply as above, keeps no such copy.

The ``--force-conflicts`` option lets the command update a secret created first with ``kubectl create``, or by an apply under another field manager. Without it, the update fails with a conflict on each file you changed.

Then make the theme available to the install. In the ``SessionManager`` custom resource, add an entry naming the secret under ``themes``, as [Providing a theme](overriding-styling-of-the-workshop) shows. In a configuration of the CLI other than ``EducatesConfig``, list the secret under ``websiteStyling.themeDataRefs`` instead, which the CLI turns into an entry named after the secret.

```yaml
websiteStyling:
  themeDataRefs:
  - name: workshops-example-com-theme
    namespace: themes
```

Selecting the theme
-------------------

To make the theme the default of the install, used by every training portal which selects no theme, set ``defaultTheme`` in the ``SessionManager`` custom resource, or ``websiteStyling.defaultTheme`` in a configuration of the CLI, to the name of its entry.

To use the theme for one training portal only, set ``portal.theme.name`` in its ``TrainingPortal`` definition, as [Selecting the user interface theme](selecting-the-user-interface-theme) describes, or create the training portal with ``educates cluster portal create --theme-name``.

Note that ``portal.theme.name`` names the secret of the theme, while ``defaultTheme`` names its entry under ``themes``. If you write the ``themes`` entries yourself, give each the name of its secret, as the CLI does, so that one name serves for both.

A training portal takes its theme when it is created. A training portal created before you make the theme the default, or before you change its ``portal.theme.name``, therefore keeps the theme it had until you delete it and create it again.

(creating-theme-local-cluster)=
Checking the theme on a local cluster
-------------------------------------

A local cluster lets you check the theme on every page before you install it elsewhere. With the cluster running, create the secret on it as [Installing the theme](creating-theme-installing) describes. Then add the theme to the configuration of the local cluster, by running:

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

(migrating-a-theme-from-v3)=
Migrating a Theme from Version 3
================================

A theme written for version 3 of Educates still installs and loads with version 4, since the secret holding its files has not changed. Most of its rules and scripts keep working, but those written for the markup of the workshop instructions can stop matching with no error, so the theme needs checking in a workshop session before you rely on it.

In version 3 the ``educates`` Hugo theme built the clickable actions in the web browser with the scripts of the classic renderer, so a workshop rendered with Hugo and a classic workshop gave the actions the same markup. A theme therefore migrates the same way for both. If a workshop is still in the classic format, it needs converting as well, as [Converting a classic workshop to Hugo](converting-a-classic-workshop) describes.

The sections below say what carries over, what moved and what breaks, and end with an order of work. For the theme tokens and the light and dark modes a migrated theme can then use, see [Workshop themes](../installation-guides/workshop-themes).

The theme secret
----------------

A theme is still a secret holding the files of the theme under the same keys, ``workshop-dashboard.css``, ``workshop-instructions.css``, ``training-portal.css`` and the others, and each page loads the same files as before.

Every file of the secret is still served, by the training portal under ``/static/workshops/theme/<file>`` and by the workshop session under ``/static/theme/<file>``. Fonts and images which a CSS file of the theme references by a relative URL therefore keep working on every page.

Note that the workshop session no longer serves the files under ``/workshop/static/theme/``, which version 3 served as well. If the theme refers to a file by a full path under ``/workshop/static/theme/``, the file no longer loads, so refer to it by a relative URL from CSS or by its path under ``/static/theme/``.

Version 3 named the theme in ``websiteStyling.themeDataRefs`` and ``websiteStyling.defaultTheme`` of the configuration of the install. Version 4 names it in ``themes`` and ``defaultTheme`` of the ``SessionManager`` custom resource, or in ``websiteStyling.themeDataRefs`` and ``websiteStyling.defaultTheme`` of a configuration of the CLI, as [Migrating a theme](migrating-from-v3-themes) describes for the install. A training portal still selects a theme with ``portal.theme.name``.

Be aware that ``kubectl apply`` can fail on the secret of a theme holding fonts, images or large CSS files. This is because it keeps a copy of the whole secret in an annotation of the secret, and the annotations of a resource can hold at most 262144 bytes. Create the secret with server-side apply instead, as [Providing a theme](overriding-styling-of-the-workshop) describes.

The command given there also updates the secret of the theme if you created it for version 3 with ``kubectl create``. This is because its ``--force-conflicts`` option takes over the files of the secret from that command.

Rules and scripts which keep working
------------------------------------

A theme's rules on the classes of the pages keep working where the markup they select has not changed. These include:

* Rules on the bar at the top of the workshop instructions, ``.header``, which keeps its classes. A rule giving it a colour with ``!important``, as version 3 needed to override Bootstrap's ``bg-primary`` class on the bar, still wins over the colour the tokens give it.
* Rules on ``.btn-primary``, a class which the Continue button keeps in the bar at the bottom of the instructions.
* A script adding a button of its own to the controls of the workshop dashboard, ``#workarea-controls``.
* Rules on the pages of the training portal. Version 3 built them with Bootstrap 5.0.2, and the workshop dashboard and the workshop instructions with Bootstrap 5.3.2. All three now use Bootstrap 5.3.8.

Note that the bar at the top of the pages of the training portal now stays in place as a page scrolls. A theme which gives the bar a transparent background shows the page scrolling under it, unless it also sets the ``position`` of the bar to ``static``.

A theme which declares no colour modes stays light, even when the operating system of the workshop user is set to dark, and the workshop dashboard and the training portal show no menu of modes for it.

Page and code blocks of the instructions
----------------------------------------

Rules on the ``page-content`` class still match the page of the workshop instructions, its inline code and its code blocks. In version 4 each of these also has component tokens of its own, such as ``--educates-page-background``, ``--educates-code-background`` and ``--educates-code-block-background``, which [Component tokens](workshop-theme-component-tokens) lists.

Be aware that a rule on ``.page-content code`` no longer gives the text of code blocks its background. This is because Educates now sets that background in a rule on ``.page-content pre code``, which is more specific. A theme which makes its code blocks dark with such a rule shows pale bands behind their text, until it sets ``--educates-code-block-background`` and ``--educates-code-block-ink`` instead.

In version 3 the page of the instructions and its admonitions had square corners. In version 4 the corners are rounded, and follow ``--educates-radius-card``. If you want to keep them square, set the token to ``0px`` in ``workshop-instructions.css``.

(migrating-theme-clickable-actions)=
Markup of clickable actions
---------------------------

In version 3, each clickable action was built in the web browser from the code block of its fence. Its code had the ``magic-code-block`` class and a class naming the action, such as ``language-terminal:execute``. The ``pre`` holding the code had the ``magic-code-block-parent`` class.

A ``div.magic-code-block-title`` header was added above the ``pre``, holding a ``span.magic-code-block-glyph`` icon. The header and the ``pre`` both had a ``data-action-name`` attribute naming the action, and the header gave the state of a run in its ``data-action-result`` attribute.

In version 4, the ``educates`` Hugo theme renders each clickable action as a ``div.clickable-action`` element, whose ``data-handler`` attribute names the action. It holds a ``.clickable-action__header`` with the ``.clickable-action__title`` and ``.clickable-action__icon``, and a ``pre.clickable-action__body`` holding the code, with no class naming the action. The state of a run is now in the ``data-action-result`` attribute of the ``div.clickable-action``, with the same values, ``pending``, ``success`` and ``failure``.

Note that the body of an ``editor:replace-matching-text`` action which sets no ``description`` is a ``div.clickable-action__body``, holding a label and a ``pre.clickable-action__text`` for each of its sections. With a ``description``, its body is a ``pre.clickable-action__body`` like that of the other actions.

A rule on ``pre.clickable-action__body`` therefore needs ``div.clickable-action__body`` in its selector too. A rule on every ``pre`` of the page, such as one for a border, now reaches the text of each section.

The selectors of version 3 map to these of version 4:

```text
| Version 3                             | Version 4                                          |
|---------------------------------------|----------------------------------------------------|
| div.magic-code-block-title            | .clickable-action__header                          |
| span.magic-code-block-glyph           | .clickable-action__icon                            |
| pre.magic-code-block-parent           | pre.clickable-action__body                         |
| code.magic-code-block                 | .clickable-action__body code                       |
| div.magic-code-block-form             | .clickable-action__form                            |
| div.magic-code-block-upload           | .clickable-action__form                            |
| [data-action-name="terminal:execute"] | .clickable-action[data-handler="terminal:execute"] |
| code.language-terminal\:execute       | .clickable-action[data-handler="terminal:execute"] |
```

A rule of the theme on a selector of version 3 matches nothing in version 4, and the web browser reports no error, so the clickable actions take Educates' look from the theme tokens. For example, a theme which gave the headers of its clickable actions a colour of its own shows them in Educates' light blue.

The simplest fix for a rule which colours the clickable actions is to set the component tokens of clickable actions instead, which have a token for each state of a run. A theme with these rules in version 3:

```css
div.magic-code-block-title {
  background-color: #2f4f4f;
  color: #ffffff;
}

div.magic-code-block-title[data-action-result="success"] {
  background-color: #556b2f;
}
```

sets these tokens in version 4:

```css
:root {
  --educates-action-header-background: #2f4f4f;
  --educates-action-header-ink: #ffffff;
  --educates-action-success-background: #556b2f;
}
```

The tokens of clickable actions, and the colours they default to, are in [Component tokens](workshop-theme-component-tokens). A rule which does more than colour an element, such as change its font or its spacing, moves to the selector of version 4 in the table above. A rule on ``div.magic-code-block-title`` becomes one on ``.clickable-action__header``, and one on ``div.magic-code-block-title[data-action-result="success"]`` becomes one on ``.clickable-action[data-action-result="success"] .clickable-action__header``.

Be aware that the form of a clickable action, such as that of ``files:upload-file``, takes its background from ``--educates-action-body-background``, as the bodies do, but its text from ``--educates-color-ink``. If the theme gives the bodies light text on a dark background, and the page is light, the form then has dark text on a dark background. To avoid this, give ``.clickable-action__form`` a background of its own with a rule.

Scripts finding clickable actions
---------------------------------

A script of the theme which finds clickable actions by the selectors of version 3 finds none in version 4, or misfires. For example, a script which adds a bar above every code block that is not a clickable action, telling the two apart by ``[data-action-name]`` or a ``language-<name>`` class, adds the bar to every clickable action. This is because the body of a clickable action is a ``pre`` with neither.

To tell a clickable action from a code block, test for the ``clickable-action`` class instead. A script of version 3 with this test:

```javascript
if (pre.closest("[data-action-name]")) {
  return;
}
```

uses in version 4:

```javascript
if (pre.closest(".clickable-action")) {
  return;
}
```

A script which reads the name of an action reads the ``data-handler`` attribute of the ``div.clickable-action``, and a script which runs an action clicks the ``div.clickable-action``, where version 3 clicked the ``div.magic-code-block-title``.

(migrating-theme-navigation)=
Navigation in the bottom bar
----------------------------

In version 3, the bar at the top of the workshop instructions held the home button and the buttons for the previous page, the table of contents, printing and the next page, and each page ended in a Continue button, or Finish Workshop on the last page.

In version 4, the buttons for moving between the pages are in a bar at the bottom of each page, ``.workshop-bottom-bar`` with the element ID ``bottom-bar``. It holds the table of contents button, ``.bottom-bar-toc``, the count of the steps, the Back button, ``.bottom-bar-back``, and the Continue or Finish Workshop button, ``.bottom-bar-continue``. The bar at the top keeps the home button, the titles of the workshop and the page, and the print button on the last page.

The table of contents is a panel which slides up from the bottom bar, in place of a dialog. It keeps the ``table-of-contents`` element ID and the ``modules`` and ``page`` classes, so a rule on Bootstrap's modal classes for it needs updating.

Be aware that some buttons of version 3 are still in the page, but hidden. These are ``#header-prev-page``, ``#header-goto-toc`` and ``#header-next-page`` in the bar at the top, and ``#next-page`` at the end of the page.

A rule or a script which finds one of these buttons still matches, with no error, but what it changes or adds there doesn't show. To fix this, have it find the button of the bottom bar in its place.

A theme written for version 3 does not style the bottom bar, which takes its background from ``--educates-color-background`` and its border from ``--educates-color-line``. A theme which colours its pages with rules of its own, such as on ``body``, rather than through the tokens, therefore shows a white bar at the bottom of a dark page.

To fix this, set the role tokens of the page to the colours the theme's rules give it. Set them in ``workshop-instructions.css`` for the instructions, and in the other two CSS files for their pages:

```css
:root {
  --educates-color-background: #1e1e1e;
  --educates-color-surface: #262626;
  --educates-color-ink: #f2f2f2;
  --educates-color-ink-muted: #b3b3b3;
  --educates-color-line: #3d3d3d;
}
```

The bottom bar, the table of contents and the rest of the page then follow them. A theme whose pages are always dark can declare ``--educates-color-modes: dark`` as well, which gives Bootstrap's own components, such as the dropdown menus, their dark colours too, as [Light and dark modes](workshop-theme-color-modes) describes.

(migrating-theme-order-of-work)=
Order of work
-------------

To migrate a theme, work through these steps:

* Move the colours the theme sets with rules of its own, such as for the background, the text, the brand colour and the bars, to the role tokens, in each of ``training-portal.css``, ``workshop-dashboard.css`` and ``workshop-instructions.css``.
* If the content of your workshops uses Bootstrap's classes, such as ``bg-primary``, set ``--bs-primary-rgb`` to the triplet of the accent as well. This is because these classes don't follow the accent token, as [Role tokens](workshop-theme-role-tokens) describes.
* Move the colours the theme gives the page of the instructions, inline code, code blocks and admonitions to their component tokens, which [Component tokens](workshop-theme-component-tokens) lists, in ``workshop-instructions.css``.
* Replace the rules on the ``magic-code-block`` classes with the tokens of clickable actions, or move them to the ``clickable-action`` classes, as [Markup of clickable actions](migrating-theme-clickable-actions) shows.
* Update each script which finds clickable actions, testing for the ``clickable-action`` class.
* Update each rule and script which finds a button of the navigation, as [Navigation in the bottom bar](migrating-theme-navigation) describes.
* Replace each full path under ``/workshop/static/theme/`` with a relative URL or a path under ``/static/theme/``.
* Check the files of the theme for mistakes with the theme tuner, and look at each page in it, as [Using the theme tuner](workshop-theme-tuner) describes.
* Create the secret of the theme on a local cluster and select the theme for a training portal, as [Checking a theme on a local cluster](workshop-theme-local-cluster) describes.
* Open the same workshop on the local cluster and on the live version 3 site side by side to compare each page. Check the pages of the training portal, the workshop dashboard, a clickable action before and after it runs, the bottom bar with its table of contents and the last page of the instructions.

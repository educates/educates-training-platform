(workshop-instructions)=
Workshop Instructions
=====================

Workshop instructions are rendered with [Hugo](https://gohugo.io/), and the pages making up the instructions are written in [Markdown](https://github.github.com/gfm/). As with when Hugo is used separately, pages can be represented by a single file with ``.md`` extension, or a page bundle, which is a directory with name corresponding to the page, with an ``index.md`` file contained within the directory.

If using images in pages, and using single files with ``.md`` extension, the image files need to be placed in the ``workshop/static`` directory. If using a page bundle, image files can also be placed in the page bundle directory if the image is only required for that page.

If the instructions of a workshop were written for the classic renderer, which Educates no longer supports, they need to be converted as described in [converting a classic workshop to Hugo](converting-a-classic-workshop).

(titles-in-the-bar-of-the-instructions)=
Titles in the bar of the instructions
-------------------------------------

The bar at the top of the workshop instructions shows the title of the workshop right of the home button. This is the ``title`` of the workshop definition, or the ``title`` of the selected pathway when it gives one, the same title the table of contents shows.

When the workshop user scrolls down a page until its heading is out of sight under the bar, the title of the page fades in after the title of the workshop. As soon as any of the heading shows again, the title of the page leaves the bar.

The title of the page is the name the table of contents gives it. This is the ``title`` of the entry for the page under ``pathways.modules`` in ``workshop/config.yaml``, or else the ``title`` in the front matter of the page. A page with neither has no heading, so the bar shows its path, as the table of contents does, from the start.

When the instructions are narrow, the title of the page is cut short first, and is not shown when the bar is narrower than 420 pixels. The title of the workshop is then cut short.

A theme can hide either title, as [Styling the classes of the pages](styling-the-classes-of-the-pages) describes.

Annotation of executable commands
---------------------------------

In conjunction with standard Markdown, additional annotations can be applied to code blocks. The annotations are used to indicate that a user can click on the code block and have it copied to the terminal and executed.

To annotate a code block so that it will be copied to the terminal and executed, use:

~~~text
```execute
echo "Execute command."
```
~~~

When you click on the code block the command will be executed in the first terminal of the workshop dashboard.

The terminal session the command is directed to will remain selected such that any subsequent text manually entered will be directed to that terminal without needing to select the terminal first.

When the workshop dashboard is configured to display multiple terminals, you can qualify which terminal the command should be executed in by adding a suffix to the ``execute`` annotation. For the first terminal use ``execute-1``, for the second terminal ``execute-2``, and for the third terminal ``execute-3``.

~~~text
```execute-1
echo "Execute command."
```

```execute-2
echo "Execute command."
```
~~~

If you want to be able to execute a command in all terminal sessions on the terminals tab of the dashboard, you can use ``execute-all``.

~~~text
```execute-all
clear
```
~~~

In this instance the first terminal session will be left selected after the command is executed.

In most cases, a command you execute would complete straight away. If you need to run a command that never returns, with the user needing to interrupt it to stop it, you can use the special string ``<ctrl+c>`` in a subsequent code block.

~~~text
```execute
<ctrl+c>
```
~~~

When the user clicks on this code block, the running command in the corresponding terminal will be interrupted.

Note that using the special string ``<ctrl+c>`` is deprecated and you should instead use the ``terminal:interrupt`` clickable action instead.

Annotation of text to be copied
-------------------------------

Instead of executing a command, you wanted the content of the code block to be copied into the paste buffer, you can use:

~~~text
```copy
echo "Text to copy."
```
~~~

After clicking on this code block, you could then paste the content into another window.

If you have a situation where the text being copied should be modified before use, you can denote this special case by using ``copy-and-edit`` instead of ``copy``. The text will still be copied to the paste buffer, but will be displayed in the browser in a way to highlight that it needs to be changed before use.

~~~text
```copy-and-edit
echo "Text to copy and edit."
```
~~~

For ``copy`` only, if you prefer to mark an inline code section within a paragraph of text as copyable when clicked, you can append the ``copy`` shortcode, ``{{<copy>}}``, immediately after the inline code block.

```
Text to ``copy``{{<copy>}}.
```

Extensible clickable actions
----------------------------

The means to annotate code blocks described above were the original methods used to indicate code blocks to be executed or copied when clicked. To support a growing number of clickable actions with different customizable purposes, annotation names were changed to being namespaced. The above annotations will still be supported, but the following are now recommended, with additional options available to customize the way the actions are presented.

For code execution, instead of:

~~~text
```execute
echo "Execute command."
```
~~~

you can use:

~~~text
```terminal:execute
command: echo "Execute command."
```
~~~

The contents of the code block is YAML. The executable command needs to be set as the ``command`` property. By default when clicked the command will be executed in terminal session 1. If you want to specify a different terminal session, you can set the ``session`` property.

~~~text
```terminal:execute
command: echo "Execute command."
session: 1
```
~~~

To define a command when clicked that will execute in all terminal sessions on the terminals tab of the dashboard, you can also use:

~~~text
```terminal:execute-all
command: echo "Execute command."
```
~~~

For ``terminal:execute`` or ``terminal:execute-all`` if you want to have the terminal cleared before the command is executed you can set the ``clear`` property to ``true``.

~~~text
```terminal:execute
command: echo "Execute command."
clear: true
```
~~~

This will clear the full terminal buffer and not just the displayed portion of the buffer.

Using this new form of clickable actions, the preferred method for indicating that a running command in a terminal session should be interrupted is by using:

~~~text
```terminal:interrupt
session: 1
```
~~~

You can optionally specify the ``session`` property within the code block to indicate an alternate terminal session to session 1.

To have an interrupt sent to all terminals sessions on the terminals tab of the dashboard, you can use:

~~~text
```terminal:interrupt-all
```
~~~

Where you want to enter input into a terminal but it isn't a command, such as when a running command is prompting for input such as a password, to denote it as being input rather than a command, you can use:

~~~text
```terminal:input
text: password
```
~~~

As for executing commands or interrupting a command, you can specify the ``session`` property to indicate a specific terminal to send it to if you don't want to send it to terminal session 1.

~~~text
```terminal:input
text: password
session: 1
```
~~~

When providing terminal input in this way, the text will by default still have a newline appended to the end, making it behave the same as using ``terminal:execute``. If you do not want a newline appended automatically, set the ``endl`` property to ``false``.

~~~text
```terminal:input
text: input
endl: false
```
~~~

To clear a terminal session on the terminals tab of the dashboard, you can use:

~~~text
```terminal:clear
session: 1
```
~~~

To clear all terminal sessions on the terminals tab of the dashboard, you can use:

~~~text
```terminal:clear-all
```
~~~

These work by clearing the full terminal buffer and not just the displayed portion of the terminal buffer. It should not have any effect when an application is running in the terminal and it is using visual mode. If you want to only clear the displayed portion of the terminal buffer when a command prompt is displayed, you can instead use ``terminal:execute`` and run the ``clear`` command.

For all clickable actions above where input is directed at a specific terminal session, that terminal will remain selected so any text then manually entered will also be directed to that terminal.

For copying content to the paste buffer you can use:

~~~text
```workshop:copy
text: echo "Text to copy."
```
~~~

or:

~~~text
```workshop:copy-and-edit
text: echo "Text to copy and edit."
```
~~~

A benefit of using these over the original mechanism is that by using the appropriate YAML syntax, you can control whether a multi line string value is concatenated into one line, or whether line breaks are preserved, along with whether initial or terminating new lines are included. In the original mechanism the string was always trimmed before use.

By using the different forms above when appropriate, the code block when displayed can be annotated with a different message indicating what will happen.

(icons-of-clickable-actions)=
Icons of clickable actions
--------------------------

Each clickable action shows an icon at the right of its banner, which is a button doing what a click on the action does. Its tooltip says what that is and follows the state of the action, including a result restored when the page is loaded again.

For an action which runs something, the tooltip says "Run the action", then "Running the action" while it runs, and "Action executed" or "Action failed" once it completes, as the icon turns to a check or a cross. For ``workshop:copy``, ``workshop:copy-and-edit`` and ``files:copy-file``, which copy to the paste buffer, it says "Copy to the clipboard". For ``section:begin``, it says "Show the section" while the section is collapsed and "Hide the section" while it is expanded.

An action executing a command in a terminal also has a copy icon, left of its own icon. This holds for ``terminal:execute`` and ``terminal:execute-all``, and for the original ``execute``, ``execute-1``, ``execute-2``, ``execute-3`` and ``execute-all`` annotations. Clicking on the copy icon copies the command to the paste buffer without executing it, and for a moment its tooltip says "Copied" and the icon shows a check.

An action which sets ``description`` has no copy icon, since the description hides the command. No other action has one, including ``terminal:input``, ``editor:execute-command`` and the editor actions which insert text into a file.

The icons can be reached with the ``Tab`` key and used with the ``Enter`` or ``Space`` key, and screen readers announce each by the text of its tooltip. An icon shows its tooltip when the ``Tab`` key reaches it, as well as when the pointer rests on it, and hides it when the ``Tab`` key moves on or ``Escape`` is pressed.

The end of a section, and an action which takes its input from a form, such as ``examiner:execute-test`` with ``inputs`` or ``files:upload-file``, keep a plain icon, since a click on them does nothing.

A click anywhere else on the action still triggers it, and holding down shift while clicking on the action copies the text the action shows to the paste buffer.

A ``workshop-instructions.css`` file of a theme can style the buttons through the ``clickable-action__copy`` and ``clickable-action__run`` classes, while the icon of the action keeps its ``clickable-action__icon`` class inside the button.

(clickable-actions-for-the-dashboard)=
Clickable actions for the dashboard
-----------------------------------

In addition to the clickable actions related to the terminal and copying of text to the paste buffer, additional actions are available for controlling the dashboard and opening URL links.

To have the action when clicked open a URL in a new browser, you can use:

~~~text
```dashboard:open-url
url: https://www.example.com/
```
~~~

In order to allow a user to click in the workshop content to display a specific dashboard tab if hidden, you can use:

~~~text
```dashboard:open-dashboard
name: Terminal
```
~~~

Note that in the case of a dashboard tab embedding a terminal session, the terminal is not given focus. If you want to select a terminal session and ensure it has focus ready for entering text, you can use the ``terminal:select`` clickable action instead.

~~~text
```terminal:select
session: 1
```
~~~

To create a new dashboard tab with a specific URL, you can use:

~~~text
```dashboard:create-dashboard
name: Example
url: https://www.example.com/
```
~~~

To create a new dashboard tab with a new terminal session, you can use:

~~~text
```dashboard:create-dashboard
name: Example
url: terminal:example
```
~~~

The value should be of the form ``terminal:<session>``, where ``<session>`` is replaced with the name you want to give the terminal session. The terminal session name should be restricted to lower case letters, numbers and ‘-‘. You should avoid using numeric terminal session names such as "1", "2" and "3" as these are use for the default terminal sessions.

To reload an existing dashboard, using whatever URL it is currently targetting, you can use:

~~~text
```dashboard:reload-dashboard
name: Example
```
~~~

If the dashboard is for a terminal session there will be no effect unless the terminal session had been disconnected, in which case it will be reconnected.

To change the URL target of an existing dashboard, you can specify the new URL when reloading a dashboard:

~~~text
```dashboard:reload-dashboard
name: Example
url: https://www.example.com/
```
~~~

If the specified dashboard does not exist, it will be created. This therefore can be used as an alternative to the clickable action for creating a dashboard which will not indicate an error if the dashboard already exists.

You cannot change the target of a dashboard which includes a terminal session.

If using the clickable actions to create or reload a dashboard, if necessary you can perform the action but avoid the dashboard tab being made the focus using:

~~~text
```dashboard:reload-dashboard
name: Example
url: https://www.example.com/
focus: false
```
~~~

To delete a dashboard, you can use:

~~~text
```dashboard:delete-dashboard
name: Example
```
~~~

You cannot delete dashboards corresponding to builtin applications provided by the workshop environment, such as the default terminals, console, editor or slides.

Deleting a custom dashboard including a terminal session will not destroy the underlying terminal session and it can be connected to again by creating a new custom dashboard for the same terminal session name.

(clickable-actions-for-the-editor)=
Clickable actions for the editor
--------------------------------

If the embedded editor is enabled, special actions are available which control the editor.

To open an existing file you can use:

~~~text
```editor:open-file
file: ~/exercises/sample.txt
```
~~~

You can use ``~/`` or ``$HOME/`` prefix to indicate the path relative to the home directory of the session. On opening the file, if you want the insertion point left on a specific line, provide the ``line`` property. Lines numbers start at ``1``.

~~~text
```editor:open-file
file: ~/exercises/sample.txt
line: 1
```
~~~

To highlight certain lines of a file based on an exact string match, use:

~~~text
```editor:select-matching-text
file: ~/exercises/sample.txt
text: "int main()"
```
~~~

The region of the match will be highlighted by default. If you want to highlight any number of lines before or after the line with the match, you can specify the ``before`` and ``after`` properties.

~~~text
```editor:select-matching-text
file: ~/exercises/sample.txt
text: "int main()"
before: 1
after: 1
```
~~~

Setting both ``before`` and ``after`` to ``0`` will result in the complete line which matched being highlighted instead of any region within the line. When set to ``-1``, all lines before or after will be selected.

To match based on a regular expression, rather than an exact match, set ``isRegex`` to ``true``.

~~~text
```editor:select-matching-text
file: ~/exercises/sample.txt
text: "image: (.*)"
isRegex: true
```
~~~

When a regular expression is used, and subgroups are specified within the pattern, you can indicate which subgroup will be selected.

~~~text
```editor:select-matching-text
file: ~/exercises/sample.txt
text: "image: (.*)"
isRegex: true
group: 1
```
~~~

Where there are multiple possible matches in a file and the one you want to match is not the first, you can set a range of lines to search.

~~~text
```editor:select-matching-text
file: ~/exercises/sample.txt
text: "image: (.*)"
isRegex: true
start: 8
stop: 12
```
~~~

Absence of ``start`` means start at the beginning of the file. Absence of ``stop`` means stop at the end of the file. The line number given by ``stop`` is not included in the search.

When ``start`` or ``stop`` is a negative value, it is interpreted as offset from the end of the file. Note that when the file ends with a newline, a value of ``-1`` selects the empty value after the newline and not the last line terminated by the newline.

For both an exact match and regular expression, the text to be matched can span multiple lines using the YAML block scalar syntax. For example, to select a multi-line block of code:

~~~text
```editor:select-matching-text
file: ~/exercises/factory.py
text: |-
  def make_multiplier(n):
      def multiplier(x):
          return x * n
      return multiplier
```
~~~

When ``before`` and ``after`` are used with a multi-line match, they are relative to the first and last lines of the matched text respectively.

To select a range of lines by line number, use:

~~~text
```editor:select-lines-in-range
file: ~/exercises/sample.txt
start: 5
stop: 10
```
~~~

The ``start`` property specifies the first line to select and ``stop`` specifies the last line to select. Both are inclusive. If ``stop`` is omitted, only the single line specified by ``start`` will be selected. Line numbers start at ``1``. The selected text can then be replaced using ``editor:replace-text-selection``.

To replace text within the file, first match it exactly or using a regular expression so it is marked as selected, then use:

~~~text
```editor:replace-text-selection
file: ~/exercises/sample.txt
text: nginx:latest
```
~~~

To delete text that has been previously selected using ``editor:select-matching-text`` or ``editor:select-lines-in-range``, use:

~~~text
```editor:delete-text-selection
file: ~/exercises/sample.txt
```
~~~

This is a two-step process, where you first select the text and then delete it. If there is no current selection, the action is a no-op.

To insert lines immediately before the current text selection, use:

~~~text
```editor:insert-lines-before-selection
file: ~/exercises/sample.txt
text: |
    # Section start
```
~~~

To append lines immediately after the current text selection, use:

~~~text
```editor:append-lines-after-selection
file: ~/exercises/sample.txt
text: |
    # Section end
```
~~~

Both ``editor:insert-lines-before-selection`` and ``editor:append-lines-after-selection`` are two-step operations requiring text to be selected first using ``editor:select-matching-text`` or ``editor:select-lines-in-range``.

To find and replace text in a single step, without needing to first select the text and then replace it separately, use:

~~~text
```editor:replace-matching-text
file: ~/exercises/sample.txt
match: "nginx:1.19"
replacement: "nginx:1.21"
```
~~~

The ``match`` property specifies the text to find and the ``replacement`` property specifies what to replace it with. Both ``match`` and ``replacement`` can span multiple lines using the YAML block scalar syntax. For example, to replace an entire function definition:

~~~text
```editor:replace-matching-text
file: ~/exercises/factory.py
match: |-
  def make_multiplier(n):
      def multiplier(x):
          return x * n
      return multiplier
replacement: |-
  def make_multiplier(n, offset=0):
      def multiplier(x):
          return x * n + offset
      return multiplier
```
~~~

The body of the clickable action shows the ``match`` and ``replacement`` values as two separate blocks of preformatted text, each under a label, so that multi-line values keep their line breaks and indentation. An empty ``replacement``, which deletes the matching text, is shown as ``(empty)``.

Holding down shift while clicking on the action copies only the ``replacement`` value, instead of performing the action.

As with ``editor:select-matching-text``, you can use regular expressions by setting ``isRegex`` to ``true``, select a specific match group using the ``group`` property and limit the search range using ``start`` and ``stop`` properties. When ``isRegex`` is ``true``, the label above the ``match`` value says it is a pattern. If ``group`` also selects a match group other than ``0``, the label above the ``replacement`` value names the group it replaces.

~~~text
```editor:replace-matching-text
file: ~/exercises/sample.txt
match: "image: (.*)"
replacement: "image: nginx:latest"
isRegex: true
group: 0
start: 8
stop: 20
```
~~~

By default only the first match in the file is replaced. The ``count`` property controls how many matches to replace. Setting ``count`` to ``-1`` replaces all matches in the file (or within the search range if ``start`` and ``stop`` are specified). Setting ``count`` to a specific positive number replaces up to that many matches.

~~~text
```editor:replace-matching-text
file: ~/exercises/sample.txt
match: "image: (.*)"
replacement: "image: nginx:latest"
isRegex: true
group: 0
count: -1
```
~~~

To append lines to the end of a file, use:

~~~text
```editor:append-lines-to-file
file: ~/exercises/sample.txt
text: |
    Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed
    do eiusmod tempor incididunt ut labore et dolore magna aliqua.
```
~~~

If you use ``editor:append-lines-to-file`` and the file doesn't exist it will be created for you. You can therefore use this to create new files.

To prepend lines to the beginning of a file, use:

~~~text
```editor:prepend-lines-to-file
file: ~/exercises/sample.txt
text: |
    # File header
    # Generated by workshop
```
~~~

As with ``editor:append-lines-to-file``, if the file doesn't exist it will be created.

To create a new file with specific content, or to overwrite the contents of an existing file, use:

~~~text
```editor:create-file
file: ~/exercises/sample.txt
text: |
    apiVersion: v1
    kind: ConfigMap
    metadata:
      name: example
```
~~~

If the file already exists, all of its content will be replaced with the new text. If the file does not exist, it will be created. This is useful when workshop instructions need to provide the complete contents of a file.

In any situation where a file needs to be created, if the containing directory does not exist the operation will fail. To create a directory first use:

~~~text
```editor:create-directory
directory: ~/exercises
```
~~~

To insert lines before a specified line in the file, use:

~~~text
```editor:insert-lines-before-line
file: ~/exercises/sample.txt
line: 8
text: |
    Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed
    do eiusmod tempor incididunt ut labore et dolore magna aliqua.
```
~~~

To insert lines after a specified line in the file, use:

~~~text
```editor:append-lines-after-line
file: ~/exercises/sample.txt
line: 8
text: |
    Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed
    do eiusmod tempor incididunt ut labore et dolore magna aliqua.
```
~~~

Note that ``editor:insert-lines-after-line`` is deprecated but still works. Use ``editor:append-lines-after-line`` instead, which is consistent with the naming convention where "insert" means before and "append" means after.

To insert lines after matching a line containing a specified string, use:

~~~text
```editor:append-lines-after-match
file: ~/exercises/sample.txt
match: Lorem ipsum
text: |
    Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed
    do eiusmod tempor incididunt ut labore et dolore magna aliqua.
```
~~~

To insert lines before matching a line containing a specified string, use:

~~~text
```editor:insert-lines-before-match
file: ~/exercises/sample.txt
match: Lorem ipsum
text: |
    # The following text is a placeholder
```
~~~

To delete a range of lines from a file by line number, use:

~~~text
```editor:delete-lines-in-range
file: ~/exercises/sample.txt
start: 5
stop: 10
```
~~~

The ``start`` property specifies the first line to delete and ``stop`` specifies the last line to delete. Both are inclusive. If ``stop`` is omitted, only the single line specified by ``start`` will be deleted. Line numbers start at ``1``.

To delete lines that match a specified string or regular expression, use:

~~~text
```editor:delete-matching-lines
file: ~/exercises/sample.txt
match: "# TODO: remove this"
```
~~~

This will find the first line containing the match text and delete it. To delete additional lines around the match, you can specify the ``before`` and ``after`` properties to include lines before and after the matched line. Setting ``before`` or ``after`` to ``-1`` will include all lines before or after the match respectively.

~~~text
```editor:delete-matching-lines
file: ~/exercises/sample.txt
match: "# TODO: remove this"
before: 1
after: 2
```
~~~

To replace a range of lines in a file with new content, use:

~~~text
```editor:replace-lines-in-range
file: ~/exercises/sample.txt
start: 5
stop: 10
text: |
    new content line 1
    new content line 2
```
~~~

The ``start`` and ``stop`` properties specify the first and last line to replace (both inclusive). The ``text`` property contains the replacement content. Line numbers start at ``1``.

To copy a file to a new location, use:

~~~text
```editor:copy-file
src: ~/exercises/template.yaml
dest: ~/exercises/deployment.yaml
```
~~~

The ``src`` property is the path to the source file and ``dest`` is the path for the copy. By default the destination file will be opened in the editor. Set ``open`` to ``false`` to copy the file without opening it. If the destination file already exists it will be overwritten.

To rename or move a file, use:

~~~text
```editor:rename-file
src: ~/exercises/old-name.txt
dest: ~/exercises/new-name.txt
```
~~~

The ``src`` property is the current file path and ``dest`` is the new path. This can also be used to move a file to a different directory. By default the file will be opened in the editor after renaming. Set ``open`` to ``false`` to rename without opening.

To close a file tab in the editor, use:

~~~text
```editor:close-file
file: ~/exercises/sample.txt
```
~~~

If the file is not currently open in the editor, the action is a no-op.

To delete a file from the file system, use:

~~~text
```editor:delete-file
file: ~/exercises/sample.txt
```
~~~

If the file is open in the editor it will be closed before being deleted.

For more precise YAML manipulation that preserves comments and handles all YAML styles (block, flow, inline), the following actions are available.

To set or update a YAML value at a specific path, creating intermediate keys if they don't exist:

~~~text
```editor:set-yaml-value
file: ~/exercises/deployment.yaml
path: spec.replicas
value: 3
```
~~~

To append an item to the end of a YAML sequence:

~~~text
```editor:add-yaml-item
file: ~/exercises/deployment.yaml
path: spec.template.spec.containers
value:
  name: sidecar
  image: busybox:latest
```
~~~

To insert an item at a specific position in a YAML sequence:

~~~text
```editor:insert-yaml-item
file: ~/exercises/deployment.yaml
path: spec.template.spec.containers
index: 0
value:
  name: init
  image: alpine:latest
```
~~~

To replace a specific item in a YAML sequence, identified by index or attribute match:

~~~text
```editor:replace-yaml-item
file: ~/exercises/deployment.yaml
path: spec.template.spec.containers[name=nginx]
value:
  name: nginx
  image: nginx:1.25
  ports:
  - containerPort: 8080
```
~~~

To delete a key from a YAML mapping or an item from a sequence:

~~~text
```editor:delete-yaml-value
file: ~/exercises/deployment.yaml
path: spec.template.metadata.labels.app
```
~~~

To merge multiple key-value pairs into an existing YAML mapping:

~~~text
```editor:merge-yaml-values
file: ~/exercises/deployment.yaml
path: metadata.labels
value:
  app: myapp
  version: v2
  tier: frontend
```
~~~

To select (highlight) a YAML node at a specific path in the editor, including both the key and its value for mapping entries:

~~~text
```editor:select-yaml-path
file: ~/exercises/deployment.yaml
path: spec.template.spec.containers
```
~~~

This will open the file and select the region spanning from the key through all of its value content. For a sequence, this means the key and all list items will be highlighted. For a scalar value, the key and its value will be highlighted. For a sequence item identified by index or attribute match, only the item content will be selected.

~~~text
```editor:select-yaml-path
file: ~/exercises/deployment.yaml
path: spec.template.spec.containers[name=nginx]
```
~~~

If ``path`` is omitted or empty, the entire document contents will be selected.

The YAML path uses dot notation for mapping keys (``spec.template``), bracket notation with integers for sequence indices (``containers[0]``) and bracket notation with key=value for matching sequence items by attribute (``containers[name=nginx]``). For mapping keys that include special characters used by path syntax (such as ``.``), use a quoted key inside square brackets, for example ``data["index.html"]``.

The above YAML clickable actions replace the existing ``editor:insert-value-into-yaml`` clickable action which didn't work correctly except in very specific cases and has now been deprecated.

To open or create a terminal within the VS Code editor, you can use:

~~~text
```editor:open-terminal
session: build
```
~~~

The ``session`` property specifies the name of the terminal. If omitted it defaults to ``"educates"``. If a terminal with that name already exists it will be shown, otherwise a new terminal will be created.

Note that these ``editor:*-terminal`` clickable actions manage terminals within the VS Code editor and are separate from the dashboard ``terminal:*`` clickable actions which manage terminals on the terminals tab of the dashboard.

To send text or a command to a terminal within the VS Code editor, you can use:

~~~text
```editor:send-to-terminal
text: echo "Hello from VS Code terminal"
session: build
```
~~~

By default a newline will be appended, causing the text to be executed as a command. If you do not want a newline appended, set the ``endl`` property to ``false``.

~~~text
```editor:send-to-terminal
text: some input
session: build
endl: false
```
~~~

You can specify the ``session`` property to target a specific terminal. If the terminal does not exist it will be created.

To interrupt a running command in a terminal within the VS Code editor, you can use:

~~~text
```editor:interrupt-terminal
session: build
```
~~~

To clear the terminal buffer of a terminal within the VS Code editor, you can use:

~~~text
```editor:clear-terminal
session: build
```
~~~

To close and dispose of a terminal within the VS Code editor, you can use:

~~~text
```editor:close-terminal
session: build
```
~~~

To execute a registered VS code command, you can use:

~~~
```editor:execute-command
command: spring.initializr.maven-project
args:
- language: Java
  dependencies: [ "actuator", "webflux" ]
  artifactId: demo
  groupId: com.example
```
~~~

(clickable-actions-for-file-download)=
Clickable actions for file download
-----------------------------------

If file downloads are enabled, the ``files:download-file`` clickable action can be used.

~~~
```files:download-file
path: .kube/config
```
~~~

The action will trigger saving of the file to the local computer.

The name of the locally saved file will be the basename part of the path, that is, with leading directories removed. If you want the file saved locally under a different name, add the ``download`` property, setting it to the name of the local file. This local filename cannot include a directory path.

~~~
```files:download-file
path: .kube/config
download: kubeconfig-{{< param session_name >}}
```
~~~

At the same time as being able to download the file you want to make it viewable in the browser as part of the workshop instructions, the ``preview`` property can be set to ``true``. When this is done a preview of the file contents will be displayed in the code block part of the clickable action.

~~~
```files:download-file
path: .kube/config
download: kubeconfig-{{< param session_name >}}
preview: true
```
~~~

It is recommended that the preview feature not be used for larger files.

If instead of downloading the file you want the contents of the file to be copied to the browser paste buffer, you can use the ``files:copy-file`` clickable action. The ``preview`` property can also be used with this action.

~~~
```files:copy-file
path: .kube/config
preview: true
```
~~~

For both the ``files:download-file`` and ``files:copy-file`` clickable actions, the source path for the file would by default be relative to the home directory of the workshop user. If however the directory made visible via the files download feature is overridden, then the source path for the file would be relative to the new directory location.

If instead of downloading the file from the workshop session container, you wanted it to be downloaded from an alternate backend service associated with the workshop session, you can set the ``url`` property of both the ``files:download-file`` and ``files:copy-file`` clickable actions, instead of the ``path`` property.

~~~
```files:download-file
url: {{< param ingress_protocol >}}://cluster-{{< param session_name >}}.{{< param ingress_domain >}}/config.yaml
download: {{< param session_name >}}-config.yaml
preview: true
```
~~~

When supplying ``url``, because of cross domain restrictions, the hostname must share the same parent domain as the ingress domain Educates is configured to use. If necessary, you could use the ``ingresses`` feature of a workshop to set up a proxy to a distinct service which did not share the same parent domain.

(clickable-actions-for-file-upload)=
Clickable actions for file upload
---------------------------------

If file uploads are enabled, the ``files:upload-file`` clickable action can be used to upload a single named file.

~~~
```files:upload-file
path: kubeconfig.yaml
```
~~~

The file to upload should be selected and the upload button clicked. The resulting file will be placed in the uploads directory, which defaults to the ``uploads`` subdirectory of the workshop user's home directory. The name of the file after being uploaded will be that indicated by the ``path`` property.

To upload a set of arbitarily named files, the ``files:upload-files`` clickable action can be used instead.

~~~
```files:upload-files
```
~~~

All the files selected for upload will be placed in the uploads directory, with names the same as the originals from the local machine.

(clickable-actions-for-the-examiner)=
Clickable actions for the examiner
----------------------------------

If the test examiner is enabled, special actions are available which can be used to run verification checks to determine if a workshop user has performed a required step. These verification checks can be triggered by clicking on the action, or they can optionally be configured to automatically start running when the page loads.

For a one off verification check that needs to be clicked on to run, you can use:

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists.
args:
- one
```
~~~

The ``title`` field will be displayed as the title of the clickable action and should describe the nature of the test. If required, you can provide a ``description`` field for a longer explaination of the test. This will be displayed in the body of the clickable action but will always be shown as preformatted text.

There must exist an executable program (script or compiled application), in the ``workshop/examiner/tests`` directory with name matching the value of the ``name`` field. In the case where it is located in a sub directory of ``workshop/examiner/tests``, the sub directory prefix must also be included in the ``name`` field.

The list of program arguments listed against the ``args`` field will be passed to the test program.

The executable program for the test must exit with a status of 0 if the test was successful, and non zero if the test was a failure. The test should aim to return as quickly as possible and should not be a persistent program.

```
#!/bin/bash

kubectl get pods --field-selector=status.phase=Running -o name | egrep -e "^pod/$1$"

if [ "$?" != "0" ]; then
    exit 1
fi

exit 0
```

The current working directory of the executable program when run will be the workshop user home directory. It is however recommended that absolute path names be constructed with reference to ``HOME`` environment variable as necessary.

By default the program for a test will be killed automatically after a timeout of 15 seconds, and the test deemed as failed. If you need to adjust the timeout, you can set the ``timeout`` value. The value is in seconds. A value of 0 will result in the default timeout being applied. It is not possible to disable the killing of the test program if it runs too long.

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists
args:
- one
timeout: 5
```
~~~

If you would like to have the test applied multiple times, you can specify that it should be retried when a failure occurs. For this you need to specify the number of times to retry, and the delay between retries. The value for the delay is in seconds.

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists
args:
- one
timeout: 5
retries: 10
delay: 1
```
~~~

When retries are being used, the testing will be stopped as soon as the test program returns that it was sucessful. The ``timeout`` applies to each run of the test program, so the number of retries and the delay between them decide how long the clickable action runs before it fails.

If you want to have retries go on for as long as the page of the workshop instructions is displayed, you can set ``retries`` to the special YAML value of ``.INF`` or to ``-1``.

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists
args:
- one
timeout: 5
retries: .INF
delay: 1
```
~~~

If instead of the test being run in the context of the workshop container using the supplied script, you wanted the check performed by a separate backend service associated with the workshop session, you can supply a ``url`` property instead. It is up to that service to implement the functionality to perform the test.

~~~
```examiner:execute-test
name: test-that-pod-does-not-exist
title: Verify that pod named "one" does not exist
url: {{< param ingress_protocol >}}://examiner-{{< param session_name >}}.{{< param ingress_domain >}}/test-that-pod-does-not-exist
args:
- {{< param session_name >}}
```
~~~

When supplying ``url``, because of cross domain restrictions, the hostname must share the same parent domain as the ingress domain Educates is configured to use.

Where user input is required for a test, it is possible to specify a set of input parameters using the ``inputs`` section.

~~~
```examiner:execute-test
name: deploy-application
prefix: Task
title: Deploy application
inputs:
  schema:
    name:
      type: string
      title: "Name:"
      default: "my-app"
      required: true
    replicas:
      type: integer
      title: "Replicas:"
      default: "1"
      required: true
  form:
  - "*"
  - type: submit
    title: Deploy
```
~~~

The format of data provided by the ``inputs`` section is as dictated by the [jsonform](https://github.com/jsonform/jsonform/wiki) package used to render the HTML form. Note that not all HTML form input types can be used. For example, this cannot be used for file uploads and the separate clickable actions for file uploads should be used instead. Also, not all features of the ``jsonform`` package may be usable. For example, you cannot use features which require the provision of Javascript code.

When inputs are used, these will be supplied as JSON data on standard input of the test program when run. This can be saved to a file for later use and processed using tools such as `jq`.

```shell
#!/bin/bash

CONFIG=$HOME/exercises/config.json

cat - >$CONFIG

NAME=$(jq -r -e ".name" $CONFIG)
REPLICAS=$(jq -r -e ".replicas" $CONFIG)
```

Although originally intended for implementing tests to see if a workshop user has successfully carried out prior tests, the use of inputs enables this mechanism to also be used for a quiz, to collect inputs which could then be used in subsequent steps of the workshop, or for more complicated scripted tasks requiring input.

Note that using the ability to automatically start a test when the page of instructions is loaded or a section expanded, should not be used for those where user input is required as it would deprive the user of the ability to provide the inputs.

Clickable actions for sections
------------------------------

For instructions which are optional, or which you want to hide until the workshop user is ready to do that part of the instructions, you can designate sections which initially will be collapsed and hidden. Clicking on the action for the section will expand the content of that section. This might be used for example to initially hide a set of questions or a test at the end of each page for workshop instructions.

In order to designate the section of content to initially be hidden you need to use two separate action code blocks marking the beginning and end of the section.

~~~
```section:begin
title: Questions
```

To show you understand ...

```section:end
```
~~~

The ``title`` should be set to the text you want included in the banner for the clickable action.

A clickable action will only be shown for the beginning of the section and that for the end will always be hidden. Clicking on the action for the beginning will expand the section. The section can be collapsed again by clicking on the action.

The chevron at the right of the banner points down while the section is collapsed and up while it is expanded. It is a button which expands or collapses the section as a click on the action does, and its tooltip says which it will do.

If desired, it is possible to create nested sections but you should name the action blocks for the beginning and end so they can be correctly matched.

~~~
```section:begin
name: questions
title: Questions
```

To show you understand ...

```section:begin
name: question-1
prefix: Question
title: 1
```

...

```section:end
name: question-1
```

```section:end
name: questions
```
~~~

The ``prefix`` attribute allows you to override the default ``Section`` prefix used on the title for the action.

If a collapsible section includes a clickable action with ``autostart`` set to ``true``, it will only start when the collapsible section is expanded.

If you want a section to be expanded by default rather than closed, set ``open`` to ``true`` on ``section:begin``. Any clickable actions within the section that have ``autostart`` set to ``true`` will be triggered automatically when the section becomes visible, whether that is on initial page load for a top-level section, or when a parent section containing it is expanded.

In case you want a section header showing in the same style as other clickable actions, you can use:

~~~
```section:heading
title: Questions
```
~~~

Clicking on this will still mark the action as having been completed, but will not actually trigger any other action.

(automatically-triggering-actions)=
Automatically triggering actions
--------------------------------

Rather than require a workshop user to click on a clickable action, you can have the action triggered automatically as soon as the page is loaded, or when a section it is contained in is expanded, by setting ``autostart`` to ``true``. This can be used with any clickable action that accepts YAML in the body of the action block, including ``terminal:execute``, ``dashboard:reload-dashboard``, ``examiner:execute-test``, ``section:begin`` and others.

For example, if using the clickable action for examiner tests, you could use:

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists
args:
- one
timeout: 5
retries: .INF
delay: 1
autostart: true
```
~~~

When a clickable action succeeds, if you want to have the next clickable action in the same page automatically triggered, you can set ``cascade`` to ``true``. Although shown here with examiner tests, ``cascade`` can be used with any clickable action that accepts YAML in the body of the action block.

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists
args:
- one
timeout: 5
retries: .INF
delay: 1
autostart: true
cascade: true
```

```examiner:execute-test
name: test-that-pod-does-not-exist
title: Verify that pod named "one" does not exist
args:
- one
retries: .INF
delay: 1
```
~~~

When ``cascade`` is used on the last clickable action inside a collapsible section, the next action in the page is the ``section:end`` block. Triggering ``section:end`` in this way causes the section to automatically collapse after the action completes. This can be combined with ``autostart`` to create sections that automatically run a command and then close themselves when expanded.

~~~
```section:begin
name: setup
title: Run Setup
```

```terminal:execute
command: echo "Running setup"
cascade: true
```

```section:end
name: setup
```
~~~

If ``cascade`` is also set on ``section:end`` itself, after the section is collapsed the cascade will continue to trigger the next clickable action following the ``section:end`` block. Note that in this case the section will still be collapsed before the following action is triggered.

~~~
```section:begin
name: setup
title: Run Setup
```

```terminal:execute
command: echo "Running setup"
cascade: true
```

```section:end
name: setup
cascade: true
```

```terminal:execute
command: echo "Follow up action"
```
~~~

If you want cascade to fall through to the action after ``section:end`` without collapsing the section, you can set ``toggle`` to ``false`` on the ``section:end`` block. This prevents the section from being collapsed while still allowing the cascade to continue.

~~~
```section:begin
name: setup
title: Run Setup
```

```terminal:execute
command: echo "Running setup"
cascade: true
```

```section:end
name: setup
cascade: true
toggle: false
```

```terminal:execute
command: echo "Follow up action"
```
~~~

(overriding-action-cooldown-period)=
Overriding action cooldown period
---------------------------------

For the majority of clickable actions a cooldown period is applied of 3 seconds. This means one is blocked from clicking on the same clickable action a second time until the cooldown period has expired. This is intended to avoid problems caused by accidental double clicks.

This cooldown period can be overridden if it is desired to block a user from using the clickable action again for a longer period of time, by setting the ``cooldown`` property. The value of the period should be in seconds. One can also use the special value ``.INF`` or ``-1`` if wanting to block it from being clicked a second time.

~~~
```examiner:execute-test
name: test-that-pod-exists
title: Verify that pod named "one" exists.
cooldown: .INF
args:
- one
```
~~~

Note that reloading of the web page holding the instructions will reset the cooldown period and the clickable action will be able to be used again.

(hiding-clickable-actions-from-view)=
Hiding clickable actions from view
----------------------------------

With the exception of the clickable action representing the end of a collapsable section, and clickable actions nested within sections (while the section is collapsed), they are always visible and thus can be clicked on by users.

In the case of a top level action enabling the `autostart` field, when the page is loaded it will be automatically triggered as if it had been clicked by the user. Similarly, an action enabling the `autostart` field nested within a section will be triggered when the section is expanded. An action which follows another which has set `cascade` will also be triggered when the prior action successfully completed.

In situations where actions are being automatically triggered rather than relying on the user clicking on the action, it may be desirable to hide the action and not display it. This can be done by setting the `hidden` field within any clickable actions which accepts YAML in the body of the action block.

This could for example be used to ensure a dashboard tab is created and given focus whenever a page is loaded.

~~~text
```dashboard:reload-dashboard
name: Example
url: https://www.example.com/
autostart: true
hidden: true
```
~~~

It is also possible to use the `hidden` field to have text only be made visible once a prior cascading action completes, without the collapsable section being visible, by setting `hidden` on the clickable action for the start of the section.

~~~text
```section:begin
hidden: true
```

Text.

```section:end
```
~~~

(generating-events-for-actions)=
Generating events for actions
-----------------------------

For any clickable action which accepts YAML in the body of the action block, you can specify that an analytics event should be generated and delivered to the registry analytics webhook if the action is clicked. This is indicated by adding an ``event`` field.

~~~text
```dashboard:open-url
url: https://www.example.com/
event: "open-example-web-site"
```
~~~

The value of the ``event`` field can be a literal value such as a string, or an object defining nested properties.

~~~text
```dashboard:open-url
url: https://www.example.com/
event:
  name: "dashboard:open-url"
```
~~~

It is up to you as to what to set the ``event`` field to based on what your system for handling the events can handle.

The type of the analytics event delivered by the webhook will be ``Action/Event``.

Overriding title and description
--------------------------------

Clickable action blocks will default to using a title with prefix dictated by what the action block does. The body of the action block will also default to using a value commensurate with the action.

Especially for complicated scenarios involving editing of files the defaults may not be the most appropriate and be confusing, so you may want to override them.

In order to do this you can set the ``prefix``, ``title`` and ``description`` fields of a clickable action block.

~~~
```action:name
prefix: Prefix
title: Title
description: Description
```
~~~

The banner of the action block in this case would be displayed as "Prefix: Title", with the body showing "Description".

Note that the description will always be displayed as pre-formatted text style within the rendered page.

Note that setting ``description`` on ``terminal:execute`` or ``terminal:execute-all`` also removes the copy icon of the action. This is because the command is no longer shown.

Escaping of code block content
------------------------------

If the syntax for Hugo shortcodes conflicts with what you need to display in a code block, you need to add C style comments inside of the shortcode delimiters.

~~~
```
{{</* highlight python */>}}
  if hello:
    print("World")
{{</* /highlight */>}}
```
~~~

(interpolation-of-data-variables)=
Interpolation of data variables
-------------------------------

When creating page content, you can reference a number of pre-defined data variables. The values of the data variables will be substituted into the page when rendered in the users browser.

The workshop environment provides the following built-in data variables for use in workshop instructions.

* ``assets_repository`` - The host name of the workshop environment assets repository when enabled.
* ``cluster_domain`` - The internal domain used by the Kubernetes cluster, usually ``cluster.local``.
* ``config_password`` - A unique random password value for use when accessing the workshop session configuration.
* ``environment_name`` - The name of the workshop environment.
* ``image_repository`` - The image repository associated with the cluster or training portal for image storage. This is a registry host, optionally followed by a path.
* ``ingress_class`` - The ingress class which Educates is configured to use for all ingress.
* ``ingress_domain`` - The domain which should be used in the any generated hostname of ingress routes for exposing applications.
* ``ingress_port`` - The port number for the workshop session ingress, usually port 80 or 443, but for docker deployment can be different.
* ``ingress_port_suffix`` - The port number (with colon prefix) for the workshop session ingress. Will however be empty when standard ports of 80 or 443.
* ``ingress_protocol`` - The protocol (http/https) that is used for ingress routes which are created for workshops.
* ``kubernetes_api_url`` - When session has access to a Kubernetes cluster, the URL for accessing the Kubernetes API. This is only valid when used from the workshop terminal.
* ``kubernetes_ca_crt`` - When session has access to a Kubernetes cluster, the contents of the public certificate required when accessing the Kubernetes API URL.
* ``kubernetes_token`` - When session has access to a Kubernetes cluster, the Kubernetes access token of the service account that the workshop session is running as.
* ``oci_image_cache`` - The hostname of the workshop environment OCI image cache when enabled.
* ``pathway_name`` - The name of the pathway for workshop instructions when in use.
* ``platform_arch`` - The CPU architecture the workshop container is running on, ``amd64`` or ``arm64``.
* ``policy_engine`` - The name of the security policy engine applied to workshops, usually ``kyverno``.
* ``policy_name`` - When session has access to a Kubernetes cluster, the name of the security policy restricting the type of workloads that can be deployed. 
* ``services_password`` - A unique random password value for use with arbitrary services deployed with a workshop.
* ``session_hostname`` - The host name of the workshop session instance.
* ``session_id`` - The short identifier for the workshop session. Is only unique in the context of the associated workshop environment.
* ``session_name`` - The name of the workshop session. Is unique within the context of the Kubernetes cluster the workshop session is hosted in.
* ``session_namespace`` - When session has access to a shared Kubernetes cluster, the name of the namespace the workshop instance is linked to and into which any deployed applications will run.
* ``session_url`` - The full URL for accessing the workshop session instance dashboard.
* ``ssh_private_key`` - The private part of a unique SSH key pair generated for the workshop session.
* ``ssh_public_key`` - The public part of a unique SSH key pair generated for the workshop session.
* ``storage_class`` - The storage class which Educates is configured to use for all storage.
* ``training_portal`` - The name of the training portal the workshop is being hosted by.
* ``workshop_alias`` - The name the training portal offers the workshop under. This is the ``alias`` given to the workshop in the ``TrainingPortal``, or the same as ``workshop_name`` when it has none.
* ``workshop_description`` - The description of the workshop from the workshop definition.
* ``workshop_name`` - The name of the ``Workshop`` resource for the workshop.
* ``workshop_namespace`` - The name of the namespace used for the workshop environment.
* ``workshop_title`` - The title of the workshop from the workshop definition. May be overridden when a specific pathway through the workshop instructions is selected.

Note that ``session_name`` was only added in Educates version 2.6.0. In prior versions ``session_namespace`` was used as a general identifier for the name of the session when in practice it identified the name of the namespace the workshop instance had access to when it was able to make use of the same Kubernetes cluster the workshop instance was deployed to. Since Educates supports configurations where there is no access to a Kubernetes cluster, or a distinct Kubernetes cluster was used with full admin access, the naming made no sense so ``session_name`` was added. As such, if needing an identifier for the name of the session, use ``session_name``. Only use ``session_namespace`` when needing to refer to the actual namespace in a Kubernetes cluster which the session may be associated with. Although the values of each are currently the same, in the future ``session_namespace`` will at some point start to be set to an empty string when there is no associated Kubernetes namespace.

To use a data variable within the page content, use the Hugo ``param`` shortcode to include the data variable.

```text
{{< param session_name >}}
```

This can be done inside of code blocks, including clickable actions, as well as in URLs:

~~~
```dashboard:open-url
url: http://myapp-{{< param session_name >}}.{{< param ingress_domain >}}
```
~~~

Adding custom data variables
----------------------------

You can introduce your own data variables by listing them under ``params`` in the ``workshop/config.yaml`` file. A data variable is defined as having a default value, set by ``value``, but where the value will be overridden if an environment variable of the same name is defined.

```yaml
params:
- name: NAME
  value: undefined
```

Where you want to use a name for a data variable which is different to the environment variable name, you can add a list of ``aliases``. When ``aliases`` is given, the environment variables it lists are checked in order, in place of the one named by ``name``, and the first one which is set provides the value. If none of them is set, the default value is used.

```yaml
params:
- name: NAME
  value: undefined
  aliases:
  - ALIAS
```

Data variables can also be nested under the configuration for a specific pathway, in which case they are only defined when that pathway is selected, and override any data variable of the same name at global scope.

```
pathways:
  default: python

  paths:
    python:
      title: "Python"

      params:
      - name: NAME
        value: python
```

Passing of environment variables
--------------------------------

The passing of environment variables, including remapping of variable names, can be achieved by setting your own custom data variables.

To pass an environment variable through to the workshop instructions, add an entry under ``params`` in the ``workshop/config.yaml`` file with the same name as the environment variable. The data variable takes its value from the environment variable when it is set, and from ``value`` otherwise. The ``value`` field can be left out, in which case the default is an empty string.

```yaml
params:
- name: KUBECTL_VERSION
  value: "1.33"
```

The value of the environment variable can then be displayed in the workshop content using the ``param`` shortcode:

```text
{{< param KUBECTL_VERSION >}}
```

To give the data variable a different name than the environment variable, list the environment variable under ``aliases``. When ``aliases`` is given, the environment variables it lists are checked in order, in place of the one named by ``name``, and the first one which is set provides the value.

```yaml
params:
- name: kubectl_version
  aliases:
  - KUBECTL_VERSION
```

Workshop instructions are rendered when the workshop session starts, after any ``setup.d`` scripts have run, and only environment variables set at that point are available when rendering them. These include environment variables set on the workshop container through ``session.env`` or ``session.envFrom`` in the workshop definition, among them [request parameters](passing-parameters-to-a-session) injected through ``session.envFrom``.

They also include environment variables set and exported from ``workshop/profile.d`` scripts. A ``setup.d`` script can in addition set environment variables by writing ``NAME=VALUE`` lines to the file named by the ``WORKSHOP_ENV`` environment variable:

```
#!/bin/bash

echo "KUBECTL_VERSION=1.33" >> $WORKSHOP_ENV
```

See [running steps on container start](running-steps-on-container-start) for how to provide a ``setup.d`` script. Any environment variables set in ``workshop/profile`` are not available, as that file only affects the interactive terminal.

Handling of embedded URL links
------------------------------

URLs can be included in workshop content. This can be the literal URL, or the Markdown syntax for including and labelling a URL. What happens when a user clicks on a URL, will depend on the specific URL.

In the case of the URL being an external web site, when the URL is clicked, the URL will be opened in a new browser tab or window.

When the URL is a relative page referring to another page which is a part of the workshop content, the page will replace the current workshop page.

You can define a URL where components of the URL are provided by data variables. Data variables useful in this content are ``session_name`` and ``ingress_domain`` as they can be used to create a URL to an application deployed from a workshop. This can be done using:

```text
https://myapp-{{< param session_name >}}.{{< param ingress_domain >}}
```

In the case of setting up the workshop instance to act as a proxy for a web application, you would also need to use the ``ingress_protocol`` data variable, which will be the HTTP protocol scheme used for accessing the workshop session.

```text
{{< param ingress_protocol >}}://myapp-{{< param session_name >}}.{{< param ingress_domain >}}
```

This is necessary as it will be the Educates installation which will dictate whether ``https`` or plain ``http`` would be used and as a workshop author you would not know in advance.

Conditional rendering of content
--------------------------------

Because Hugo doesn't support a standard way of handling conditionals in page content, it is necessary to use shortcodes.

To facilitate including conditional content based on the workshop instructions pathway being used, Educates provides a shortcode to select based on the pathway name.

```text
{{< pathway python >}}
....
{{< /pathway >}}
{{< pathway java >}}
....
{{< /pathway >}}
```

If you need conditional sections based on other variables or using more complex logic, you will need to define your own shortcodes. These can be placed in the ``workshop/layouts/shortcodes`` directory.

The shortcode for selecting based on the pathway is for example implemented as:

```
{{ if eq $.Page.Site.Params.pathway_name (.Get 0) }}
{{- .Inner | markdownify }}
{{ end }}
```

Adding admonitions with shortcodes
----------------------------------

A range of custom admonitions is supported. Currently, three types of admonitions exist:

* ``note`` - Rendered as a blue text box.
* ``warning`` - Rendered as a yellow text box.
* ``danger`` - Rendered as a red text box.

The shortcodes can be used like this, with the respective admonition name as shortcode:

```
{{< note >}}
A friendly admonition.
{{< /note >}}

{{< warning >}}
Consider this admonition.
{{< /warning >}}

{{< danger >}}
You better consider this admonition!
{{< /danger >}}
```

The rendered version looks like this:

![Rendered admonitions supported by Educates](admonitions.png)

More information on shortcodes can be found in the [Hugo documentation](https://gohugo.io/content-management/shortcodes/).

Embedding custom HTML content
-----------------------------

HTML written directly in a Markdown page is left out of the rendered page, so custom HTML is embedded in the workshop content using shortcodes. Hugo provides as standard various shortcodes for embedding different custom HTML snippets, such as embedding videos or images. If you have a custom requirement of your own, you will need to provide your own shortcode by placing it in the ``workshop/layouts/shortcodes`` directory and referencing that in your instructions.

For example, a shortcode in ``workshop/layouts/shortcodes/people-table.html`` could hold:

```
<div>
<table style="width:100%">
  <tr>
    <th>Firstname</th>
    <th>Lastname</th>
    <th>Age</th>
  </tr>
  <tr>
    <td>Jill</td>
    <td>Smith</td>
    <td>50</td>
  </tr>
  <tr>
    <td>Eve</td>
    <td>Jackson</td>
    <td>94</td>
  </tr>
</table>
</div>
```

and be used in a page as:

```
Lorem ipsum dolor sit amet, consectetur adipiscing elit. Proin justo.

{{< people-table >}}

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Proin justo.
```

It is recommended that the HTML consist of only a single HTML element. If you have more than one, include them all in a ``div`` element.

The enclosing ``div`` element is necessary if any of the HTML elements are marked as hidden and the embedded HTML will be a part of a collapsible section. If you don't ensure the hidden HTML element is placed under the single top level ``div`` element, the hidden HTML element will end up being made visible when the collapsible section is expanded.

In addition to visual HTML elements, you can also include elements for embedded scripts or style sheets.

A shortcode can be used from any number of pages, so HTML markup which needs to be added to multiple pages only needs to be written once. A shortcode can also take arguments, which it can use to expand the HTML content with supplied values. See the [Hugo documentation](https://gohugo.io/content-management/shortcodes/) for more information on shortcodes.

(embedding-images-and-static-assets)=
Embedding images and static assets
----------------------------------

If using images in pages, and using single files with ``.md`` extension, the image files need to be placed in the ``workshop/static`` directory. If using a page bundle, image files can also be placed in the page bundle directory if the image is only required for that page.

If a page bundle is used, only the filename of the image need be used.

If images are placed in the ``workshop/static`` directory, you should use the ``baseurl`` shortcode to access the URL path for where workshop instructions are hosted. Any image files (or other assets) in the ``workshop/static`` directory will exist relative to that URL path.

For example, if the file ``educates.png`` were placed at the location ``workshop/static/educates.png``, the markdown should use:

```
![Educates]({{<baseurl>}}/educates.png)
```

If images are placed in a further sub directory such that the file was located at ``workshop/static/images/educates.png``, you would use:

```
![Educates]({{<baseurl>}}/images/educates.png)
```

The directory name ``static`` from ``workshop/static`` does not appear in URL paths.

The ``baseurl`` shortcode expands to the URL path without a trailing slash, so it should always be followed by ``/`` and the rest of the path, as in the examples above.

(triggering-actions-from-javascript)=
Triggering actions from Javascript
----------------------------------

Clickable actions can be embedded in workshop instructions and reduce the manual steps that workhop users need to perform. If further automation is required, a subset of the underlying tasks which can be triggered through clickable actions can be executed from Javascript code embedded within the workshop instructions page. This can be used for tasks such as ensuring that a dashboard tab is made visible immediately a page in the workshop instructions is viewed.

You will need to provide your own shortcode for embedding custom Javascript into a page by placing it in the ``workshop/layouts/shortcodes`` directory and referencing that in your instructions. For example, a shortcode in ``workshop/layouts/shortcodes/expose-editor.html`` could hold:

```
<script>
window.addEventListener("load", function() {
    educates.expose_dashboard("Editor");
});
</script>
```

and be used in a page as:

```
{{< expose-editor >}}
```

All accessible functions are defined within the scope of the `educates` object. The available API is described by:

```
interface API {
    paste_to_terminal(text: string, session: string): void
    paste_to_all_terminals(text: string): void
    execute_in_terminal(command: string, session: string, clear: boolean): void
    execute_in_all_terminals(command: string, clear: boolean): void
    clear_terminal(session: string): void
    clear_all_terminals(): void
    interrupt_terminal(session: string): void
    interrupt_all_terminals(): void
    expose_terminal(session: string): boolean
    expose_dashboard(name: string): boolean
    create_dashboard(name: string, url: string): boolean
    delete_dashboard(name: string): boolean
    reload_dashboard(name: string, url?: string): boolean
}

export educates: API
```

Web pages or separate web sites embedded within a tab of the dashboard can access functionality of a subset of clickable actions by posting Javascript messages to the parent of the iframe for the dashboard tab.

```
<script>
function doit() {
    parent.postMessage({action: "dashboard:open-dashboard", data: { name: "Editor"}}, "*")
}
</script>

<button onclick="doit()">Click me</button>
```

Names for actions which can be targeted are the same as the clickable actions used in the workshop instructions. The name of the action is supplied via the `action` property of the message. Arguments for the clickable action are supplied via the `data` property. The actions available through the Javascript message mechanism are as follows:

* ``terminal:execute``
* ``terminal:execute-all``
* ``terminal:clear``
* ``terminal:clear-all``
* ``terminal:interrupt``
* ``terminal:interrupt-all``
* ``terminal:input``
* ``terminal:select``
* ``dashboard:open-dashboard``
* ``dashboard:create-dashboard``
* ``dashboard:delete-dashboard``
* ``dashboard:reload-dashboard``

As well as there being handlers corresponding to a subset of the clickable actions, handlers are also provided for:

* ``dashboard:preview-image``
* ``dashboard:finished-workshop``
* ``dashboard:terminate-session``

These can be triggered in order to display popups for previewing an image, or ending the workshop session.

The only Javascript messages which will be processed are those originating from web pages served from the workshop session URL origin, or embedded web sites for which the URL origin is the same as what the dashboard tab was originally opened against. If a workshop user traverses to a different web site within the context of a dashboard tab and it posts a Javascript message, it will be ignored.

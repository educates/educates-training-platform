---
title: Copy and Run Icons
---

The icon in the header of each action below is a button which runs the
action. A terminal command action showing its command also has a copy icon,
which copies the command.

```terminal:execute
command: echo dashboard-styling-terminal-1
```

An action showing a description in place of its command has no copy icon.

```terminal:execute
command: echo dashboard-styling-terminal-2
session: 2
description: Prints a line in the second terminal.
```

```terminal:execute-all
command: echo dashboard-styling-all-terminals
```

Text typed into a terminal is not a command, and has no copy icon.

```terminal:input
text: echo dashboard-styling-input
```

An editor action has no copy icon either.

```editor:append-lines-to-file
file: ~/dashboard-styling.txt
text: |
  dashboard-styling-editor
```

The icon of an action which copies text says that it copies.

```workshop:copy
text: echo dashboard-styling-copied
```

The chevron of a section shows and hides the section.

```section:begin
title: More commands
```

The content of the section.

```section:end
```

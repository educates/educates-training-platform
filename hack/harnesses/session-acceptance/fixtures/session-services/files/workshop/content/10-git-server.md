---
title: "Git Server"
---

The workshop enables the session's Git server with `applications.git`. The
session reaches it at `$GIT_PROTOCOL://$GIT_HOST`, with the credentials the
workshop container's Git configuration already holds.

Clone an empty repository from the Git server:

```terminal:execute
command: cd ~ && git clone $GIT_PROTOCOL://$GIT_HOST/project.git
```

Add a file to it and commit it:

```terminal:execute
command: cd ~/project && date > date.txt && git add date.txt && git commit -m "Add date.txt"
```

Push the commit to the Git server:

```terminal:execute
command: git push
```

The push shows the new branch it created on the Git server.

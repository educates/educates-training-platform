---
title: "The Package Works"
---

The package was downloaded into a directory named after the package, under
`/opt/packages`:

```terminal:execute
command: |-
  ls -l /opt/packages/educates /opt/packages/educates/bin
```

The package ships the `educates` program for each architecture, and its setup
script gave the one for this session's architecture the name `educates`.

## The bin directory is on the PATH

The package's `bin` directory is on the application search path, so the
program runs by name:

```terminal:execute
command: |-
  command -v educates
```

It should resolve to `/opt/packages/educates/bin/educates`.

Run it to print its version:

```terminal:execute
command: |-
  educates version
```

It should print `3.3.2`, the version of the package the workshop pins.

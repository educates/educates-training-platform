Workshop Samples
================

This directory holds various workshop samples. These are not intended for end
user consumption and are intended to provide some minimal pre-canned workshops
which can be used to test and demonstrate different features of the Educates
platform.

Deploying workshops
-------------------

To deploy a workshop from one of the sub directories, first ensure you have
an Educates cluster available and the `educates` CLI installed. Then from the
root of the workshop sub directory, run the following commands.

To publish the workshop files to the local image registry, run:

```
educates publish-workshop
```

To deploy the workshop so that it is available to users, run:

```
educates deploy-workshop
```

Once deployed, you can browse available workshops and access them by running:

```
educates browse-workshops
```

This will open a browser window where you can select and launch the workshop.

Available workshops
-------------------

* [lab-assets-server](lab-assets-server/) - Test workshop for exercising the
  workshop environment assets server, covering the serving of static files and
  the archives of directories it generates on the fly.

* [lab-dashboard-actions](lab-dashboard-actions/) - Test workshop for verifying
  all dashboard clickable action types including both the current preferred
  action formats and deprecated legacy formats.

* [lab-files-actions](lab-files-actions/) - Test workshop for verifying all
  files clickable action types including file download, download with custom
  name, download with preview, copy file to clipboard, single file upload and
  multiple file upload.

* [lab-editor-actions](lab-editor-actions/) - Test workshop for verifying all
  editor clickable action types including open file, create file, append lines,
  insert lines before/after line, insert lines after match, select matching
  text, replace text selection, replace matching text, insert value into YAML
  and execute command.

* [lab-examiner-actions](lab-examiner-actions/) - Test workshop for verifying
  all examiner clickable action types including basic pass/fail tests,
  arguments, timeout, retries, form inputs, autostart, cascade and cooldown.

* [lab-extension-packages](lab-extension-packages/) - Test workshop for
  verifying an extension package declared as an image, covering the delivery it
  arrives by, the package hooks, the read only rule and the `bin` directory on
  the `PATH`. This sample ships the package it uses, which must be published
  before the workshop is deployed.

* [lab-markdown-basics](lab-markdown-basics/) - Test workshop for verifying
  rendering of common markdown formatting including headings, text styles,
  lists, links, code blocks, tables, blockquotes and admonition shortcodes.

* [lab-section-actions](lab-section-actions/) - Test workshop for verifying all
  section clickable action types including collapsible sections, nested
  sections, autostart within sections, cascade-triggered section closing and
  section headings.

* [lab-ssh-remote-access](lab-ssh-remote-access/) - Test workshop for exercising
  SSH access to a workshop session over the websocket tunnelling proxy, with
  both the `educates tunnel connect` command and the Python reference client.

* [lab-terminal-actions](lab-terminal-actions/) - Test workshop for verifying
  all terminal clickable action types including both the current preferred
  action formats and deprecated legacy formats.

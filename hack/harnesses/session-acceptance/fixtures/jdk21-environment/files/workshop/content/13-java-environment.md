---
title: "Java Environment"
---

The workshop runs on the `jdk21-environment` workshop image, which adds a JDK,
Maven and Gradle to the base image. This test runs the JDK and Maven in the
terminal.

Click the action below to show the version of the JDK:

```terminal:execute
command: java -version
```

Click the action below to show the version of Maven and of the JDK it runs on:

```terminal:execute
command: mvn -v
```

## A Second Workshop Files Source

The workshop takes its files from two sources under `workshop.files`. The
second places its files in the `exercises` directory of the home directory.

Click the action below to show the file it delivers:

```terminal:execute
command: cat ~/exercises/second-source.txt
```

Nested Virtual Cluster CLI Test
===============================

This directory holds the source code for a sample workshop that tests a virtual
cluster created with the vcluster CLI inside the virtual cluster the workshop
session provides. The workshop user creates the nested virtual cluster and
connects to it, then deploys an application in it and waits for its rollout.

The vcluster CLI comes from the vcluster extension package, which the workshop
definition in `resources/workshop.yaml` declares as an image of a pinned
version, and which needs Educates 4.0 or later. The workshop creates the nested
virtual cluster from the chart of the CLI's version.

The workshop session has a virtual cluster of its own, in which the workshop
user is a cluster admin, so the workshop needs no session objects.

To run the sample, publish its workshop files to the local image registry and
deploy it to a training portal from this directory:

```
educates workshop publish
educates cluster workshop deploy
```

The sample enables the virtual cluster of the workshop session with the
following part of its workshop definition.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-command-nested-vcluster
spec:
  session:
    applications:
      vcluster:
        enabled: true
```

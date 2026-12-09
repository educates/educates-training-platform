Nested Virtual Cluster CLI Test
===============================

This directory holds the source code for a sample workshop that tests a virtual
cluster created with the vcluster CLI inside the virtual cluster the workshop
session provides. The workshop user creates the nested virtual cluster and
connects to it, then deploys an application in it and waits for its rollout.

The vcluster CLI comes from the vcluster extension package. The workshop session
has a virtual cluster of its own, in which the workshop user is a cluster admin,
so the workshop needs no session objects. To run it, publish the workshop files
and deploy the workshop from this directory with `educates workshop publish` and
`educates cluster workshop deploy`.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-command-nested-vcluster
spec:
  workshop:
    packages:
    - name: vcluster
      files:
      - path: .
        image:
          url: ghcr.io/educates/educates-extension-packages/vcluster:v0.30.3
  session:
    applications:
      vcluster:
        enabled: true
```

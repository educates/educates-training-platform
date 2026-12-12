Builtin Virtual Cluster Test
============================

This directory holds the source code for a sample workshop that tests the
builtin virtual cluster of a workshop session. The workshop user has cluster
admin access to the virtual cluster, and `kubectl`, `helm` and the Kubernetes
web console all use it.

The workshop installs nginx inside the virtual cluster from the Helm chart in
`exercises/nginx`, which pins its image by digest. The chart creates an Ingress
with no ingress class for `nginx-<session>.<domain>`, which the virtual cluster
syncs to the host cluster, and the workshop fetches the nginx welcome page
through it with `curl`.

To run the sample, publish its workshop files to the local image registry and
deploy it to a training portal from this directory:

```
educates workshop publish
educates cluster workshop deploy
```

The sample enables the virtual cluster and the Kubernetes web console with the
following part of its workshop definition.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-builtin-vcluster
spec:
  session:
    applications:
      console:
        enabled: true
      vcluster:
        enabled: true
```

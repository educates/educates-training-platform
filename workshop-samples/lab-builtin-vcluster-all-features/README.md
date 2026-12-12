Builtin Virtual Cluster All Features Test
=========================================

This directory holds the source code for a sample workshop that tests the
options of the builtin virtual cluster of a workshop session. These are the
Kubernetes version of the virtual cluster, an ingress controller inside it, the
memory of its syncer, objects created in it when the session starts and services
mapped both ways between it and the host cluster.

With `ingress.enabled`, the session manager installs Contour inside the virtual
cluster, and the host cluster sends it every request for a name under the
session's hostname, `<session>.<domain>`, or under a name of `subdomains` below
it. The workshop installs nginx inside the virtual cluster from the Helm chart
in `exercises/nginx`, which pins its image by digest, with an Ingress for
`nginx.<session>.<domain>`, and fetches the nginx welcome page through it with
`curl`.

Note that the sample maps the Service `kyverno/kyverno-svc-metrics` from the
host cluster into the virtual cluster. A cluster has that Service when the
Educates operator installs Kyverno as a cluster service.

To run the sample, publish its workshop files to the local image registry and
deploy it to a training portal from this directory:

```
educates workshop publish
educates cluster workshop deploy
```

The sample sets the options of the virtual cluster with the following part of
its workshop definition.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-builtin-vcluster-all-features
spec:
  session:
    applications:
      vcluster:
        enabled: true
        version: "1.34"
        ingress:
          enabled: true
          subdomains:
          - default
        resources:
          syncer:
            memory: 2Gi
        objects:
        - apiVersion: v1
          kind: ConfigMap
          metadata:
            name: session-details
            namespace: default
          data:
            SESSION_NAMESPACE: "$(session_namespace)"
            INGRESS_DOMAIN: "$(ingress_domain)"
        services:
          fromVirtual:
          - from: default/nginx
            to: my-internal-nginx-svc
          fromHost:
          - from: kyverno/kyverno-svc-metrics
            to: default/kyverno-svc-metrics
```

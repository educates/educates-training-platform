Session Namespace Test
======================

This directory holds the source code for a sample workshop that tests the
session namespace of a workshop session. `kubectl` in the workshop terminal
works in the session namespace alone, under the `admin` role, and the
Kubernetes web console shows it. The workshop also shows the resource quota and
limit ranges of the session's budget.

The workshop deploys a blog to the session namespace with `ytt` and `kapp`,
from the templates in `exercises/frontend`, which pin the blog's image by
digest. The blog's Ingress has no ingress class and serves
`blog-<session>.<domain>` under the cluster's ingress domain, and the workshop
fetches the blog through it with `curl` over `http://`.

To run the sample, publish its workshop files to the local image registry and
deploy it to a training portal from this directory:

```
educates workshop publish
educates cluster workshop deploy
```

The sample sets the role, budget and security policy of the session namespace,
and enables the Kubernetes web console, with the following part of its workshop
definition.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-session-namespace
spec:
  session:
    namespaces:
      role: admin
      budget: medium
      security:
        policy: restricted
    applications:
      console:
        enabled: true
```

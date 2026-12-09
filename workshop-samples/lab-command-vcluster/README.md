Virtual Cluster CLI Test
========================

This directory holds the source code for a sample workshop that tests a virtual
cluster created in the session namespace with the vcluster CLI. The workshop
user deploys an application in the virtual cluster and exposes it through an
Ingress with no ingress class, which the virtual cluster syncs to the host
cluster, then fetches it with `curl` over `http://`.

The vcluster CLI comes from the vcluster extension package. The session objects
create the service account the virtual cluster runs as, labelled so that the
vcluster Helm release can adopt it, and bind the `edit` cluster role to it. The
workshop leaves the session token on, since the CLI installs the virtual cluster
with the workshop user's access to the session namespace.

The workshop asks for the `x-large` budget. This is because the control plane of
the virtual cluster has a memory limit of 4Gi, all that the `large` budget
allows, which would leave no room for the pods the virtual cluster syncs to the
session namespace. To run it, publish the workshop files and deploy the workshop
from this directory with `educates workshop publish` and
`educates cluster workshop deploy`.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-command-vcluster
spec:
  workshop:
    packages:
    - name: vcluster
      files:
      - path: .
        image:
          url: ghcr.io/educates/educates-extension-packages/vcluster:v0.30.3
  session:
    namespaces:
      budget: x-large
    applications:
      vcluster:
        enabled: false
    objects:
    - apiVersion: rbac.authorization.k8s.io/v1
      kind: ClusterRoleBinding
      metadata:
        name: $(session_name)-vc
      roleRef:
        apiGroup: rbac.authorization.k8s.io
        kind: ClusterRole
        name: edit
      subjects:
      - kind: ServiceAccount
        namespace: $(session_namespace)
        name: $(service_account)
    - apiVersion: v1
      kind: ServiceAccount
      metadata:
        name: $(service_account)
        namespace: $(session_namespace)
        labels:
          app.kubernetes.io/managed-by: Helm
        annotations:
          meta.helm.sh/release-name: $(session_name)
          meta.helm.sh/release-namespace: $(session_namespace)
```

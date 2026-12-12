Virtual Cluster CLI Test
========================

This directory holds the source code for a sample workshop that tests a virtual
cluster created in the session namespace with the vcluster CLI. The workshop
user deploys an application in the virtual cluster and exposes it through an
Ingress with no ingress class, which the virtual cluster syncs to the host
cluster, then fetches it with `curl` over `http://`.

The vcluster CLI comes from the vcluster extension package, which the workshop
definition in `resources/workshop.yaml` declares as an image of a pinned
version, and which needs Educates 4.0 or later. The comments in the definition
say why it asks for the `x-large` budget and leaves the session token on, and
what each of its session objects is for.

To run the sample, publish its workshop files to the local image registry and
deploy it to a training portal from this directory:

```
educates workshop publish
educates cluster workshop deploy
```

The sample asks for the budget, turns off the builtin virtual cluster and
creates the session objects with the following part of its workshop definition.

```
apiVersion: training.educates.dev/v1beta1
kind: Workshop
metadata:
  name: lab-command-vcluster
spec:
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
    - apiVersion: rbac.authorization.k8s.io/v1
      kind: Role
      metadata:
        name: $(session_name)-vc-syncer
        namespace: $(session_namespace)
      rules:
      - apiGroups: [""]
        resources: [pods/status, pods/ephemeralcontainers, pods/resize]
        verbs: [patch, update]
      - apiGroups: [""]
        resources: [endpoints]
        verbs: [create, delete, patch, update]
      - apiGroups: [discovery.k8s.io]
        resources: [endpointslices]
        verbs: [create, delete, patch, update]
    - apiVersion: rbac.authorization.k8s.io/v1
      kind: RoleBinding
      metadata:
        name: $(session_name)-vc-syncer
        namespace: $(session_namespace)
      roleRef:
        apiGroup: rbac.authorization.k8s.io
        kind: Role
        name: $(session_name)-vc-syncer
      subjects:
      - kind: ServiceAccount
        namespace: $(session_namespace)
        name: $(service_account)
```

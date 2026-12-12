---
title: "Secondary Namespace"
---

The workshop gives the session a secondary namespace,
`{{< param session_namespace >}}-extra`, with
`session.namespaces.secondary`, and a terminal of its own in the "Secondary"
dashboard tab, with a dashboard whose `url` is `terminal:secondary`.

Create a ConfigMap in the secondary namespace from that terminal:

```terminal:execute
command: kubectl create configmap session-services --from-literal=check=secondary -n $SESSION_NAMESPACE-extra
session: secondary
```

List it there:

```terminal:execute
command: kubectl get configmap session-services -n $SESSION_NAMESPACE-extra -o custom-columns=NAMESPACE:.metadata.namespace,NAME:.metadata.name --no-headers
session: secondary
```

The list shows the ConfigMap in the secondary namespace.

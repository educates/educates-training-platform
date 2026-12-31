---
title: Everything a Theme Colours
---

This page has each element of the workshop instructions which a theme colours.
Text can hold `inline code`, a [link to another page](../01-action-icons/),
**bold text** and *emphasis*.

## Clickable actions

### Not run

```terminal:execute
command: kubectl apply -f deployment.yaml
```

### Running {data-tour-result="pending"}

```terminal:execute
command: kubectl rollout status deployment/web
```

### Succeeded {data-tour-result="success"}

```terminal:execute
command: kubectl get deployment/web
```

### Failed {data-tour-result="failure"}

```terminal:execute
command: kubectl delete deployment/missing
```

### Of other kinds

An action whose body has parts, one which copies its text and one with a form:

```editor:replace-matching-text
file: ~/exercises/deployment.yaml
match: "replicas: 1"
replacement: "replicas: 3"
```

```workshop:copy
text: kubectl get events --watch
```

```examiner:execute-test
name: scale-deployment
title: Scale the deployment
inputs:
  schema:
    name:
      type: string
      title: "Name:"
      default: web
    replicas:
      type: integer
      title: "Replicas:"
      default: 3
  form:
  - "*"
  - type: submit
    title: Scale
```

A section, which holds an action that has to be run:

```section:begin
title: Clean up
open: true
```

```terminal:execute
command: kubectl delete -f deployment.yaml
required: true
```

```section:end
```

## Code blocks

```
$ kubectl get pods
NAME                   READY   STATUS    RESTARTS   AGE
web-5d9c7b8f9d-x2kqv   1/1     Running   0          2m
```

A code block which names its language is highlighted for it:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: web
data:
  replicas: "3" # A comment
```

## Admonitions

{{< note >}}
A note, with `inline code` and a [link](../01-action-icons/).
{{< /note >}}

{{< warning >}}
A warning, with `inline code` and a [link](../01-action-icons/).
{{< /warning >}}

{{< danger >}}
A danger, with `inline code` and a [link](../01-action-icons/).
{{< /danger >}}

## Other content

> A blockquote, with `inline code` and a [link](../01-action-icons/).

| Resource   | Command              |
|------------|----------------------|
| Deployment | `kubectl get deploy` |
| Service    | `kubectl get svc`    |

* An item of a list, with `inline code`.
* Another item, with a [link](../01-action-icons/).

An image:

![The Educates logo](/workshop/content/static/images/logo.png)

#### A heading of the fourth level

The end of the page. The button to continue is enabled once it has been in
sight.

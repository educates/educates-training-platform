---
title: "Session Ingress to a Service"
---

The workshop definition creates a Deployment and a Service named `echo` in the
workshop environment's namespace, from `environment.objects`. The Service
answers every request with a line of text.

A session ingress named `echo` sends requests for its hostname to that Service,
by naming the Service in its `host`:

~~~yaml
session:
  ingresses:
  - name: echo
    protocol: http
    host: echo.$(workshop_namespace).svc.$(cluster_domain)
    port: 8080
~~~

The workshop gateway proxies requests for
`echo-{{< param session_namespace >}}.{{< param ingress_domain >}}` to the
Service, once the session's login is checked.

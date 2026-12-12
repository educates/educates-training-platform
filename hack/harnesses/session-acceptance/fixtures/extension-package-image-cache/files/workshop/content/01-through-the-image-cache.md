---
title: "Through the Image Cache"
---

The image cache runs in the workshop environment's namespace. Its hostname is
in the `OCI_IMAGE_CACHE` environment variable of the session:

```terminal:execute
command: |-
  echo "$OCI_IMAGE_CACHE"
```

Without an ingress for the image cache, this is the hostname of its service
inside the cluster.

## Where the package came from

vendir records the image it downloaded each package from, by digest, in the
lock file it writes beside the packages:

```terminal:execute
command: |-
  yq '.directories[].contents[].image.url' /opt/packages/vendir.lock.yaml
```

The image should be on the image cache's hostname, with the digest the
workshop pins.

## What the image cache holds

The image cache pulled the package from ghcr.io when the session asked for it,
and holds it under the name the workshop gives it:

```terminal:execute
command: |-
  curl -s "http://$OCI_IMAGE_CACHE/v2/_catalog"; echo
```

The catalog should list `educates`.

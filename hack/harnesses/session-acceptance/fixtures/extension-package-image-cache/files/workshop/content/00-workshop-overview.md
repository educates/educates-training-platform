---
title: Workshop Overview
---

This workshop is a test of the workshop environment's image cache. It is not
intended as an end-user workshop but rather as a functional test to confirm
that an extension package is pulled through the image cache and works in the
session.

The workshop declares one package, `educates`, with `files`, so that it is
downloaded by vendir. Its image reference names the image cache with
`$(oci_image_cache)` and pins the package by its digest:

```yaml
spec:
  workshop:
    packages:
    - name: educates
      files:
      - path: .
        image:
          url: "$(oci_image_cache)/educates@sha256:57483034b94baa2d57a4656b5ff8aa1de67b39fd758835c68e537040e603bf29"
```

The image cache fronts ghcr.io for the package, which it pulls on demand from
the Educates extension packages:

```yaml
spec:
  environment:
    images:
      registries:
      - urls:
        - https://ghcr.io
        onDemand: true
        content:
        - prefix: /educates/educates-extension-packages/educates
          destination: /educates
          stripPrefix: true
```

The following pages check each part:

- **Through the image cache**: the package was downloaded from the image
  cache, at the digest the workshop pins.
- **The package works**: the program the package ships runs by name from the
  package's `bin` directory.

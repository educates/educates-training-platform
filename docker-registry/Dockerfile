#syntax=docker/dockerfile:1

# The distribution image ships the binary of its release as upstream built
# it, and takes newer Go and dependency security fixes only when it is
# rebuilt. Build the binary from the same distribution release, pinned by
# commit, with the current Go patch release, then overlay it on upstream's
# image so the image configuration and entrypoint stay upstream's.
# A dependency whose fixed version the release doesn't require yet is
# raised with `go get <module>@<version>`, then `go mod tidy` and
# `go mod vendor`, before the build; the release's own go.mod and vendor
# tree are used as they are otherwise.
FROM --platform=$BUILDPLATFORM docker.io/library/golang:1.26 AS registry-build

ARG TARGETARCH

# Pin the exact Go release: the golang:1.26 image can lag a patch behind,
# and the current patch carries stdlib security fixes the binary must have.
ENV GOTOOLCHAIN=go1.26.12

RUN <<EOF
    set -eo pipefail
    DISTRIBUTION_VERSION=3.1.4
    DISTRIBUTION_COMMIT=fc2200e74c2adf7378c96147770e1c13f1fb286f
    git clone --depth 1 --branch v${DISTRIBUTION_VERSION} https://github.com/distribution/distribution /distribution
    cd /distribution
    test "$(git rev-parse HEAD)" = "${DISTRIBUTION_COMMIT}"
    CGO_ENABLED=0 GOOS=linux GOARCH=${TARGETARCH} \
        go build -trimpath -ldflags "-s -w" -o /registry-binary ./cmd/registry
EOF

# Upstream's image of DISTRIBUTION_VERSION, which the distribution release
# publishes on ghcr.io.
FROM ghcr.io/distribution/distribution:3.1.4

# Upstream's image takes Alpine's security fixes only when it is rebuilt,
# so apply the ones Alpine has released since.
RUN apk upgrade --no-cache

COPY config.yml /etc/distribution/config.yml
COPY --from=registry-build /registry-binary /bin/registry

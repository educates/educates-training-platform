package registry

import "strings"

// FallbackImage is the image the local image registry and every registry
// mirror run when the CLI's own registry image would come from the local
// image registry, which can't serve the image it runs itself. The host
// images scan reads it from here, and the educates-upgrade-host-images
// skill moves it.
const FallbackImage = "ghcr.io/educates/educates-docker-registry:4.0.0-alpha.15@sha256:df28fc161aa5cfea077c3d04169864e0d02b9542a3b9ee33553e6f5b4867749b"

// localRegistryHost is the local image registry as image references on
// the Docker host name it.
const localRegistryHost = "localhost:5001"

// Image returns the image the local image registry and every registry
// mirror run, from the CLI's compiled-in image repository and version: the
// educates-docker-registry image the same release publishes, so that the
// CLI runs the registry build workshop sessions run. A CLI built against
// the local image registry, or without either value, runs FallbackImage.
func Image(imageRepository, version string) string {
	host, _, _ := strings.Cut(imageRepository, "/")
	if imageRepository == "" || version == "" || host == localRegistryHost {
		return FallbackImage
	}

	return imageRepository + "/educates-docker-registry:" + version
}

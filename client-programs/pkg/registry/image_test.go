package registry

import "testing"

func TestImage(t *testing.T) {
	cases := []struct {
		name            string
		imageRepository string
		version         string
		want            string
	}{
		{name: "release", imageRepository: "ghcr.io/educates", version: "4.0.0", want: "ghcr.io/educates/educates-docker-registry:4.0.0"},
		{name: "pre-release", imageRepository: "ghcr.io/educates", version: "4.0.0-alpha.15", want: "ghcr.io/educates/educates-docker-registry:4.0.0-alpha.15"},
		{name: "development build published to a fork", imageRepository: "ghcr.io/someone", version: "sha-1a2b3c4", want: "ghcr.io/someone/educates-docker-registry:sha-1a2b3c4"},
		{name: "development build against the local registry", imageRepository: "localhost:5001", version: "latest", want: FallbackImage},
		{name: "path under the local registry", imageRepository: "localhost:5001/educates", version: "4.0.0", want: FallbackImage},
		{name: "another registry on port 5001", imageRepository: "registry.example.com:5001", version: "4.0.0", want: "registry.example.com:5001/educates-docker-registry:4.0.0"},
		{name: "no image repository", version: "4.0.0", want: FallbackImage},
		{name: "no version", imageRepository: "ghcr.io/educates", want: FallbackImage},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := Image(tc.imageRepository, tc.version); got != tc.want {
				t.Errorf("Image(%q, %q) = %q, want %q", tc.imageRepository, tc.version, got, tc.want)
			}
		})
	}
}

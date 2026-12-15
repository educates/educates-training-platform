package config

import (
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"

	"gopkg.in/yaml.v2"

	"github.com/educates/educates-training-platform/client-programs/pkg/config/v1alpha1"
)

func TestLoad_EmptyLocalConfig_AppliesDefaults(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "local-empty.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	local, ok := cfg.(*v1alpha1.EducatesLocalConfig)
	if !ok {
		t.Fatalf("expected *EducatesLocalConfig, got %T", cfg)
	}

	if local.ClusterAdmin == nil || *local.ClusterAdmin != false {
		t.Errorf("ClusterAdmin = %v, want false", local.ClusterAdmin)
	}
	if local.LookupService == nil || *local.LookupService != true {
		t.Errorf("LookupService = %v, want true", local.LookupService)
	}
	if local.ImagePrePuller.Enabled == nil || *local.ImagePrePuller.Enabled != true {
		t.Errorf("ImagePrePuller.Enabled = %v, want true", local.ImagePrePuller.Enabled)
	}
	if local.ImagePrePuller.IncludeDefaultImages != nil {
		t.Errorf("ImagePrePuller.IncludeDefaultImages = %v, want unset", *local.ImagePrePuller.IncludeDefaultImages)
	}
	if got, want := local.Operator.LogLevel, "info"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
}

func TestLoad_FullLocalConfig_RoundTripsAllFields(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "local-full.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	local := cfg.(*v1alpha1.EducatesLocalConfig)

	if got, want := local.Cluster.ApiServer.Port, 6443; got != want {
		t.Errorf("ApiServer.Port = %d, want %d", got, want)
	}
	if got, want := len(local.Cluster.VolumeMounts), 1; got != want {
		t.Fatalf("VolumeMounts len = %d, want %d", got, want)
	}
	if got, want := local.Cluster.VolumeMounts[0].HostPath, "/tmp/data"; got != want {
		t.Errorf("VolumeMounts[0].HostPath = %q, want %q", got, want)
	}
	if local.ClusterAdmin == nil || *local.ClusterAdmin != true {
		t.Errorf("ClusterAdmin = %v, want true (explicit override)", local.ClusterAdmin)
	}
	if got, want := local.Operator.LogLevel, "debug"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
	if got, want := local.Ingress.Domain, "workshop.test"; got != want {
		t.Errorf("Ingress.Domain = %q, want %q", got, want)
	}
	if got, want := len(local.Resolver.ExtraDomains), 2; got != want {
		t.Errorf("ExtraDomains len = %d, want %d", got, want)
	}
	if got, want := local.WebsiteStyling.DefaultTheme, "my-theme-data"; got != want {
		t.Errorf("WebsiteStyling.DefaultTheme = %q, want %q", got, want)
	}
	assertImagePrePuller(t, local.ImagePrePuller, false, false, []v1alpha1.PrePulledImage{
		{Name: "jdk21-environment"},
		{Image: "ghcr.io/educates/example:1.0"},
	})
}

// assertImagePrePuller checks an imagePrePuller block whose enabled and
// includeDefaultImages are both set.
func assertImagePrePuller(t *testing.T, got v1alpha1.ImagePrePullerConfig, enabled, includeDefaultImages bool, images []v1alpha1.PrePulledImage) {
	t.Helper()
	if got.Enabled == nil || *got.Enabled != enabled {
		t.Errorf("ImagePrePuller.Enabled = %v, want %v", got.Enabled, enabled)
	}
	if got.IncludeDefaultImages == nil || *got.IncludeDefaultImages != includeDefaultImages {
		t.Errorf("ImagePrePuller.IncludeDefaultImages = %v, want %v", got.IncludeDefaultImages, includeDefaultImages)
	}
	if !reflect.DeepEqual(got.Images, images) {
		t.Errorf("ImagePrePuller.Images = %+v, want %+v", got.Images, images)
	}
}

func TestLoad_LocalMultinodeConfig_ParsesNodes(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "local-multinode.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	local := cfg.(*v1alpha1.EducatesLocalConfig)

	nodes := local.Cluster.Nodes
	if got, want := len(nodes), 3; got != want {
		t.Fatalf("Cluster.Nodes len = %d, want %d", got, want)
	}

	if got, want := nodes[0].Role, "control-plane"; got != want {
		t.Errorf("nodes[0].Role = %q, want %q", got, want)
	}
	if got, want := nodes[0].Labels["tier"], "control"; got != want {
		t.Errorf("nodes[0].Labels[tier] = %q, want %q", got, want)
	}

	if got, want := nodes[1].Role, "worker"; got != want {
		t.Errorf("nodes[1].Role = %q, want %q", got, want)
	}
	if got, want := nodes[1].Labels["disktype"], "ssd"; got != want {
		t.Errorf("nodes[1].Labels[disktype] = %q, want %q", got, want)
	}

	if got, want := len(nodes[2].Taints), 1; got != want {
		t.Fatalf("nodes[2].Taints len = %d, want %d", got, want)
	}
	if taint := nodes[2].Taints[0]; taint.Key != "dedicated" || taint.Value != "gpu" || taint.Effect != "NoSchedule" {
		t.Errorf("nodes[2].Taints[0] = %+v, want {dedicated gpu NoSchedule}", taint)
	}
}

// fullExternalAccountBinding is what the full GKE and EKS fixtures set as
// acme.externalAccountBinding.
var fullExternalAccountBinding = &v1alpha1.ACMEExternalAccountBinding{
	KeyID: "example-key-id",
	KeySecretRef: v1alpha1.SecretKeyRef{
		Name:      "acme-eab",
		Namespace: "acme-credentials",
		Key:       "hmac",
	},
}

func TestLoad_FullGKEConfig_RoundTripsAllFields(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "gke-full.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	gke, ok := cfg.(*v1alpha1.EducatesGKEConfig)
	if !ok {
		t.Fatalf("expected *EducatesGKEConfig, got %T", cfg)
	}

	if got, want := gke.GCP.Project, "my-gcp-project"; got != want {
		t.Errorf("GCP.Project = %q, want %q", got, want)
	}
	// Explicit service accounts must survive WithDefaults (no
	// project-derived overwrite).
	if got, want := gke.GCP.CertManagerServiceAccount, "custom-cert-manager@my-gcp-project.iam.gserviceaccount.com"; got != want {
		t.Errorf("GCP.CertManagerServiceAccount = %q, want %q", got, want)
	}
	if got, want := gke.GCP.ExternalDNSServiceAccount, "custom-external-dns@my-gcp-project.iam.gserviceaccount.com"; got != want {
		t.Errorf("GCP.ExternalDNSServiceAccount = %q, want %q", got, want)
	}
	if got, want := gke.Domain, "academy-01.google.educates.dev"; got != want {
		t.Errorf("Domain = %q, want %q", got, want)
	}
	if got, want := gke.ACME.Email, "ops@example.com"; got != want {
		t.Errorf("ACME.Email = %q, want %q", got, want)
	}
	if got, want := gke.ACME.Server, "https://acme-staging-v02.api.letsencrypt.org/directory"; got != want {
		t.Errorf("ACME.Server = %q, want %q", got, want)
	}
	if got, want := gke.ACME.ExternalAccountBinding, fullExternalAccountBinding; !reflect.DeepEqual(got, want) {
		t.Errorf("ACME.ExternalAccountBinding = %+v, want %+v", got, want)
	}
	if !gke.ExternalTLSTermination {
		t.Errorf("ExternalTLSTermination = false, want true")
	}
	// Explicit toggles must override the kind defaults
	// (clusterAdmin=false, lookupService=true, imagePrePuller.enabled=true).
	if gke.ClusterAdmin == nil || *gke.ClusterAdmin != true {
		t.Errorf("ClusterAdmin = %v, want true (explicit override)", gke.ClusterAdmin)
	}
	if gke.LookupService == nil || *gke.LookupService != false {
		t.Errorf("LookupService = %v, want false (explicit override)", gke.LookupService)
	}
	assertImagePrePuller(t, gke.ImagePrePuller, false, false, []v1alpha1.PrePulledImage{
		{Name: "jdk21-environment"},
		{Image: "ghcr.io/example/custom-environment:1.0"},
	})
	if got, want := gke.WebsiteStyling.DefaultTheme, "my-theme-data"; got != want {
		t.Errorf("WebsiteStyling.DefaultTheme = %q, want %q", got, want)
	}
	if got, want := len(gke.WebsiteStyling.ThemeDataRefs), 1; got != want {
		t.Fatalf("ThemeDataRefs len = %d, want %d", got, want)
	}
	if got, want := gke.WebsiteStyling.ThemeDataRefs[0].Namespace, "educates"; got != want {
		t.Errorf("ThemeDataRefs[0].Namespace = %q, want %q", got, want)
	}
	if got, want := len(gke.ImageRegistry.PullSecrets), 1; got != want {
		t.Errorf("ImagePullSecretNames len = %d, want %d", got, want)
	}
	if got, want := len(gke.ImageVersions), 1; got != want {
		t.Fatalf("ImageVersions len = %d, want %d", got, want)
	}
	if got, want := gke.ImageVersions[0].Image, "ghcr.io/educates/base-environment:4.0.0"; got != want {
		t.Errorf("ImageVersions[0].Image = %q, want %q", got, want)
	}
	if got, want := gke.Operator.Image.PullPolicy, "IfNotPresent"; got != want {
		t.Errorf("Operator.Image.PullPolicy = %q, want %q", got, want)
	}
	if got, want := len(gke.Operator.ImagePullSecrets), 1; got != want {
		t.Errorf("Operator.ImagePullSecrets len = %d, want %d", got, want)
	}
	if got, want := gke.Operator.LogLevel, "debug"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
}

func TestLoad_FullEKSConfig_RoundTripsAllFields(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "eks-full.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	eks, ok := cfg.(*v1alpha1.EducatesEKSConfig)
	if !ok {
		t.Fatalf("expected *EducatesEKSConfig, got %T", cfg)
	}

	if got, want := eks.AWS.AccountId, "123456789012"; got != want {
		t.Errorf("AWS.AccountId = %q, want %q", got, want)
	}
	if got, want := eks.AWS.Region, "us-east-1"; got != want {
		t.Errorf("AWS.Region = %q, want %q", got, want)
	}
	if got, want := eks.AWS.Route53HostedZoneId, "Z0123456789ABCDEF"; got != want {
		t.Errorf("AWS.Route53HostedZoneId = %q, want %q", got, want)
	}
	// Explicit role ARNs must survive WithDefaults (no account-derived
	// overwrite).
	if got, want := eks.AWS.CertManagerRoleARN, "arn:aws:iam::123456789012:role/custom-cert-manager"; got != want {
		t.Errorf("AWS.CertManagerRoleARN = %q, want %q", got, want)
	}
	if got, want := eks.AWS.ExternalDNSRoleARN, "arn:aws:iam::123456789012:role/custom-external-dns"; got != want {
		t.Errorf("AWS.ExternalDNSRoleARN = %q, want %q", got, want)
	}
	if got, want := eks.Domain, "academy-01.workshops.example.com"; got != want {
		t.Errorf("Domain = %q, want %q", got, want)
	}
	if got, want := eks.ACME.Server, "https://acme-staging-v02.api.letsencrypt.org/directory"; got != want {
		t.Errorf("ACME.Server = %q, want %q", got, want)
	}
	if got, want := eks.ACME.ExternalAccountBinding, fullExternalAccountBinding; !reflect.DeepEqual(got, want) {
		t.Errorf("ACME.ExternalAccountBinding = %+v, want %+v", got, want)
	}
	if !eks.ExternalTLSTermination {
		t.Errorf("ExternalTLSTermination = false, want true")
	}
	if eks.ClusterAdmin == nil || *eks.ClusterAdmin != true {
		t.Errorf("ClusterAdmin = %v, want true (explicit override)", eks.ClusterAdmin)
	}
	if eks.LookupService == nil || *eks.LookupService != false {
		t.Errorf("LookupService = %v, want false (explicit override)", eks.LookupService)
	}
	assertImagePrePuller(t, eks.ImagePrePuller, false, false, []v1alpha1.PrePulledImage{
		{Name: "jdk21-environment"},
		{Image: "ghcr.io/example/custom-environment:1.0"},
	})
	if got, want := eks.WebsiteStyling.DefaultTheme, "my-theme-data"; got != want {
		t.Errorf("WebsiteStyling.DefaultTheme = %q, want %q", got, want)
	}
	if got, want := len(eks.ImageRegistry.PullSecrets), 1; got != want {
		t.Errorf("ImagePullSecretNames len = %d, want %d", got, want)
	}
	if got, want := len(eks.ImageVersions), 1; got != want {
		t.Errorf("ImageVersions len = %d, want %d", got, want)
	}
	if got, want := eks.Operator.Image.PullPolicy, "IfNotPresent"; got != want {
		t.Errorf("Operator.Image.PullPolicy = %q, want %q", got, want)
	}
	if got, want := eks.Operator.LogLevel, "debug"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
}

func TestLoad_FullInlineConfig_RoundTripsAllFields(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "inline-full.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	inline, ok := cfg.(*v1alpha1.EducatesInlineConfig)
	if !ok {
		t.Fatalf("expected *EducatesInlineConfig, got %T", cfg)
	}

	if got, want := inline.Domain, "workshops.example.com"; got != want {
		t.Errorf("Domain = %q, want %q", got, want)
	}
	if got, want := inline.IngressClassName, "openshift-default"; got != want {
		t.Errorf("IngressClassName = %q, want %q", got, want)
	}
	if got, want := inline.WildcardCertificateSecret, "educates-wildcard-tls"; got != want {
		t.Errorf("WildcardCertificateSecret = %q, want %q", got, want)
	}
	if got, want := inline.CACertificateSecret, "educates-wildcard-ca"; got != want {
		t.Errorf("CACertificateSecret = %q, want %q", got, want)
	}
	if got, want := inline.ClusterIssuerName, "corp-ca-issuer"; got != want {
		t.Errorf("ClusterIssuerName = %q, want %q", got, want)
	}
	if got, want := inline.ImageRegistry.Prefix, "registry.internal.example.com/educates"; got != want {
		t.Errorf("ImageRegistry.Prefix = %q, want %q", got, want)
	}
	if got, want := len(inline.ImageRegistry.PullSecrets), 2; got != want {
		t.Errorf("ImageRegistry.PullSecrets len = %d, want %d", got, want)
	}
	// Explicit engines must override the Kyverno/Kyverno defaults.
	if got, want := inline.PolicyEnforcement.ClusterEngine, "PodSecurityStandards"; got != want {
		t.Errorf("PolicyEnforcement.ClusterEngine = %q, want %q", got, want)
	}
	if got, want := inline.PolicyEnforcement.WorkshopEngine, "None"; got != want {
		t.Errorf("PolicyEnforcement.WorkshopEngine = %q, want %q", got, want)
	}
	if !inline.ExternalTLSTermination {
		t.Errorf("ExternalTLSTermination = false, want true")
	}
	if inline.ClusterAdmin == nil || *inline.ClusterAdmin != true {
		t.Errorf("ClusterAdmin = %v, want true (explicit override)", inline.ClusterAdmin)
	}
	if inline.LookupService == nil || *inline.LookupService != false {
		t.Errorf("LookupService = %v, want false (explicit override)", inline.LookupService)
	}
	assertImagePrePuller(t, inline.ImagePrePuller, false, false, []v1alpha1.PrePulledImage{
		{Name: "jdk21-environment"},
		{Image: "ghcr.io/example/custom-environment:1.0"},
	})
	if got, want := inline.WebsiteStyling.DefaultTheme, "my-theme-data"; got != want {
		t.Errorf("WebsiteStyling.DefaultTheme = %q, want %q", got, want)
	}
	if got, want := len(inline.ImageVersions), 1; got != want {
		t.Errorf("ImageVersions len = %d, want %d", got, want)
	}
	if got, want := inline.Operator.Image.PullPolicy, "IfNotPresent"; got != want {
		t.Errorf("Operator.Image.PullPolicy = %q, want %q", got, want)
	}
	if got, want := inline.Operator.LogLevel, "debug"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
}

func TestLoad_Errors(t *testing.T) {
	cases := []struct {
		name     string
		file     string
		contains string
	}{
		{"unknown-field", "local-unknown-field.yaml", "bogusField"},
		{"bad-enum", "local-bad-loglevel.yaml", "logLevel"},
		{"wrong-apiVersion", "wrong-apiversion.yaml", "unsupported apiVersion"},
		{"unknown-kind", "unknown-kind.yaml", "unknown kind"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := Load(filepath.Join("testdata", tc.file))
			if err == nil {
				t.Fatalf("Load: expected error, got nil")
			}
			if !strings.Contains(err.Error(), tc.contains) {
				t.Errorf("error %q does not contain %q", err.Error(), tc.contains)
			}
		})
	}
}

// narrowKindFixtures are a minimal valid file of each narrow kind, to which
// a test appends the fields it exercises.
var narrowKindFixtures = []string{"local-empty.yaml", "gke-minimal.yaml", "eks-minimal.yaml", "inline-minimal.yaml"}

// withYAML returns the fixture's contents with extra appended.
func withYAML(t *testing.T, fixture, extra string) []byte {
	t.Helper()
	base, err := os.ReadFile(filepath.Join("testdata", fixture))
	if err != nil {
		t.Fatal(err)
	}
	return append(append(base, '\n'), extra...)
}

// A file holding the boolean form of imagePrePuller fails to load with an
// error naming the object form to write in its place.
func TestLoad_ImagePrePullerBooleanForm_NamesObjectForm(t *testing.T) {
	for _, fixture := range narrowKindFixtures {
		for _, value := range []string{"true", "false"} {
			t.Run(fixture+"/"+value, func(t *testing.T) {
				_, err := LoadBytes(withYAML(t, fixture, "imagePrePuller: "+value+"\n"), fixture)
				if err == nil {
					t.Fatal("LoadBytes: expected error, got nil")
				}
				for _, want := range []string{"imagePrePuller.enabled", "imagePrePuller: {enabled: " + value + "}"} {
					if !strings.Contains(err.Error(), want) {
						t.Errorf("error %q does not contain %q", err, want)
					}
				}
				if strings.Contains(err.Error(), "Invalid type") {
					t.Errorf("error %q still reports only the type mismatch", err)
				}
			})
		}
	}
}

// An imagePrePuller.images entry giving both or neither of name and image
// fails to load, the error naming the entry and the rule it breaks.
func TestLoad_ImagePrePullerEntryNotExactlyOne_Rejected(t *testing.T) {
	cases := []struct {
		name  string
		entry string
	}{
		{"both", "{name: jdk21-environment, image: ghcr.io/example/custom:1.0}"},
		{"neither", "{}"},
	}
	for _, fixture := range narrowKindFixtures {
		for _, tc := range cases {
			t.Run(fixture+"/"+tc.name, func(t *testing.T) {
				extra := "imagePrePuller:\n  images:\n    - name: base-environment\n    - " + tc.entry + "\n"
				_, err := LoadBytes(withYAML(t, fixture, extra), fixture)
				if err == nil {
					t.Fatal("LoadBytes: expected error, got nil")
				}
				want := "imagePrePuller.images.1: must set exactly one of name and image"
				if !strings.Contains(err.Error(), want) {
					t.Errorf("error %q does not contain %q", err, want)
				}
				for _, noise := range []string{"oneOf", "is required"} {
					if strings.Contains(err.Error(), noise) {
						t.Errorf("error %q still carries the schema's own report %q", err, noise)
					}
				}
			})
		}
	}
}

// An imagePrePuller switched on, explicitly or by the kinds' default, with
// includeDefaultImages false and no images fails to load. Switched off, or
// with something to pull, the same fields load.
func TestLoad_ImagePrePullerNothingToPull_Rejected(t *testing.T) {
	cases := []struct {
		name     string
		block    string
		rejected bool
	}{
		{"enabled by default", "{includeDefaultImages: false}", true},
		{"enabled", "{enabled: true, includeDefaultImages: false}", true},
		{"empty images", "{enabled: true, includeDefaultImages: false, images: []}", true},
		{"switched off", "{enabled: false, includeDefaultImages: false}", false},
		{"empty block", "{}", false},
		{"an image listed", "{includeDefaultImages: false, images: [{name: jdk21-environment}]}", false},
	}
	for _, fixture := range narrowKindFixtures {
		for _, tc := range cases {
			t.Run(fixture+"/"+tc.name, func(t *testing.T) {
				_, err := LoadBytes(withYAML(t, fixture, "imagePrePuller: "+tc.block+"\n"), fixture)
				if !tc.rejected {
					if err != nil {
						t.Fatalf("LoadBytes: %v", err)
					}
					return
				}
				if err == nil {
					t.Fatal("LoadBytes: expected error, got nil")
				}
				want := "imagePrePuller: with enabled true, its default, and includeDefaultImages false, images must list at least one entry"
				if !strings.Contains(err.Error(), want) {
					t.Errorf("error %q does not contain %q", err, want)
				}
				for _, noise := range []string{`"then"`, "is required", "at least 1 items"} {
					if strings.Contains(err.Error(), noise) {
						t.Errorf("error %q still carries the schema's own report %q", err, noise)
					}
				}
			})
		}
	}
}

// withoutFields returns the fixture's contents with the named top-level
// fields left out.
func withoutFields(t *testing.T, fixture string, fields ...string) []byte {
	t.Helper()
	base, err := os.ReadFile(filepath.Join("testdata", fixture))
	if err != nil {
		t.Fatal(err)
	}
	var doc yaml.MapSlice
	if err := yaml.Unmarshal(base, &doc); err != nil {
		t.Fatal(err)
	}
	var kept yaml.MapSlice
	for _, item := range doc {
		if !slices.Contains(fields, item.Key.(string)) {
			kept = append(kept, item)
		}
	}
	out, err := yaml.Marshal(kept)
	if err != nil {
		t.Fatal(err)
	}
	return out
}

// A file of a kind whose certificate source is required unless
// externalTLSTermination is true fails to load without it, with one line
// naming the source and the rule in place of the schema's own reports.
func TestLoad_CertificateSourceMissing_NamesRule(t *testing.T) {
	cases := []struct {
		fixture string
		source  string
		want    string
	}{
		{"gke-minimal.yaml", "acme", "acme: required unless externalTLSTermination is true; it holds the ACME issuer settings for the wildcard certificate"},
		{"eks-minimal.yaml", "acme", "acme: required unless externalTLSTermination is true; it holds the ACME issuer settings for the wildcard certificate"},
		{"inline-minimal.yaml", "wildcardCertificateSecret", "wildcardCertificateSecret: required unless externalTLSTermination is true; it names the kubernetes.io/tls Secret in the operator namespace holding the wildcard certificate"},
	}
	for _, tc := range cases {
		t.Run(tc.fixture, func(t *testing.T) {
			_, err := LoadBytes(withoutFields(t, tc.fixture, tc.source), tc.fixture)
			if err == nil {
				t.Fatal("LoadBytes: expected error, got nil")
			}
			want := tc.fixture + ": schema validation failed:\n  - " + tc.want
			if err.Error() != want {
				t.Errorf("error = %q, want %q", err, want)
			}
		})
	}
}

// A file missing acme and failing for another reason as well reports both,
// the acme line in place of the schema's own reports for it.
func TestLoad_ACMEMissingWithAnotherError_ReportsBoth(t *testing.T) {
	_, err := LoadBytes(withoutFields(t, "gke-minimal.yaml", "acme", "domain"), "gke-minimal.yaml")
	if err == nil {
		t.Fatal("LoadBytes: expected error, got nil")
	}
	for _, want := range []string{
		"  - acme: required unless externalTLSTermination is true; it holds the ACME issuer settings for the wildcard certificate",
		"  - (root): domain is required",
	} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q does not contain %q", err, want)
		}
	}
	for _, noise := range []string{`"then"`, "allOf", "acme is required"} {
		if strings.Contains(err.Error(), noise) {
			t.Errorf("error %q still carries the schema's own report %q", err, noise)
		}
	}
}

// A file asserting externalTLSTermination loads without the certificate
// source its kind otherwise requires.
func TestLoad_ExternalTLSTerminationWithoutCertificateSource_Loads(t *testing.T) {
	cases := []struct {
		fixture string
		source  string
	}{
		{"gke-minimal.yaml", "acme"},
		{"eks-minimal.yaml", "acme"},
		{"inline-minimal.yaml", "wildcardCertificateSecret"},
	}
	for _, tc := range cases {
		t.Run(tc.fixture, func(t *testing.T) {
			data := append(withoutFields(t, tc.fixture, tc.source), "externalTLSTermination: true\n"...)
			if _, err := LoadBytes(data, tc.fixture); err != nil {
				t.Fatalf("LoadBytes: %v", err)
			}
		})
	}
}

// An external account binding needs both the key ID and the Secret holding
// the HMAC key, as the CRD it maps to does.
func TestLoad_ExternalAccountBindingIncomplete_Rejected(t *testing.T) {
	cases := []struct {
		name, binding, want string
	}{
		{"without the key ID", "{keySecretRef: {name: acme-eab}}", "keyID"},
		{"without the Secret", "{keyID: example-key-id}", "keySecretRef"},
		{"without the Secret's name", "{keyID: example-key-id, keySecretRef: {key: hmac}}", "name"},
		{"with the HMAC key inline", "{keyID: example-key-id, keySecretRef: {name: acme-eab}, hmacKey: abc}", "hmacKey"},
	}
	for _, fixture := range []string{"gke-minimal.yaml", "eks-minimal.yaml"} {
		for _, tc := range cases {
			t.Run(fixture+"/"+tc.name, func(t *testing.T) {
				config := string(withoutFields(t, fixture, "acme")) +
					"acme:\n  email: ops@example.com\n  externalAccountBinding: " + tc.binding + "\n"
				_, err := LoadBytes([]byte(config), fixture)
				if err == nil {
					t.Fatal("LoadBytes: expected error, got nil")
				}
				if !strings.Contains(err.Error(), "acme.externalAccountBinding") || !strings.Contains(err.Error(), tc.want) {
					t.Errorf("error %q does not name acme.externalAccountBinding and %q", err, tc.want)
				}
			})
		}
	}
}

func TestLoad_MissingFile(t *testing.T) {
	_, err := Load(filepath.Join("testdata", "does-not-exist.yaml"))
	if err == nil {
		t.Fatal("Load: expected error for missing file")
	}
}

func TestLoadLocal_RejectsNonLocalKind(t *testing.T) {
	_, err := LoadLocal(filepath.Join("testdata", "escape-minimal.yaml"))
	if err == nil {
		t.Fatal("LoadLocal: expected error for EducatesConfig kind")
	}
	if !strings.Contains(err.Error(), "expected kind") {
		t.Errorf("error %q does not mention expected kind", err.Error())
	}
}

func TestLoad_EducatesConfig_Minimal(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "escape-minimal.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	esc, ok := cfg.(*v1alpha1.EducatesConfig)
	if !ok {
		t.Fatalf("expected *EducatesConfig, got %T", cfg)
	}
	if esc.Target != nil {
		t.Errorf("Target = %+v, want nil", esc.Target)
	}
}

func TestLoad_EducatesConfig_WithTarget(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "escape-with-target.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	esc := cfg.(*v1alpha1.EducatesConfig)
	if esc.Target == nil {
		t.Fatal("Target = nil, want populated")
	}
	if got, want := esc.Target.Provider, "kind"; got != want {
		t.Errorf("Target.Provider = %q, want %q", got, want)
	}
	if got, want := esc.Operator.LogLevel, "debug"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q (no defaulting for escape kind)", got, want)
	}
	if esc.SecretsManager == nil {
		t.Errorf("SecretsManager = nil, want empty map")
	}
}

func TestLoad_EducatesInlineConfig_Minimal(t *testing.T) {
	cfg, err := Load(filepath.Join("testdata", "inline-minimal.yaml"))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	inline, ok := cfg.(*v1alpha1.EducatesInlineConfig)
	if !ok {
		t.Fatalf("expected *EducatesInlineConfig, got %T", cfg)
	}
	if got, want := inline.Domain, "workshop.test"; got != want {
		t.Errorf("Domain = %q, want %q", got, want)
	}
	// Defaults applied.
	if got, want := inline.Operator.LogLevel, "info"; got != want {
		t.Errorf("Operator.LogLevel = %q, want %q", got, want)
	}
	if got, want := inline.PolicyEnforcement.ClusterEngine, "Kyverno"; got != want {
		t.Errorf("PolicyEnforcement.ClusterEngine default = %q, want %q", got, want)
	}
}

func TestLoad_EducatesInlineConfig_MissingRequired(t *testing.T) {
	cfg := []byte("apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesInlineConfig\n")
	_, err := LoadBytes(cfg, "test")
	if err == nil {
		t.Fatal("expected error for missing required fields")
	}
	// Schema should call out one of the required fields.
	for _, want := range []string{"domain", "ingressClassName", "wildcardCertificateSecret"} {
		if strings.Contains(err.Error(), want) {
			return
		}
	}
	t.Errorf("error %q does not mention any required Inline field", err)
}

func TestLoad_EducatesConfig_BogusEnvelopeField(t *testing.T) {
	_, err := Load(filepath.Join("testdata", "escape-bogus-envelope-field.yaml"))
	if err == nil {
		t.Fatal("Load: expected error for unknown envelope field")
	}
	if !strings.Contains(err.Error(), "bogus") {
		t.Errorf("error %q does not mention bogus field", err.Error())
	}
}

// A config outside the data home that still declares registry mirrors in
// its cluster block fails to load with an error saying they are declared
// in mirrors.yaml in the data home now, and showing the local mirror
// deploy command that records each there, without its password, in place
// of the schema's generic error.
func TestLoad_ClusterRegistryMirrors_SayTheyMovedToMirrorsYAML(t *testing.T) {
	dataHome := t.TempDir()
	t.Setenv("EDUCATES_CLI_DATA_HOME", dataHome)
	const mirrors = "- mirror: docker.io\n  url: registry-1.docker.io\n  username: alice\n  password: secret\n- mirror: ghcr.io\n"
	cases := []struct {
		name  string
		body  string
		field string
	}{
		{
			name: "an EducatesLocalConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesLocalConfig\n" +
				"cluster:\n  listenAddress: 10.10.10.1\n  registryMirrors:\n" + indent(mirrors, "  "),
			field: "cluster.registryMirrors",
		},
		{
			name: "an EducatesConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesConfig\n" +
				"target:\n  provider: kind\n  cluster:\n    listenAddress: 10.10.10.1\n    registryMirrors:\n" + indent(mirrors, "    "),
			field: "target.cluster.registryMirrors",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := LoadBytes([]byte(tc.body), "config.yaml")
			if err == nil {
				t.Fatal("LoadBytes: expected error, got nil")
			}
			for _, want := range []string{"config.yaml: ", tc.field + " was removed",
				filepath.Join(dataHome, "mirrors.yaml"), "every local cluster",
				"\n  educates local mirror deploy docker.io --url registry-1.docker.io --username alice\n",
				"\n  educates local mirror deploy ghcr.io\n",
				"--password", "remove " + tc.field} {
				if !strings.Contains(err.Error(), want) {
					t.Errorf("error %q does not contain %q", err, want)
				}
			}
			if strings.Contains(err.Error(), "secret") {
				t.Errorf("error %q gives a mirror's password", err)
			}
			if strings.Contains(err.Error(), "schema validation") {
				t.Errorf("error %q still reports the schema's generic error", err)
			}
		})
	}
}

// A config outside the data home that still declares a listen address in
// its cluster block fails to load, and is left as it is, with an error
// saying that every local cluster is served on the router address in
// router.yaml in the data home, and showing the command that sets it, in
// place of the schema's generic error, or of the EducatesConfig's loose
// decode dropping the field.
func TestLoad_ClusterListenAddress_SaysItMovedToRouterYAML(t *testing.T) {
	dataHome := t.TempDir()
	t.Setenv("EDUCATES_CLI_DATA_HOME", dataHome)
	cases := []struct {
		name, body, field, command string
	}{
		{
			name: "an EducatesLocalConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesLocalConfig\n" +
				"cluster:\n  listenAddress: 10.10.10.1\n",
			field:   "cluster.listenAddress",
			command: "educates local router update --address 10.10.10.1",
		},
		{
			name: "an EducatesConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesConfig\n" +
				"target:\n  provider: kind\n  cluster:\n    listenAddress: 10.10.10.2\n",
			field:   "target.cluster.listenAddress",
			command: "educates local router update --address 10.10.10.2",
		},
		{
			name: "an address that can't be the router address",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesLocalConfig\n" +
				"cluster:\n  listenAddress: 0.0.0.0\n",
			field:   "cluster.listenAddress",
			command: "educates local router update --address <ip>",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "config.yaml")
			must(t, os.WriteFile(path, []byte(tc.body), 0o644))

			_, err := Load(path)

			if err == nil {
				t.Fatal("Load: expected error, got nil")
			}
			for _, want := range []string{path + ": ", tc.field + " was removed", "every local cluster",
				"router address", filepath.Join(dataHome, "router.yaml"), tc.command, "Remove " + tc.field} {
				if !strings.Contains(err.Error(), want) {
					t.Errorf("error %q does not contain %q", err, want)
				}
			}
			if strings.Contains(err.Error(), "schema validation") {
				t.Errorf("error %q still reports the schema's generic error", err)
			}
			if got := string(readFile(t, path)); got != tc.body {
				t.Errorf("config was rewritten:\n%s", got)
			}
			if _, err := os.Stat(filepath.Join(dataHome, "router.yaml")); !os.IsNotExist(err) {
				t.Errorf("router.yaml was written: %v", err)
			}
		})
	}
}

// indent returns lines, YAML lines each ending in a newline, each with
// prefix in front.
func indent(lines, prefix string) string {
	var b strings.Builder
	for _, line := range strings.SplitAfter(lines, "\n") {
		if line != "" {
			b.WriteString(prefix + line)
		}
	}
	return b.String()
}

// A config that still sets resolver.targetAddress, which was removed,
// fails to load with an error saying what replaces it, in place of the
// schema's generic one.
func TestLoad_ResolverTargetAddress_SaysItWasRemoved(t *testing.T) {
	dataHome := t.TempDir()
	t.Setenv("EDUCATES_CLI_DATA_HOME", dataHome)
	cases := []struct {
		name  string
		body  string
		field string
	}{
		{
			name: "an EducatesLocalConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesLocalConfig\n" +
				"resolver:\n  targetAddress: 10.10.10.1\n  extraDomains:\n  - example.test\n",
			field: "resolver.targetAddress",
		},
		{
			name: "an EducatesConfig",
			body: "apiVersion: cli.educates.dev/v1alpha1\nkind: EducatesConfig\n" +
				"target:\n  provider: kind\n  resolver:\n    targetAddress: 10.10.10.1\n",
			field: "target.resolver.targetAddress",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := LoadBytes([]byte(tc.body), "config.yaml")
			if err == nil {
				t.Fatal("LoadBytes: expected error, got nil")
			}
			for _, want := range []string{"config.yaml: ", tc.field + " was removed",
				"router address in " + filepath.Join(dataHome, "router.yaml"),
				filepath.Join(dataHome, "dnsmasq.d", "*.conf")} {
				if !strings.Contains(err.Error(), want) {
					t.Errorf("error %q does not contain %q", err, want)
				}
			}
			if strings.Contains(err.Error(), "schema validation") {
				t.Errorf("error %q still reports the schema's generic error", err)
			}
		})
	}
}

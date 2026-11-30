Installer Samples
=================

This directory holds sample `EducatesClusterConfig` resources for the three
verified Managed mode scenarios and for Inline mode, with field references
covering the whole supported `v1alpha1` spec. It also holds samples of the three
platform component resources.

Cluster configuration samples
-----------------------------

* `01-local-kind-customca.yaml` - A local kind cluster on a developer machine,
  in Managed mode, with certificates from the bundled cert-manager and a custom
  CA, no DNS management and the bundled Kyverno for policy enforcement.
* `02-gke-clouddns-acme.yaml` - GKE in production with Workload Identity, in
  Managed mode, with certificates from the bundled cert-manager by ACME DNS01 on
  CloudDNS, DNS records from the bundled external-dns on CloudDNS and the
  bundled Kyverno for policy enforcement.
* `03-eks-route53-acme.yaml` - EKS in production with IRSA, in Managed mode,
  with certificates from the bundled cert-manager by ACME DNS01 on Route53, DNS
  records from the bundled external-dns on Route53 and the bundled Kyverno for
  policy enforcement.
* `04-openshift-inline.yaml` - OpenShift, or another cluster whose cluster
  services you bring yourself, in Inline mode, with certificates from an
  existing wildcard TLS secret, DNS managed by the cluster and OpenShift
  security context constraints for policy enforcement.
* `05-managed-full.yaml` - A field reference with every supported Managed mode
  field in one resource, using GKE values, with certificates from the bundled
  cert-manager by ACME DNS01 on CloudDNS, DNS records from the bundled
  external-dns on CloudDNS and the bundled Kyverno for policy enforcement.
* `06-inline-full.yaml` - A field reference with every Inline mode field in one
  resource, for a generic cluster that runs its own NGINX ingress controller and
  cert-manager. Certificates come from an existing wildcard TLS secret, CA
  secret and cluster issuer, DNS is managed by the cluster and an existing
  Kyverno enforces policy.

The `-full` samples are field references, not starting points. Each populates
every field the `v1alpha1` operator supports, and lists in its comment header
the fields that are reserved but rejected. For a real install, start from one of
the scenario samples and add only what you need.

Platform component samples
--------------------------

* `secretsmanager.yaml` - A `SecretsManager`, which installs the
  secrets-manager.
* `lookupservice.yaml` - A `LookupService`, which installs the lookup service on
  a host name made of its prefix and the cluster's ingress domain.
* `sessionmanager.yaml` - A `SessionManager`, which installs the
  session-manager.
* `secretsmanager-full.yaml` - A `SecretsManager` field reference, with every
  spec field populated.
* `lookupservice-full.yaml` - A `LookupService` field reference, with every spec
  field populated.
* `sessionmanager-full.yaml` - A `SessionManager` field reference, with every
  supported spec field populated and the rejected `defaultAccessCredentials` and
  `registryMirrors` blocks kept as comments.

The platform component resources are applied once the `EducatesClusterConfig` is
ready. The lookup service and the session manager also wait for the
`SecretsManager` to be ready before they install.

Applying the samples
--------------------

To install the operator and apply the samples in order, run from the root of the
repository:

```
helm install educates-installer ./installer/charts/educates-installer \
  --namespace educates-installer --create-namespace
kubectl apply -f installer/samples/<scenario>.yaml
kubectl apply -f installer/samples/secretsmanager.yaml
kubectl apply -f installer/samples/lookupservice.yaml
kubectl apply -f installer/samples/sessionmanager.yaml
```

where `<scenario>` is the scenario sample you chose. You can leave out the
`LookupService` if you do not need the lookup service. The comment header of
each file lists its prerequisites, such as the secrets to create and the IAM or
Workload Identity bindings to set up before it is applied.

Deleting the samples
--------------------

To delete the resources, delete them in the reverse order by running:

```
kubectl delete sessionmanager cluster
kubectl delete lookupservice cluster
kubectl delete secretsmanager cluster
kubectl delete educatesclusterconfig cluster
```

leaving out the `LookupService` if it was not applied.

Note that deleting the `EducatesClusterConfig` first is safe, but it blocks. In
either mode its finalizer refuses to finish while any platform resource still
exists, reporting `Ready=False reason=PlatformCRsPresent` and naming the
resources, and requeues until you remove them.

In Managed mode this keeps the cluster services (cert-manager, contour, kyverno
and external-dns) in place, so that the finalizers of the platform components
can still clean up resources whose CRDs would otherwise already be gone. In both
modes it keeps the secrets the config owns, `educates-ingress-ca` and the image
pull secret copies in `educates`, which the running components use. Deleting in
the reverse order avoids the wait.

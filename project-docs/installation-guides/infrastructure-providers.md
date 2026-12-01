(infrastructure-providers)=
Infrastructure Providers
========================

Educates provides purpose-built configuration kinds for common infrastructure providers, and an Inline mode for clusters whose ingress and certificate management already exist. The provider-specific prerequisites and configuration are described below, and the field-by-field reference is in [configuration settings](configuration-settings).

Installation to Amazon EKS
--------------------------

To install Educates to Amazon EKS, use the `EducatesEKSConfig` configuration kind. The operator installs the Educates training platform together with the cluster services it needs.

Contour is the ingress controller, exposed through a `LoadBalancer` service, and Kyverno enforces cluster and workshop security policies. [cert-manager](https://cert-manager.io/) issues a wildcard certificate from [Let's Encrypt](https://letsencrypt.org) through a Route53 DNS01 challenge, and [external-dns](https://github.com/kubernetes-sigs/external-dns) maintains the wildcard DNS record in your Route53 hosted zone.

You must create the following before you install:

* A Route53 hosted zone containing your wildcard ingress domain.
* Two IAM roles configured for [IAM Roles for Service Accounts (IRSA)](https://docs.aws.amazon.com/eks/latest/userguide/iam-roles-for-service-accounts.html), one for [cert-manager](https://cert-manager.io/docs/configuration/acme/dns01/route53/#eks-iam-role-for-service-accounts-irsa) and one for [external-dns](https://github.com/kubernetes-sigs/external-dns/blob/master/docs/tutorials/aws.md#iam-roles-for-service-accounts), both granting access to the hosted zone. By default the roles are expected to be `arn:aws:iam::{accountId}:role/educates-cert-manager` and `arn:aws:iam::{accountId}:role/educates-external-dns`. If yours are named differently, set `aws.certManagerRoleARN` and `aws.externalDNSRoleARN`.

An example configuration for EKS is:

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesEKSConfig
aws:
  accountId: "123456789012"
  region: eu-west-1
  route53HostedZoneId: Z0123456789ABCDEF
domain: educates.example.com
acme:
  email: admin@example.com
```

To install Educates with this configuration, with the EKS cluster as the current Kubernetes context, run:

```
educates admin platform deploy --config config.yaml
```

Installation to Google GKE
--------------------------

To install Educates to Google GKE, use the `EducatesGKEConfig` configuration kind. The operator installs the same cluster services as for EKS, with certificates and DNS handled through Google CloudDNS and authentication through [Workload Identity](https://cloud.google.com/kubernetes-engine/docs/how-to/workload-identity).

You must create the following before you install:

* A CloudDNS zone containing your wildcard ingress domain.
* Two Google service accounts bound for Workload Identity, one for [cert-manager](https://cert-manager.io/docs/configuration/acme/dns01/google/#gke-workload-identity) and one for [external-dns](https://github.com/kubernetes-sigs/external-dns/blob/master/docs/tutorials/gke.md), both with DNS admin rights on the zone. By default they are expected to be `cert-manager@{project}.iam.gserviceaccount.com` and `external-dns@{project}.iam.gserviceaccount.com`. If yours are named differently, set `gcp.certManagerServiceAccount` and `gcp.externalDNSServiceAccount`.

An example configuration for GKE is:

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesGKEConfig
gcp:
  project: my-gcp-project
domain: educates.example.com
acme:
  email: admin@example.com
```

Installation to local Kind cluster
----------------------------------

For use on a laptop, the recommended way to install Educates is `educates local cluster create`, which creates the Kind cluster and a local image registry, and installs Educates, in one command. See the [quick start guide](quick-start-guide) and [local environment](local-environment). The configuration kind it uses is `EducatesLocalConfig`.

If you want to create the Kind cluster before installing Educates, run `educates local cluster create --cluster-only`, which creates the Kind cluster and the local image registry but does not install Educates. You can then install Educates with `educates admin platform deploy` and an `EducatesLocalConfig` file, as you can on any existing Kind cluster.

Installation to OpenShift
-------------------------

OpenShift clusters come with their own ingress router and security model, so Educates is installed on them in Inline mode, using the `EducatesInlineConfig` configuration kind. You declare the existing ingress class, the secret holding a wildcard TLS certificate and OpenShift's security context constraints as the cluster policy engine:

```yaml
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesInlineConfig
domain: educates.apps.example.com
ingressClassName: openshift-default
wildcardCertificateSecret: wildcard-tls
policyEnforcement:
  clusterEngine: OpenShiftSCC
  workshopEngine: Kyverno
```

Workshop-level policy enforcement still uses Kyverno, which you must install yourself in Inline mode. The operator checks that it is installed, and the installation does not become ready until it is. If you set `workshopEngine` to `None` instead, there is no workshop-level policy enforcement, which is only acceptable for trusted users, as [cluster requirements](cluster-requirements) explains.

Other Kubernetes clusters
-------------------------

Any conformant Kubernetes cluster with an existing ingress controller can be targeted the same way with `EducatesInlineConfig`. You provide the name of the ingress class, the secret holding a wildcard TLS certificate for your domain and your choice of policy engines.

If you want Educates to install the cluster services itself on a fresh, dedicated cluster of a provider not listed here, in Managed mode with choices the other configuration kinds do not offer, use the `EducatesConfig` escape hatch and write the `EducatesClusterConfig` spec directly. See [configuration settings](configuration-settings) and the [sample scenarios](https://github.com/educates/educates-training-platform/tree/develop/installer/samples).

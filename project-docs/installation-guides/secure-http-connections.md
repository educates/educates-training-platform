(secure-http-connections)=
Secure HTTP Connections
=======================

When installing Educates into a Kubernetes cluster, you will need to decide how secure HTTP connections (HTTPS) are handled. Depending on your network environment, the answer can range from straightforward to quite involved. This is especially common in corporate environments where SSL certificates, DNS and proxy infrastructure may be managed by separate operations teams.

The most common scenarios are described below, along with how each maps onto the Educates configuration. For the configuration file syntax, refer to the [configuration settings](configuration-settings) documentation.

Wildcard DNS as a prerequisite
------------------------------

Regardless of which approach you use for handling secure connections, all scenarios require that a wildcard DNS entry be configured for the ingress domain used by Educates. This is typically achieved by creating a wildcard record in your DNS provider, such as a CNAME record, which resolves to whatever sits in front of your Kubernetes cluster, whether that is the cluster's own ingress router, a separate proxy server or a CDN edge network.

For example, if your ingress domain is `workshops.example.com`, you would need a DNS entry for `*.workshops.example.com` that resolves to the appropriate IP address.

When using the GKE or EKS configuration kinds, this DNS configuration is handled for you automatically through `external-dns`. In other environments, you will need to arrange for this DNS entry to be created, which may require coordinating with your network or operations team.

(certificate-providers)=
Certificate providers
---------------------

In Managed mode, the `EducatesClusterConfig` resource always carries a certificates configuration, and how the wildcard certificate comes to exist depends on the provider you select in `ingress.certificates.provider`. The providers are:

* `BundledCertManager` - The operator installs cert-manager, which issues the wildcard certificate through ACME, such as from Let's Encrypt or ZeroSSL, or from a CA you supply.
* `StaticCertificate` - The operator serves a wildcard certificate you already have, and installs no cert-manager.
* `ExternalCertManager` - Reserved for a cert-manager that already runs in your cluster. It is not supported yet.
* `None` - The operator installs no cert-manager and issues no certificate, and the cluster serves plain HTTP.

In Inline mode Educates installs no certificate machinery and uses the certificate you already have.

With every provider other than `None`, TLS is terminated by the cluster's ingress controller, and Educates handles HTTPS natively. With the `None` provider the cluster serves plain HTTP, either for a local insecure install or behind an external proxy that terminates TLS for it.

Certificates from Let's Encrypt
-------------------------------

With the `BundledCertManager` provider and an ACME issuer, the operator installs cert-manager and obtains a wildcard certificate from [Let's Encrypt](https://letsencrypt.org/) using a DNS01 challenge against your cloud DNS zone. This is what the `EducatesGKEConfig` (CloudDNS) and `EducatesEKSConfig` (Route53) configuration kinds configure, and renewal is automatic.

Wildcard certificates require the DNS01 challenge, as Let's Encrypt does not issue wildcards through HTTP01. This is why these scenarios need DNS provider credentials, through Workload Identity on GKE or IRSA on EKS.

(certificates-from-another-acme-provider)=
Certificates from another ACME provider
---------------------------------------

To issue the wildcard certificate from an ACME provider other than Let's Encrypt, set `acme.server` to the URL of its ACME directory. Some providers, such as [ZeroSSL](https://zerossl.com/), only accept an ACME account registered with external account binding (EAB) credentials, which are a key ID and an HMAC key the provider issues to you.

To supply the credentials, first create a secret holding the HMAC key in the operator namespace:

```
kubectl create namespace educates-installer
kubectl -n educates-installer create secret generic acme-eab --from-literal=secret=<hmac-key>
```

Then give the key ID and the name of the secret in `acme.externalAccountBinding` of the `EducatesGKEConfig` or `EducatesEKSConfig` configuration kind:

```yaml
acme:
  email: admin@example.com
  server: https://acme.zerossl.com/v2/DV90
  externalAccountBinding:
    keyID: <key-id>
    keySecretRef:
      name: acme-eab
```

The `keySecretRef` takes an optional `namespace`, which defaults to the operator namespace, and an optional `key`, which defaults to `secret`. If you apply the `EducatesClusterConfig` yourself, or use `EducatesConfig`, set the same fields under `ingress.certificates.bundledCertManager.acme`.

The HMAC key must be encoded as base64url without padding. If your provider issues it as standard base64, replace each `+` with `-` and each `/` with `_`, and remove any `=` at the end.

The operator checks the key before installing anything, and reports each problem on the `CertificatesReady` condition with its own reason:

* `ExternalAccountBindingKeyNotFound` - The secret does not exist.
* `ExternalAccountBindingKeyIncomplete` - The secret does not hold the key, or its value is empty.
* `ExternalAccountBindingKeyUnparseable` - The value is not base64url without padding.

The operator keeps checking the key, so the installation continues once you create or correct the secret.

The operator copies only that key into the `cert-manager` namespace, where cert-manager reads it, and keeps the copy current when the secret changes.

Note that the operator selects the namespaces it watches for changes to secrets when it starts. If you keep the secret in a namespace other than the operator namespace, and change it after Educates is installed, you may need to restart the operator so that it notices the change.

If the provider refuses the credentials when you first install Educates, `CertificatesReady` stays `False` with the reason `WaitingForCertificate`, and its message gives the error cert-manager reports. Once you correct the key ID or the secret, cert-manager registers again.

If you change the provider of an existing installation, cert-manager keeps the certificate it already has until it is due for renewal, and `CertificatesReady` stays `True` even when the new provider refuses the credentials. To check that cert-manager registered with the new provider, run:

```
kubectl describe clusterissuer educates-wildcard-issuer
```

Note that cert-manager uses the credentials only to register its ACME account, so changing them later does not affect an account that is already registered. Keep the secret in place even so, as the operator reports `ExternalAccountBindingKeyNotFound` when it is gone.

Be aware that each installation registers an ACME account of its own. If you create and delete clusters often, check that your provider lets you use the same credentials again. ZeroSSL does, while the [public CA of Google](https://docs.cloud.google.com/certificate-manager/docs/public-ca-tutorial) accepts a key for one account only, within 7 days of issuing it.

(certificates-from-a-custom-ca)=
Certificates from a custom CA
-----------------------------

With the `BundledCertManager` provider and a `CustomCA` issuer, the operator installs cert-manager and issues the wildcard certificate from a CA you supply as a secret. The CA key pair cert-manager signs with is named in `customCA.caKeyPairSecretRef`, a secret holding the CA certificate under `tls.crt` and its private key under `tls.key`, and optionally the root certificate under `ca.crt`. The operator checks that the secret holds both keys and that its certificate is a CA before installing anything, and reports a problem on the `CertificatesReady` condition with the reason `CAKeyPairNotFound`, `CAKeyPairIncomplete`, `CAKeyPairUnparseable` or `CAKeyPairNotCA`.

If the CA is an intermediate and Educates components should trust a different certificate, such as its root, you can name a CA trust secret holding that certificate under `ca.crt` in the optional `customCA.caCertificateSecretRef`. Both references take an optional `namespace`, which defaults to the operator namespace.

This is what a local install with a custom ingress domain uses when no wildcard certificate for the domain is cached. A local install with no ingress domain set instead defaults to the `None` provider.

For a local install, `educates local secrets add ca <name>` generates or registers a root CA that stays on the laptop. The deploy then mints from it a CA key pair limited to the ingress domain, pushes that key pair and the CA trust secret of the root into the operator namespace, `educates-installer`, and references them as `customCA.caKeyPairSecretRef` and `customCA.caCertificateSecretRef`.

(serving-an-existing-wildcard-certificate)=
Serving an existing wildcard certificate
----------------------------------------

With the `StaticCertificate` provider, Educates serves a wildcard certificate you already have as it is. This may be a certificate you bought, one issued by a corporate CA, a Cloudflare origin certificate or one generated with `certbot` or `mkcert`. The operator installs no cert-manager and creates no `ClusterIssuer` or `Certificate`.

The certificate is named in `staticCertificate.tlsSecretRef`, a secret holding the certificate under `tls.crt`, optionally followed by its intermediate certificates, and its private key under `tls.key`. If the certificate is issued by a CA that is not publicly trusted, name a CA trust secret holding the certificate of that CA under `ca.crt` in `staticCertificate.caCertificateSecretRef`, so Educates components trust it. Both references take an optional `namespace`, which defaults to the operator namespace.

The operator checks the certificate before serving it or deriving the CA trust that Educates components receive from the CA trust secret, so a CA the certificate does not verify against never reaches them. It reports each problem on the `CertificatesReady` condition with its own reason:

* `WildcardCertificateNotFound` - The secret does not exist.
* `WildcardCertificateIncomplete` - The secret has no `tls.crt` or no `tls.key`.
* `WildcardCertificateUnparseable` - The `tls.crt` or `tls.key` does not parse.
* `WildcardCertificateKeyMismatch` - The key does not belong to the certificate.
* `WildcardCertificateDomainMismatch` - The SANs of the certificate do not include `*.<domain>`.
* `WildcardCertificateExpired` - The certificate has expired.
* `WildcardCertificateUntrusted` - A CA trust secret is named and the chain of the certificate does not verify against it.

The operator copies only `tls.crt` and `tls.key` into a secret named `educates-wildcard-tls` in its own namespace, and publishes that secret as `status.ingress.wildcardCertificateSecretRef`, leaving `status.ingress.clusterIssuerRef` unset. It keeps the copy current when the secret you named changes, so renewing the certificate means updating that secret in place. A certificate that expires while Educates runs turns `CertificatesReady` to `False` without any change on your part.

A local install selects this provider when exactly one cached wildcard certificate that has not expired covers the ingress domain. The command `educates local secrets add tls <name>` caches the certificate, and the deploy pushes it, together with any cached CA certificate its chain verifies against, into the operator namespace, `educates-installer`, and references them as `staticCertificate.tlsSecretRef` and `staticCertificate.caCertificateSecretRef`. See [the local environment guide](custom-ingress-domain).

Other installs select this provider through the `EducatesConfig` escape hatch, as described in [configuration settings](configuration-settings), or by applying the `EducatesClusterConfig` yourself.

Using an existing cert-manager
------------------------------

The `ExternalCertManager` provider is reserved for a cert-manager that already runs in your cluster, with Educates requesting the wildcard certificate from your `ClusterIssuer`. It is not supported yet, and the operator rejects it with `ValidationSucceeded` set to `False`.

Until it is supported, you can have your cert-manager issue the wildcard certificate and name the secret it writes with the `StaticCertificate` provider, which follows the renewals cert-manager makes to that secret. Alternatively you can use Inline mode.

(no-tls-in-the-cluster)=
No TLS in the cluster
---------------------

With the `None` provider, the operator installs no cert-manager and issues no certificate, and Educates serves the cluster over plain HTTP. For a laptop cluster you select this with `ingress.insecure` in the local configuration, and otherwise with the `None` certificates provider directly.

If TLS is terminated outside the cluster, as described under external proxies and CDNs below, set `ingress.protocol` to `https` alongside the `None` provider, so generated URLs use the right scheme even though the cluster presents no certificate. A laptop cluster selects this with `ingress.externalTLSTermination` in the local configuration.

If the certificate presented outside the cluster was issued by a CA that is not publicly trusted, name a CA trust secret holding the certificate of that CA under `ca.crt` in `none.caCertificateSecretRef`, so Educates components trust it. It takes an optional `namespace`, which defaults to the operator namespace. Note that the `none` block is accepted only with the `None` provider.

(certificates-in-inline-mode)=
Certificates in Inline mode
---------------------------

In Inline mode Educates installs no certificate machinery and uses the certificate you already have. Its `kubernetes.io/tls` secret, holding `tls.crt` and `tls.key` valid for `*.<domain>`, is named in `inline.ingress.wildcardCertificateSecretRef`. If the certificate is signed by a CA that is not publicly trusted, a CA trust secret holding the certificate of that CA under `ca.crt` is named in `inline.ingress.caCertificateSecretRef`.

Both references take an optional `namespace`, which defaults to the operator namespace. The `wildcardCertificateSecret` and `caCertificateSecret` of the `EducatesInlineConfig` configuration kind name secrets in the operator namespace, so to keep them elsewhere, use the `EducatesConfig` escape hatch.

The operator checks the wildcard certificate as it checks a `StaticCertificate`, against the CA trust secret when you name one, and reports a problem on the `CertificatesReady` condition with the same reasons. It publishes the wildcard certificate secret, with its namespace, as `status.ingress.wildcardCertificateSecretRef`, and updates the status when either secret changes.

(trusting-the-ingress-ca)=
Trusting the ingress CA
-----------------------

Educates components never read the secret holding your CA. Whenever a CA is configured, the operator derives a secret named `educates-ingress-ca` in its own namespace, which holds only the key `ca.crt` and never a private key.

With a custom CA in Managed mode, its certificate comes from the CA trust secret when you name one, otherwise from the `ca.crt` of the CA key pair, otherwise from the root-most certificate of the key pair's `tls.crt` chain. With a `StaticCertificate`, with the `None` provider and in Inline mode it comes from the `ca.crt` of the CA trust secret, and any other key that secret holds, a private key included, is ignored.

The operator keeps it up to date when that source secret changes, and publishes it as `status.ingress.caCertificateSecretRef` of the `EducatesClusterConfig`. The session manager, lookup service, training portals and workshop sessions trust the ingress certificates through it. So do the cluster nodes, through the node CA injector that the session manager installs whenever a CA is configured, unless `nodeCATrust.mode` on the `SessionManager` resource is `Disabled`.

If a CA trust secret you name is missing, has no `ca.crt` or holds no valid certificate under it, `CertificatesReady` turns `False` with the reason `CATrustSecretNotFound`, `CATrustSecretIncomplete` or `CATrustSecretUnparseable`.

The session manager and the training portals add the CA certificate to a copy of the system CA bundle when they start, and the `SSL_CERT_FILE`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE`, `GIT_SSL_CAINFO` and `NODE_EXTRA_CA_CERTS` environment variables of their containers point at it, so a tool such as `curl` run in them with `kubectl exec` trusts the CA too. Workshop session containers instead have an init container install the CA into the operating system trust store, as the command line tools they provide need it there.

With a custom CA the CA's private key stays in the namespace of the CA key pair and in the `cert-manager` namespace, where the operator copies it for cert-manager's issuer. With a `StaticCertificate` or the `None` provider no CA private key is involved at all.

A CA override on the `SessionManager` resource, `ingressOverrides.caCertificateSecretRef`, follows the same rule. It names a CA trust secret holding `ca.crt`, with an optional `namespace` that defaults to the operator namespace. The operator copies its `ca.crt` alone into a secret named `educates-session-manager-ingress-ca` in its own namespace, which the session manager, and the training portals and workshop sessions it creates, receive in place of `educates-ingress-ca`.

The cluster nodes follow the override too. The node CA injector receives `educates-session-manager-ingress-ca` in place of `educates-ingress-ca`, and is installed even when the cluster itself publishes no CA. If that secret is missing or holds no valid certificate under `ca.crt`, the `SessionManager` reports `Ready` as `False` with the same reasons as a CA trust secret of the `EducatesClusterConfig`.

Changing the certificate provider
---------------------------------

The provider is chosen when Educates is installed and cannot be changed afterwards. The Kubernetes API server rejects an update to `ingress.certificates.provider`, and `educates admin platform deploy` reports that the certificate provider cannot change.

To switch providers, delete the installation with `educates admin platform delete` and deploy again, or install into a new cluster. Deleting the installation removes cert-manager only when the provider is `BundledCertManager`, so a cert-manager you installed yourself stays in place.

(external-proxies-and-cdns)=
External proxies and CDNs
-------------------------

In some environments, a separate proxy server or CDN, such as Cloudflare, Cloudflare Tunnel or an AWS ALB with an ACM certificate, sits in front of the Kubernetes cluster. It terminates the public TLS connection and forwards traffic inward.

If the proxy re-encrypts traffic toward the cluster using a private certificate, for example a Cloudflare origin certificate with the Cloudflare SSL mode set to "Full", this is the static certificate scenario from the cluster's point of view. You supply the private certificate, and its CA, as the static wildcard certificate.

If the proxy forwards plain HTTP to the cluster, as with the Cloudflare "Flexible" SSL mode, Cloudflare Tunnel or the typical ALB listener with an ACM certificate, the cluster itself terminates no public TLS. Educates must still generate `https://` URLs for the public-facing domain. To say so, set `externalTLSTermination: true` in the `EducatesGKEConfig`, `EducatesEKSConfig` or `EducatesInlineConfig` configuration kinds.

For the GKE and EKS kinds, this selects the `None` certificates provider with `ingress.protocol: https`, so the operator issues no in-cluster certificate while the generated URLs stay `https`. For the Inline kind, it sets `inline.ingress.protocol` to `https` and names no wildcard certificate. The same combination is reachable directly through `EducatesConfig`, or when applying the custom resources yourself.

With the `None` provider and `ingress.protocol: https`, the bundled Contour trusts one proxy in front of Envoy to set the `X-Forwarded-Proto` and `X-Forwarded-For` headers, where by default it trusts none and overwrites `X-Forwarded-Proto` with the scheme it received, `http`. Workloads in the cluster then see `X-Forwarded-Proto: https` for requests the proxy received over HTTPS. Workloads that build absolute URLs from the header rely on this, such as a session registry handing out the upload URLs that `docker push` follows.

The proxy must therefore set both headers itself, replacing any a client sent, as load balancers that terminate TLS do. With any other certificates provider, or over plain HTTP, Envoy is the first proxy a request meets and trusts none.

If the proxy presents a certificate issued by a private CA, such as a corporate CA, the cluster must trust that CA too. This is because Educates components and the cluster nodes reach the cluster's own names through the proxy, as when a workshop session pulls an image from its session registry, and reject a certificate they cannot verify.

To have them trust it, name a CA trust secret holding the certificate of the CA under `ca.crt` in `ingress.certificates.none.caCertificateSecretRef` of the `EducatesClusterConfig`, with an optional `namespace` that defaults to the operator namespace. The operator derives `educates-ingress-ca` from its `ca.crt` alone, publishes it as `status.ingress.caCertificateSecretRef` and keeps it up to date when the secret changes, exactly as for the CA trust secret of a `StaticCertificate`. The components, and through the node CA injector the nodes, then trust the proxy's certificate.

If the secret is missing, has no `ca.crt` or holds no valid certificate under it, `CertificatesReady` turns `False` with the reason `CATrustSecretNotFound`, `CATrustSecretIncomplete` or `CATrustSecretUnparseable`. Note that the GKE and EKS configuration kinds do not offer this CA trust secret with `externalTLSTermination`, so set it through `EducatesConfig`, as described in [configuration settings](configuration-settings), or on the `EducatesClusterConfig` you apply yourself. With the Inline kind, name it in `caCertificateSecret`.

When `externalTLSTermination` is set, no certificate is issued in the cluster, so the GKE and EKS kinds do not require the `acme` settings, and the Inline kind does not require a `wildcardCertificateSecret`.

To try this setup on a laptop, set `ingress.externalTLSTermination: true` in the `EducatesLocalConfig` of a local cluster. The router that serves every local cluster then plays the part of the proxy.

The router ends TLS for the cluster's ingress domain with the wildcard certificate cached for it, or else with a certificate the command line tool issues from the CA minted for the domain from the local root CA. It forwards plain HTTP to the cluster with the `Host` header unchanged and `X-Forwarded-Proto: https` and `X-Forwarded-For` added, and never redirects plain HTTP to HTTPS.

The cluster is deployed with the `None` provider, `ingress.protocol: https` and, in `none.caCertificateSecretRef`, the CA trust secret of the CA that verifies the router's certificate, so its components and nodes trust it. See [TLS ended at the router](local-router-tls-termination) in the local environment guide.

When fronting the cluster with a proxy that traverses public networks, you should restrict inbound traffic to the proxy's published IP ranges, so that traffic cannot bypass the proxy's TLS and protections.

HTTP-to-HTTPS redirection and workshop services
-----------------------------------------------

Many proxies and CDN providers offer the ability to force HTTP-to-HTTPS redirection at their edge, such as the "Always Use HTTPS" setting of Cloudflare or the redirect listener rules of an ALB. This works well for the Educates training portal and other Educates services, which are designed to be accessed over HTTPS.

However, individual workshops may deploy their own applications and create ingress resources for services that only handle HTTP. If the external proxy forces all traffic to HTTPS and forwards requests with headers such as `X-Forwarded-Proto: https`, the interaction with the ingress controller's own redirect logic can lead to unexpected behaviour, such as redirect loops or failed connections for these workshop services.

If your environment uses an external proxy, the recommended approach is to configure the proxy so that it does not force HTTP-to-HTTPS redirection, and to let applications within the cluster handle redirection themselves. If forced redirection cannot be avoided, you should verify that workshops which create their own ingress resources for HTTP services still work correctly in your environment. This is because the behaviour varies with the exact combination of proxy and ingress controller.

Configuration for each scenario
-------------------------------

```text
| Scenario                          | Configuration                                              |
|-----------------------------------|------------------------------------------------------------|
| Managed ACME (Let's Encrypt)      | EducatesGKEConfig / EducatesEKSConfig (BundledCertManager) |
| Managed ACME (such as ZeroSSL)    | The same, with acme.server and acme.externalAccountBinding |
| Managed with your own CA          | BundledCertManager + CustomCA (local: secrets add ca)      |
| Existing cert-manager in cluster  | StaticCertificate with the Secret it issues, or Inline     |
|                                   | (ExternalCertManager is not supported yet)                 |
| Wildcard certificate in hand      | StaticCertificate (local: secrets add tls) / Inline        |
|                                   | wildcardCertificateSecret                                  |
| Proxy re-encrypting to cluster    | StaticCertificate with the private certificate             |
| Proxy forwarding plain HTTP       | externalTLSTermination: true (None provider, protocol      |
|                                   | https, no in-cluster certificate issued)                   |
| Same, proxy certificate from a    | None provider, protocol https and                          |
| private CA                        | none.caCertificateSecretRef (EducatesConfig) / Inline      |
|                                   | caCertificateSecret                                        |
| Same, tried on a laptop, the      | ingress.externalTLSTermination: true (Local)               |
| router ending TLS                 |                                                            |
| Plain HTTP, no TLS at all         | ingress.insecure: true (Local) / None provider, protocol   |
|                                   | http                                                       |
```

In all cases, the ingress domain must be set to the wildcard domain for which DNS has been configured.

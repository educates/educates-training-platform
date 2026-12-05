(local-environment)=
Local Environment
=================

For local development of workshop content the Educates command line tool provides a means for creating a local Kubernetes cluster using Kind, running Educates. This includes an image registry for storing workshop content files and custom workshop base images. The out of the box configuration for the local environment uses a `nip.io` address for access, but it can be configured to use a custom ingress domain and corresponding TLS certficate.

If you only want to try out a single workshop, you can instead run it on Docker with `educates docker workshop deploy`, with no Kubernetes cluster or Educates install needed, as described in [running a workshop on Docker](running-a-workshop-on-docker).

The `educates local cluster`, `educates local mirror` and `educates local secrets` command groups used below can also be given as `educates local clusters`, `educates local mirrors` and `educates local secret`.

(local-cluster-create)=
Creating the cluster
--------------------

To create a local Kubernetes cluster using Kind and deploy Educates, run the command:

```
educates local cluster create
```

If no local configuration file exists yet, this command creates a default one for you, prints where it wrote it and continues with the default settings, so this single command is all you need to get started. It also writes the router address, the IP address of your host every local cluster is served on, when it is not set yet, as described in [router address](local-router-address) below. See [custom configuration](custom-configuration) below to view or change that configuration.

To choose the Kubernetes version of the cluster, add `--kubernetes-version` with one of `1.34`, `1.35`, `1.36` and `1.37`. The default is `1.36`, the second newest supported version, which trades recency for stability, and the version selects a matching Kind node image. If you need a node image of your own, name it with `--kind-cluster-image`, which takes precedence over `--kubernetes-version`.

(local-router-address)=
Router address
--------------

Every local cluster is served through one router, the Docker container `educates-router`, which publishes ports 80 and 443 once, on the router address, and sends each request to the local cluster that owns the name it asks for. It also publishes port 6443 there, for the API servers of the local clusters, as described in [API servers through the router](local-router-api-servers). Every local cluster's names resolve to the router address, so the router address is the one host address the local environment needs.

The router reaches each cluster's ingress on the cluster's control-plane node, over Docker's `kind` network, by the node container's name. Kind nodes publish no ports on your host but their API server's, on a loopback port that the cluster's kube context uses.

The router address lives in `router.yaml` in the data home, a file of its own beside the cluster configurations, since it is shared by every cluster:

```yaml
# yaml-language-server: $schema=https://schemas.educates.dev/cli/v1alpha1/EducatesLocalRouter.json
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesLocalRouter
# This host's IP address when this file was written. An alias such as
# 10.10.10.1, added to a network interface, survives network changes.
address: 192.168.1.10
```

`educates local config init`, `educates local cluster create` and `educates local cluster start` write `router.yaml` when it is missing, with the IP address of your host and the comment above. If the IP address of your host can't be detected, they write nothing and fail, saying that the router address must be set. An existing `router.yaml` is never overwritten.

The first line points an editor with a YAML language server at the schema of the file, so it validates the file and completes its field, and `educates local config explain --kind router` describes it.

The router address must be a specific IP address of a network interface of your host:

* It cannot be `0.0.0.0` or `::`, which names no address the clusters' names could resolve to.
* It cannot be a loopback address, such as `127.0.0.1` or `::1`. Workshop sessions, and the nodes as they pull images, resolve the clusters' names to the router address, and at a loopback address they would reach themselves rather than your host. For the same reason, an alias added to the loopback interface does not work as the router address.
* It must be an address one of your host's network interfaces has, since an address on none reaches nothing. This is checked wherever the router is created, and when `educates local router update --address` sets the address.

The IP address of a laptop changes when it moves between networks, and the router never follows it by itself, since a cluster's `nip.io` domain contains the router address. An alias added to a network interface, such as `10.10.10.1`, survives network changes. To add the alias on macOS, run:

```
sudo ifconfig en0 alias 10.10.10.1 netmask 255.255.255.255
```

On Linux, run:

```
sudo ip address add 10.10.10.1/32 dev eth0
```

Note that neither command keeps the address across a restart of your host, so add it again after one, or configure it permanently through your operating system's network settings. Then make the alias the router address:

```
educates local router update --address 10.10.10.1
```

This sets `address` in `router.yaml`, keeping the file's comments, points the local DNS resolver at the new address and re-creates the router on it, as described in [checking and updating the router](local-router-commands). A cluster whose domain is the `nip.io` name of the router address takes the new name, and needs to be deployed again with `educates admin platform deploy --local-config`.

You can also set `address` in `router.yaml` by hand. The router then moves at the next `educates local router update`, `educates local cluster create` or `educates local cluster start`, and the resolver at the next `educates local resolver update`.

With no `ingress.domain` in its configuration, the default local cluster is served at the `nip.io` name of the router address, with dashes, such as `192-168-1-10.nip.io` for `192.168.1.10`. A named cluster takes its name under it, such as `test2.192-168-1-10.nip.io`, as described in [running several local clusters](multiple-local-clusters). As `nip.io` names only IPv4 addresses, a router address that is an IPv6 address needs an `ingress.domain` of your own.

A cluster has no host address of its own, so its configuration has no `cluster.listenAddress`. If a configuration in the data home still declares one, it is removed the first time a command reads the configuration, and the previous configuration is kept as a backup beside it. When `router.yaml` is missing, the address the default cluster declared becomes the router address, as the [configuration settings](configuration-settings) describe.

Requests through the router
---------------------------

The router sends a plain HTTP request on port 80 by its `Host` header, without the port, to the cluster whose domain matches it or one of whose `resolver.extraDomains` does. A domain matches itself and every name under it, so `workshop.educates.test` reaches the cluster on `educates.test`. Websocket connections, such as a workshop terminal's, pass through and may stay idle for an hour.

The router never redirects plain HTTP to HTTPS. A request reaches the router only for a name that resolves to the router address, and the local DNS resolver points only the domains of local clusters there. A name under a cluster's domain that the cluster has no ingress for, such as a training portal deployed on another cluster, therefore reaches that cluster, and its ingress controller answers with its own `404` response.

A request for a name that resolves to the router address but that no local cluster serves gets the router's own plain-text `404` response, listing the domains the router serves. This is the case for the router address itself, or for a `nip.io` name of it that no cluster uses, such as `anything.10-10-10-1.nip.io` for the router address `10.10.10.1`.

A request for the name of a stopped cluster gets a plain-text `503` response naming the cluster and the `educates local cluster start` command that starts it. A cluster you start again is reached with nothing more to do, even when its node comes back on another address.

The router sends HTTPS on port 443 by the server name in the TLS handshake, matched against the same domains in the same way, and passes the connection through untouched to the cluster's ingress on its control-plane node. The cluster keeps presenting its own certificate, the one cert-manager issued from the CA minted for its domain, or the wildcard certificate you cached for it. Your browser therefore trusts it as it would without the router, and the router holds no certificate or private key of any cluster.

Plain HTTP for such a cluster reaches its ingress too, which redirects it to HTTPS. Connections passed through, such as a workshop terminal's over HTTPS, may stay idle for an hour.

As the router has no certificate to answer with, it closes the connection during the handshake for the name of a stopped cluster, for a server name no local cluster serves and for a handshake with no server name, such as one made to the router address itself. Your browser then reports that the connection was closed, where plain HTTP would get the `404` or `503` response.

A cluster can instead have the router end TLS for it, with a certificate the router holds, as described in [TLS ended at the router](local-router-tls-termination).

(local-router-create)=
Creating the router
-------------------

`educates local cluster create` and `educates local cluster start` create the router when it is missing. They re-create it when it has stopped, when it listens on another address than the one in `router.yaml` or when it runs another image than the one the command line tool pins, as after an upgrade of the command line tool. Re-creating the router drops every open connection through it, those of every cluster.

Otherwise these commands, and `educates local cluster delete`, render the router's configuration again and reload it. This keeps open connections, such as workshop terminals, on the previous configuration until they close. The router's configuration is rendered into the `router` folder of the data home, which the router container mounts.

Stopping a cluster changes nothing in the router. The router runs with Docker's restart policy `always`, so it comes back when Docker restarts. `educates local cluster delete --all` removes it, with its folder, together with the last local cluster, keeping `router.yaml`.

Creating the router is the check that ports 80, 443 and 6443 are free on the router address. If the router can't publish them, the command fails before the Kind cluster is touched, with the error from Docker naming the address and the ports.

Port 6443 is where the router serves the clusters' API servers, as described in [API servers through the router](local-router-api-servers). Before the router or Kind is touched, `educates local cluster create` therefore also refuses a configuration whose `cluster.apiServer.port` is 6443 on the router address, or on every host address as `cluster.apiServer.address: 0.0.0.0` asks. Kind publishes the API server on `127.0.0.1` when `cluster.apiServer.address` is not set, which leaves the router address free.

A cluster created by an earlier release of the command line tool publishes ports 80 and 443 from its own node and can't run beside the router. If one exists, running or stopped, the error names it and gives the commands to delete it and create it again.

If you use Docker Desktop 4.97 or later, you need to turn on "Allow privileged port forwarding to external machines" (Settings->Advanced). Docker Desktop otherwise serves published ports below 1024 on loopback addresses only, and the router's ports 80 and 443 are on the router address, which is not a loopback address. A command that creates or re-creates the router, such as `educates local cluster create` or `educates local cluster start`, refuses to run while the setting is off, and warns when it can't read the setting.

(local-router-api-servers)=
API servers through the router
------------------------------

The router also serves the API server of every local cluster, on port 6443 of the router address. It sends each connection to the cluster whose control plane container the server name in the TLS handshake names, `educates-control-plane` for the default cluster and `educates-<name>-control-plane` for a named one. It passes the connection through untouched to the cluster's API server, which presents its own certificate.

That certificate names the control plane container, so a client that gives the container's name as its TLS server name verifies it as it is, with no change to the cluster, whatever the cluster's ingress domain. If a connection is not TLS, gives no server name or gives one that names no cluster's control plane container, it is closed.

Your host and the pods of every local cluster reach the router address, so they reach every cluster's API server there alike. The kubeconfig that `educates admin lookup kubeconfig` writes for a local cluster names it this way, as [cluster monitoring](../lookup-service/cluster-monitoring) describes, and so can `kubectl` with the cluster's own kube context:

```
kubectl --context kind-educates-test2 --server https://10.10.10.1:6443 --tls-server-name educates-test2-control-plane get nodes
```

The kube context Kind writes for a cluster keeps reaching its API server at a port on the loopback address of your host, which needs neither the router nor the router address.

(local-router-commands)=
Checking and updating the router
--------------------------------

To see the router and where it sends each name, run:

```
educates local router status
```

It shows the router address from `router.yaml`, whether the router container runs, the address and the ports it publishes and its image. A table follows, with a row for each name the router sends to a local cluster, which are the ingress domain and the `resolver.extraDomains` of every local cluster that exists, running or stopped.

Each row names the cluster, shown as `(default)` for the default cluster, says in the `TLS` column how the router serves the name's HTTPS and gives the cluster's state. The `TLS` column holds one of:

* `passthrough` - The router sends the connection to the cluster untouched, so the cluster presents its own certificate.
* `terminated` - The router ends TLS for the ingress domain of a cluster with `ingress.externalTLSTermination`, as described in [TLS ended at the router](local-router-tls-termination).
* `none` - The router serves an extra domain of such a cluster on port 80 only.

For example:

```
Router address:   10.10.10.1
Router:           running (educates-router), publishing ports 80, 443 and 6443 on 10.10.10.1
Image:            haproxy:3.4.8-alpine@sha256:...

NAME                  CLUSTER     TLS           STATE
educates.test         (default)   passthrough   running
test2.educates.test   test2       passthrough   stopped
```

When the router is missing, has stopped, runs another image than the one the command line tool pins, publishes on another address than the router address or does not publish port 6443, the status says so, and that `educates local router update` creates or re-creates it. A router address that can't serve local clusters, such as an alias no network interface of your host has any more, is reported in a warning.

To apply a change to the router without creating or starting a cluster, run:

```
educates local router update
```

This renders the router's configuration again, from the configurations of every local cluster, and reloads the router, which keeps open connections, such as workshop terminals. Like `educates local cluster start`, it creates the router when it is missing while a local cluster exists. It re-creates the router when it runs another image, publishes on another address than the router address, does not publish port 6443 or has stopped, which drops every connection through it.

Note that `educates admin platform deploy --local-config` does not update the router, so run `educates local router update` after deploying a changed `ingress.domain` or `resolver.extraDomains` with it.

To move the router to another address, such as an alias added to a network interface, give the address with `--address`:

```
educates local router update --address 10.10.10.1
```

The address is checked first, by the rules of the [router address](local-router-address). If it is a loopback address, `0.0.0.0`, `::` or an address no network interface of your host has, it is refused with the reason and nothing changes.

Otherwise the command sets `address` in `router.yaml`, keeping the file's comments, and re-creates the router on the new address. When the local DNS resolver is deployed, the command also points every local cluster's names at the new address there. The clusters keep running.

A cluster whose domain is the `nip.io` name of the router address takes the new address's name. The command names each such cluster, with the `educates admin platform deploy --local-config` command that deploys it again, so that its portals answer on the new name.

The `educates local router` commands act on the one router every local cluster shares, so, like the commands of the local image registry, the registry mirrors and the DNS resolver, they take no `--local-cluster` option.

(local-router-tls-termination)=
TLS ended at the router
-----------------------

On a cloud provider, Educates can run behind a load balancer that ends TLS and forwards plain HTTP to the cluster, which `externalTLSTermination: true` in an `EducatesGKEConfig`, `EducatesEKSConfig` or `EducatesInlineConfig` configuration declares. To try that setup on a local cluster, set `ingress.externalTLSTermination` in its configuration before creating it:

```yaml
ingress:
  domain: test2.educates.test
  externalTLSTermination: true
```

The router then plays the part of the load balancer for that cluster. On port 443 it ends TLS for the cluster's ingress domain with a certificate it holds, and sends each request on as plain HTTP to the cluster's ingress on port 80. The `Host` header is unchanged, and the `X-Forwarded-Proto: https` and `X-Forwarded-For` headers are added.

Every hop speaks HTTP/1.1, so websocket connections, such as a workshop terminal's, upgrade as they do over plain HTTP. As on a cloud, the cluster issues no certificate and installs no cert-manager. It is deployed with the `None` certificates provider and `ingress.protocol: https`, so its portal and workshop URLs use HTTPS.

The cluster's ingress trusts the router to set the forwarded headers, so its workloads see `X-Forwarded-Proto: https`. On port 80 the router sets `X-Forwarded-Proto: http` and `X-Forwarded-For` itself for every cluster, so no client can claim HTTPS over plain HTTP.

Port 80 serves the cluster over plain HTTP, since the router never redirects to HTTPS. This keeps working the workshop services that speak only HTTP, as [secure HTTP connections](secure-http-connections) advises for a proxy in front of Educates. A stopped cluster's names get the router's `503` response over HTTPS too.

`ingress.externalTLSTermination` can't be combined with `ingress.insecure`, and a configuration that sets both is refused, naming both. A cluster that declares no `ingress.domain` keeps HTTPS on the `nip.io` name it takes.

As with `ingress.insecure`, choose it before creating the cluster. Switching an existing cluster changes how it is provided with certificates, which an existing installation does not allow.

The router's certificate for the domain is the wildcard TLS certificate you cached for it with `educates local secrets add tls`, when one that has not expired covers the domain. This is the certificate a cluster ending TLS itself would serve.

Otherwise the command line tool issues a certificate for the domain and `*.<domain>` from the CA minted for the domain from your root CA, `<domain>-ca-key-pair`, minting that CA first, as a deploy does, when the local secrets cache holds none. An issued certificate is valid for a year. `educates local cluster create`, `educates local cluster start` and `educates local router update` issue it again once it is within 30 days of its expiry, or when the CA minted for the domain was minted again, and say so.

The certificate and its private key are kept in the `certs` folder of the router folder of the data home, the key readable only by you. The router container runs as your user to read it, or as root on a rootless Docker engine on Linux, where root in a container is your user on the host. Deleting the cluster removes them, and removes the CA minted for the domain from the local secrets cache unless another local cluster uses it.

The cluster trusts the CA that verifies the router's certificate, so its components and its nodes reach its own names over HTTPS through the router, as when a workshop session pulls an image from its session registry, or a workshop terminal reaches the training portal. For a certificate the command line tool issued, that is your root CA. For a cached wildcard certificate, it is the cached CA certificate that verifies it, such as the `mkcert` root certificate cached with `educates local secrets add ca mkcert-ca --cert "$(mkcert -CAROOT)/rootCA.pem"`.

A deploy refuses a cached wildcard certificate that no cached CA certificate verifies, saying how to cache its CA or remove it, rather than give the cluster a CA that does not verify the router's certificate. The CA's trust Secret is copied into the cluster with the other cached secrets and named in the `None` provider's `certificates.none.caCertificateSecretRef`, and no CA key pair is copied into the cluster.

The CA minted for a domain may only sign for that domain, so the router's certificate covers the cluster's ingress domain and none of its `resolver.extraDomains`. The router serves the names under those extra domains on port 80 only, and closes their HTTPS connections during the handshake, as it does for a name no local cluster serves. `educates local router status` shows such a cluster's ingress domain as `terminated` in its `TLS` column, and each of its extra domains as `none`:

```
NAME                  CLUSTER     TLS           STATE
educates.test         (default)   passthrough   running
test2.educates.test   test2       terminated    running
extra.test            test2       none          running
```

(local-cluster-status)=
Checking the cluster
--------------------

To see whether the local cluster runs, and whether Educates on it is ready, run:

```
educates local cluster status
```

This first says whether all of the cluster's nodes are running, none of them or only some, naming those which are not. Unless the cluster is stopped, it then lists the cluster's Kubernetes nodes as the cluster reports them, each with its role, `control-plane` or `worker`, its status, its Kubernetes version, its labels and its taints:

```
NODE                     ROLE            STATUS   VERSION   LABELS                            TAINTS
educates-control-plane   control-plane   Ready    v1.36.4   ingress-ready=true,tier=control   node-role.kubernetes.io/control-plane:NoSchedule
educates-worker          worker          Ready    v1.36.4   disktype=ssd,tier=frontend        -
educates-worker2         worker          Ready    v1.36.4   tier=backend                      -
```

The labels Kubernetes puts on every node, such as `kubernetes.io/hostname`, are left out, so a node shows the labels the `cluster.nodes` list of the configuration declares for it, and the control-plane node also shows the `ingress-ready` label. To see every label of each node, those Kubernetes sets included, add `--all-labels`.

When the cluster can't be reached, as while its control-plane node starts, the command says so in place of the list. Last, it reads the `EducatesClusterConfig`, `SecretsManager`, `LookupService` and `SessionManager` resources, and lists the Educates platform components and whether each is ready, or says that Educates is not installed, as on a cluster created with `--cluster-only`.

Deleting the cluster
--------------------

If you are done with the local environment and want to delete the Kubernetes cluster, run:

```
educates local cluster delete
```

You can then run `educates local cluster create` to recreate the Kubernetes cluster. Deleting the cluster keeps its configuration, and removes from the [local secrets cache](local-secrets-cache) the CA key pair `<domain>-ca-key-pair` the cluster issued its ingress certificates from, unless another local cluster uses it.

Recreating the cluster mints a new CA key pair from the root CA, which your browser already trusts. The root CA and any wildcard certificate you cached are never removed.

If you know you do not intend to recreate the Kubernetes cluster, and so want everything deleted, you can run:

```
educates local cluster delete --all
```

This will also delete the local image registry, the DNS resolver, the registry mirrors and the router, if deployed, keeping the router address in `router.yaml`. When you run [several local clusters](multiple-local-clusters), every cluster shares these, so `--all` keeps them while another local cluster remains, and names the clusters still using them.

(custom-configuration)=
Custom configuration
--------------------

If you want to provide overrides to the automatically generated configuration for Educates you can edit the local configuration file (an `EducatesLocalConfig`, validated against its schema on save) by running:

```
educates local config edit
```

and entering the configuration. See [configuration settings](configuration-settings) for the available fields. This configuration will be automatically used when running `educates local cluster create`.

You can view the configuration (validating it against the schema) by running:

```
educates local config view
```

This prints the effective configuration with the CLI defaults filled in, so the values supplied on your behalf are explicit. This includes the `nip.io` name of the [router address](local-router-address) as the ingress domain of the default cluster, and the `ingress.insecure` default it implies, when you have not set a domain of your own.

A configuration the local cluster can't use, such as one declaring two control-plane nodes, is still shown, with a comment saying how to fix it. To see the configuration file exactly as you wrote it instead, add `--raw`.

If you would rather have those defaults written into the file from the start, initialize it with `educates local config init --defaults`, which writes the configuration with every default filled in rather than the minimal file `educates local config init` writes by default.

To look up what a field means while editing, use `educates local config explain`, which describes a field and its sub-fields from the schema in the style of `kubectl explain`, for example `educates local config explain ingress`. See [configuration settings](configuration-settings) for the available fields and the other configuration kinds.

You can also supply a configuration file via the `--config` option when running the `educates local cluster create` command. An `EducatesLocalConfig` supplied this way is handled in the same way as the default configuration file.

An `EducatesConfig` with `target.provider: kind` is also accepted. The Kind cluster is created from its `target.cluster` block and its custom resources are deployed exactly as declared, with none of the local defaults, and secrets in the local secrets cache are not copied to the cluster. See the `EducatesConfig` section of [configuration settings](configuration-settings) for details.

(local-image-registry)=
Local image registry
--------------------

When you run the `educates local cluster create` command to create the local Kubernetes cluster, it will also deploy an image registry to your local docker environment. This is used for storing workshop content files and custom workshop base images. The Educates command line tool can be used to publish the workshop content files to this image registry.

If you want to use the registry to store other images, you should tag your images with the registry host/port of `localhost:5001`, then push the image to the registry.

If you want to pull images from the registry in Kubernetes deployments created in the Kubernetes cluster, you can also use `localhost:5001` and it will be automatically mapped to the local image registry, with Kubernetes also trusting the local image registry. This holds on every node of the cluster, including the worker nodes of a cluster that declares them in `cluster.nodes`.

Should you need to pull images from the local image registry from inside of the cluster using tools such as `docker`, `imgpkg`, `oras` or `skopeo`, you will need to use the registry host of `registry.default.svc.cluster.local` instead. This also can be used for Kubernetes deployments as well. Whether you need to tell those tools to trust the image registry will depend on whether they automatically support use of HTTP for access when using `.local` addresses.

Within a workshop definition the ``$(image_repository)`` variable reference will map to `registry.default.svc.cluster.local` and is the recommended way to refer to the local image registry. Workshop templates and the workshop publishing workflow are setup to use this variable rather than a hard coded reference.

If you wish to delete and reinstall the registry after the cluster has been created, you can run:

```
educates local registry delete
```

To deploy the registry again, you can then run:

```
educates local registry deploy
```

The local image registry runs the `educates-docker-registry` image of the same version as the command line tool, which the command pulls from `ghcr.io` when it creates the container. Every registry mirror runs the same image.

If you upgrade the command line tool, a registry which already exists keeps the image it was created with until you delete it and deploy it again. Note that the registry is empty when deployed again, so you will need to publish again any workshops and images it held.

The local image registry, and any registry mirrors, are given fixed addresses at the top of the subnet of the `kind` Docker network, so that restarting Docker does not change the address `registry.default.svc.cluster.local` maps to.

Docker Engine 29.0.0 to 29.0.3 refuse fixed addresses on the `kind` network, as do older versions until Docker is restarted for the first time after the network is created. In that case Docker picks the address instead, a warning is shown and the address can still change when Docker restarts. If pulls from `registry.default.svc.cluster.local` inside the cluster fail, or reach a registry mirror, after Docker restarts, upgrade Docker or restart it, then run `educates local registry deploy` again.

Running the command for a registry which already exists keeps its content, moves it to its fixed address and points `registry.default.svc.cluster.local` at it. The command also configures every local cluster to pull from the registry. Every node of a cluster pulls `localhost:5001` and `registry.default.svc.cluster.local` from the registry, and inside the cluster, through its own kube context, the `registry` Service and the `local-registry-hosting` ConfigMap point at it.

The command warns about a cluster which is stopped, and about any node which is not running, and so could not be configured.

The `--kubeconfig` and `--context` options of the command are deprecated, since every local cluster is configured through its own kube context, and will be removed in a future version. Given either, the command still also creates the `registry` Service and EndpointSlice in the cluster they name, unless it is one of the local clusters, which is configured once. The command shows a warning whenever either option is given, and without either it configures no cluster other than the local clusters.

If you have successively pushed new builds of images to the local image registry using the same image version tag, the registry can blow out in size over time due to unreferenced image layers. To reclaim space consumed by these unreferenced image layers, you can run:

```
educates local registry prune
```

(custom-ingress-domain)=
Custom ingress domain
---------------------

By default, when deployed to the Kubernetes cluster of the local environment, Educates uses the `nip.io` name of the [router address](local-router-address) for the ingress domain, as a wildcard domain, such as `192-168-1-10.nip.io` for `192.168.1.10`, and serves the cluster over plain HTTP. Because it is not possible to obtain an official trusted TLS certificate for a `nip.io` address, the default install sets `ingress.insecure` automatically, so no certificate authority is needed and the `educates local secrets add ca` step is skipped.

Serving over plain HTTP is convenient for trying Educates out, but because the ingress is not secured, some features of the workshop environment do not work. This includes the inability to use a per session image registry, which requires a secure ingress to be trusted by the Kubernetes cluster and other tools which work with registries.

Instead of relying on a `nip.io` address you can use your own domain that you control and for which you can generate yourself a wildcard TLS certificate. For example, you might own the domain `educates-local-dev.test`, in which case you could use a wildcard TLS certificate for `*.educates-local-dev.test`. You will also need to be able to configure DNS for the domain, or be able to set up a local DNS resolver on your local machine.

In using your own custom domain name, you could do it with a wildcard TLS certificate issued by a trusted registrar such as Lets Encrypt, or you could create a self signed certificate authority (CA) in order to create your own TLS certificate. If using a self signed CA, you will need to configure your operating system and Educates to use that CA.

If you are using a self signed CA, you could technically still use the `nip.io` domain, which would avoid needing to be able to configure DNS, but the domain name will be bound to the router address, which can be an issue for laptops that are moved between networks when that is the IP address of your machine, as the IP address will change. An alias as the router address, as described in [router address](local-router-address), avoids that.

To use a custom ingress domain, set it in the local configuration before creating the cluster:

```
educates local config set ingress.domain educates-local-dev.test
```

Alternatively, you can run `educates local config edit` and add the configuration for the ingress domain as part of the global defaults.

```yaml
ingress:
  domain: educates-local-dev.test
```

When you set a custom ingress domain, the install serves workshop sessions over HTTPS. It installs cert-manager, which issues the wildcard TLS certificate for the ingress domain inside the cluster from a certificate authority (CA) minted for that domain from a root CA kept on your machine.

Setting a custom domain turns off the insecure default, so before creating the cluster you need to provide the root CA, or instead a wildcard certificate as described further below. Note that `educates local cluster create --cluster-only` deploys no platform and so needs neither. You can then provide one after creating the cluster, before `educates admin platform deploy --local-config` deploys Educates.

If neither is cached, `educates local cluster create` stops before it creates anything, and prints the commands that generate a root CA, register an existing one such as that of `mkcert`, cache a `mkcert` wildcard certificate or set `ingress.insecure` for plain HTTP.

To generate a root CA, run:

```
educates local secrets add ca educates-local-ca
```

The command caches the root certificate as `educates-local-ca` and its private key as `educates-local-ca-root-key-pair`, and prints how to export the root certificate for your operating system trust store. To have your browser and operating system trust workshop URLs without warnings, configure them to trust this root certificate, as described in [Trusting the workshop certificates](trusting-the-workshop-certificates). You trust the root once, and it covers every ingress domain you use locally.

If you already use `mkcert`, whose root CA is trusted on your machine, register that root with its private key instead, so that you do not trust a second root:

```
educates local secrets add ca mkcert-ca \
 --cert "$(mkcert -CAROOT)/rootCA.pem" \
 --key "$(mkcert -CAROOT)/rootCA-key.pem"
```

The command checks that the certificate is a CA and that the key matches it. The local secrets cache holds one root CA, so `educates local secrets add ca` refuses a second root and names the existing one. To replace the root, first remove it with `educates local secrets remove NAME`, which also removes its private key and every CA minted from it.

The root's private key never leaves your machine. When a deploy, such as `educates local cluster create` or `educates admin platform deploy --local-config`, needs a CA for the ingress domain, it mints an intermediate CA from the root, caches it as `<domain>-ca-key-pair` and prints a line saying so.

The intermediate is limited by an X.509 name constraint to the ingress domain and its subdomains, with every IP address excluded, and it cannot sign further CAs. Only its key pair is copied into the cluster, so a key taken from the cluster cannot sign a certificate your browser accepts for any other site.

Later deploys for the same domain reuse the intermediate. If it has expired, or was minted from a root you have since replaced, it is minted again. Switching to a new ingress domain needs no new trust import, since its intermediate chains to the root you already trust.

Deleting the cluster with `educates local cluster delete` removes the intermediate it used from the cache, unless another local cluster, running or stopped, uses it, in which case it keeps the intermediate and names that cluster. A later deploy for the domain then mints a new one. If the command can't tell whether another local cluster uses it, because that cluster does not answer and its configuration is not in the data home, as for a stopped cluster created with `--config`, it keeps the intermediate and says why.

Note that a root CA that carries name constraints of its own must permit the ingress domain, or the deploy fails saying so. `educates admin platform render` shows the configuration a deploy would use without writing to the cache.

If you would rather not run cert-manager in the cluster at all, you can serve a wildcard certificate you already have instead. With `mkcert`, create a certificate for the wildcard of the ingress domain and cache it, then cache the root CA certificate of `mkcert` so that Educates components trust it:

```
mkcert -cert-file educates-local-dev.test.pem \
 -key-file educates-local-dev.test-key.pem "*.educates-local-dev.test"
educates local secrets add tls educates-local-dev.test-tls \
 --cert educates-local-dev.test.pem \
 --key educates-local-dev.test-key.pem
educates local secrets add ca mkcert-ca --cert "$(mkcert -CAROOT)/rootCA.pem"
```

`educates local secrets add tls` checks that the certificate is not a CA, that the key matches it and that it has at least one wildcard DNS name of the form `*.<domain>`. It records no domain, since a cached TLS certificate serves every domain it has a wildcard DNS name for. One certificate created for several wildcard domains therefore serves whichever of them your local configuration selects.

`educates local secrets add ca` with `--cert` alone caches only the root certificate of `mkcert`, never its private key.

When exactly one cached TLS certificate that has not expired covers the ingress domain, a deploy serves it with the `StaticCertificate` certificates provider and installs no cert-manager, even when a root CA is also cached. The deploy says so and names the certificate and any other domains it covers, and `educates admin platform render` shows the same in comments. It also gives the `educates local secrets remove` command that removes it, should you want cert-manager to issue the certificates from your root CA instead.

The deploy finds the CA that Educates components trust by verifying the certificate's chain against the cached secrets that `educates local secrets list` shows as a `CA certificate`. It warns when none of them verifies it, since the training portal and workshop sessions would not trust the ingress.

An expired TLS certificate is skipped with a notice. If more than one certificate that has not expired covers the domain, the deploy fails, naming the certificates.

Note that the certificate is not renewed for you. Before it expires, cache the new certificate under the same name with `educates local secrets add tls` and run `educates local secrets sync`, and the cluster serves it without a new install.

If you would rather not manage a CA, you can run the local cluster over plain HTTP by setting `ingress.insecure` in the configuration:

```yaml
ingress:
  domain: educates-local-dev.test
  insecure: true
```

With `ingress.insecure` set, no certificate authority is needed, the `educates local secrets add ca` step is skipped and `educates local cluster create` serves workshop sessions over HTTP. Because the ingress is not secured, some features that require a trusted secure ingress do not work, including the per session image registry, so an insecure cluster is best suited to trying Educates out rather than developing workshops that rely on those features.

Choose between plain HTTP and HTTPS before creating the cluster. Switching an existing cluster between the two, by setting or clearing `ingress.insecure` or by setting a custom ingress domain on a cluster created with the insecure default, changes how certificates are provided, which an existing installation does not allow, and the deploy fails saying so. The same holds for switching between a root CA and a wildcard certificate, by caching or removing a wildcard certificate for the ingress domain of an existing cluster.

To switch, run `educates admin platform delete` and deploy again, or recreate the cluster with `educates local cluster delete` followed by `educates local cluster create`.

Cached secrets, such as the root's CA certificate, the CA minted for the ingress domain, a cached wildcard certificate and any docker-registry secrets, are automatically copied into the operator namespace, `educates-installer`, of the local Kubernetes cluster when running `educates local cluster create`, or `educates admin platform deploy` with a local configuration. The root's private key and the CAs minted for other ingress domains are never copied. See [Local secrets cache](local-secrets-cache) for the commands that manage these secrets.

Note that DNS still needs to be configured to map using a CNAME the wildcard domain to the IP address of your local host machine where the Kubernetes cluster is running. This could be done by modifying your actual DNS registry, or you can run a local DNS resolver. If doing this in your global DNS registry, it doesn't matter that the IP address is a local network address which is not accessible to the internet, although depending on what internet router you use for a home network, you may need to disable DNS rebinding protection in your router for the domain.

(local-dns-resolver)=
Local DNS resolver
------------------

The alternative to setting up a global DNS registry to map the wildcard domain to the IP address of your local host machine, is to run a local DNS resolver for the ingress domain. This requires being able to run `dnsmasq` or equivalent locally and configuring the local DNS resolution to forward lookups for the ingress domain to the local DNS resolver.

The Educates command line tool runs one local DNS resolver, a `dnsmasq` container listening on `127.0.0.1:53`, which every local cluster shares. The resolver has no settings of its own.

Each local cluster contributes its names to it, its ingress domain and any domains listed under `resolver.extraDomains` in its configuration, and they resolve to the [router address](local-router-address), where the router sends them to that cluster. Each name also covers its subdomains. Names that resolve to anything other than a local cluster, such as a virtual machine, go in configuration files of your own, as described in [names of your own](local-dns-resolver-own-names).

To see every name the resolver answers for, which cluster or file each comes from and the address it resolves to, run:

```
educates local resolver view
```

If you are on macOS, the Educates command line tool provides the means to run `dnsmasq` for you with the required configuration. To start this run:

```
educates local resolver deploy
```

This will run the `dnsmasq` instance in the local docker daemon instance.

If the resolver is already running, the command leaves it as it is, with the image it was created with. To move it to the image of a newer release of the command line tool, run `educates local resolver delete` and then `educates local resolver deploy`.

Next ensure that the directory `/etc/resolver` exists:

```
sudo mkdir /etc/resolver
```

In that directory create a file with name the same as the ingress domain, with `nameserver` entry pointing at `127.0.0.1`.

```
sudo sh -c "cat > /etc/resolver/${INGRESS_DOMAIN} << EOF
nameserver 127.0.0.1
EOF"
```

To test that the DNS resolver is working correctly run:

```
scutil --dns www.${INGRESS_DOMAIN}
```

You should see an entry like the following for your ingress domain:

```
resolver #8
  domain   : educates-local-dev.test
  nameserver[0] : 127.0.0.1
  flags    : Request A records, Request AAAA records
  reach    : 0x00030002 (Reachable,Local Address,Directly Reachable Address)
```

Note that tools like `nslookup` and `dig` do not use the local DNS resolver so don't expect them to show a result. You can instead use `curl` to test a host within the ingress domain. You should get a HTTP 404 response, which will be the default response from the Kubernetes ingress controller, since there will not be any ingress configured to respond to the request.

```
$ curl -v www.educates-local-dev.test
*   Trying 192.168.168.1:80...
* Connected to www.educates-local-dev.test (192.168.168.1) port 80 (#0)
> GET / HTTP/1.1
> Host: www.educates-local-dev.test
> User-Agent: curl/7.79.1
> Accept: */*
> 
* Mark bundle as not supporting multiuse
< HTTP/1.1 404 Not Found
< vary: Accept-Encoding
< date: Fri, 25 Mar 2022 03:07:19 GMT
< server: envoy
< content-length: 0
< 
* Connection #0 to host www.educates-local-dev.test left intact
```

Every local cluster's names resolve to the router address, where the router sends each request on to its cluster. `educates local config init` sets the router address to the IP address of your host. To have the names resolve to another address of your host instead, such as an alias added to a network interface with the `ifconfig INTERFACE alias` command, make it the router address with `educates local router update --address`, as described in [router address](local-router-address).

By default the local DNS resolver will only resolve the domain for the Educates ingress domain. If you want it to resolve other domains and also have them directed to the IP address used for accessing the local Educates cluster, you can also add them in the local Educates config.

```yaml
resolver:
  extraDomains:
  - example.com
```

When you run several local clusters, as described in [Running several local clusters](multiple-local-clusters), the one local DNS resolver serves the names of all of them, each resolving to the router address, where the router sends it to its own cluster. Creating or deleting a local cluster refreshes a running resolver. After changing the `ingress` or `resolver` configuration of a cluster in any other way, or the files of your own described in [names of your own](local-dns-resolver-own-names), run `educates local resolver update` to have the resolver serve it.

Linux systems may already provide a local DNS resolver in which case you can configure it, however how that is done will depend on the Linux distributions.

If the Linux distribution uses a `dnsmasq` server as the local DNS resolver, it should be configured with an entry like the following:

```
address=/educates-local-dev.test/192.168.168.1
```

where your ingress domain is mapped to the IP address of your local machine.

When done with the local environment and you want to delete the local DNS resolver if started on macOS, you can run:

```
educates local resolver delete
```

You will need to manually remove the file you created under `/etc/resolver`.

Note that when using the local DNS resolver on macOS, for it to work relies on DNS resolution within the local Kind Kubernetes cluster being passed through to the macOS system DNS resolution framework. Although this appears to work for Kubernetes Kind clusters running on macOS Intel architecture, it appears not to currently work for macOS ARM architecture. It is believed this may be because Go application binaries compiled using cross compilation do not link and use the macOS DNS frameworks and instead have a native Go implementation which bypasses the macOS `/etc/resolver` based system. If you are using macOS ARM based machines, you will need to have access to a public DNS registry or server where you can instead configure your domains. Using a DNS server on your local network or embedded in your internet router may also not work as it is also suspected that for macOS ARM acrhitecture, a Kubernetes Kind cluster bypasses local DNS servers and connects direct to a public DNS. The only known way around this at present is to override CoreDNS configuration in the Kubernetes cluster.

(local-dns-resolver-own-names)=
DNS names of your own
---------------------

Names that resolve to anything other than a local cluster go in `dnsmasq` configuration files of your own, in the folder `dnsmasq.d` of the data home, such as `~/Library/Application Support/educates/dnsmasq.d` on macOS. The resolver container mounts the folder, and reads every file in it whose name ends in `.conf` after the entries of every local cluster.

The command line tool creates the folder, empty, when it writes the resolver's configuration, and never writes into it, so creating or deleting a local cluster leaves your files as they are.

For example, to resolve `vm.lab.test`, and every name under it, to a virtual machine on `192.168.64.5`, create the file `dnsmasq.d/lab.conf` in the data home holding:

```
address=/vm.lab.test/192.168.64.5
```

Then run `educates local resolver update`, which restarts the resolver so it reads the file. On macOS, a name the resolver serves also needs a file in `/etc/resolver` for it or for a domain it is inside, so for this example create `/etc/resolver/lab.test` with the same entry as for the ingress domain:

```
sudo sh -c "cat > /etc/resolver/lab.test << EOF
nameserver 127.0.0.1
EOF"
```

`educates local resolver view` lists the names of your files with the cluster column set to `-`, and its notes warn when one of your files names a domain a local cluster also serves, in which case the resolver answers the name with both addresses. On macOS they also say when no file in `/etc/resolver` forwards a name to the resolver. With the default cluster on `educates.test` and a named cluster `test2` on `test2.educates.test`, both on the router address `10.10.10.1`, and with the file above, it shows:

```
CLUSTER     ADDRESS      CONFIG
(default)   10.10.10.1   config.yaml
test2       10.10.10.1   clusters/test2/config.yaml

NAME                  CLUSTER     FROM                   NOTE
educates.test         (default)   ingress.domain         -
test2.educates.test   test2       ingress.domain         wins over educates.test (default)
vm.lab.test           -           dnsmasq.d/lab.conf     yours, resolves to 192.168.64.5
```

A resolver deployed by an earlier release of the command line tool does not mount the folder. `educates local resolver update`, and the refresh when a local cluster is created or deleted, still update its configuration, and warn that you need to run `educates local resolver delete` and then `educates local resolver deploy` for it to read your files.

(local-secrets-cache)=
Local secrets cache
-------------------

The `educates local secrets` commands manage a cache of Kubernetes secrets kept in the `secrets` directory of the CLI data home. A deploy of a local configuration copies them into the operator namespace, `educates-installer`, before it installs the operator, so that the operator pod and the platform's custom resources find the certificates and registry credentials of the install there.

Note that a deploy leaves in place, and reports, an `educates-secrets` namespace that an earlier release copied the secrets into. `educates admin platform delete --purge` removes it.

Nothing in Educates uses that namespace, so a workshop whose `spec.environment.secrets` copies a secret from it finds nothing there on a new cluster. Such a workshop can copy one of the image pull secrets of the cluster from the `educates` namespace instead, where the operator copies them.

To pull images from a registry that needs credentials, such as private workshop images or a mirror of the platform images, cache the credentials with:

```
educates local secrets add docker-registry <name> --docker-server <registry> --docker-username <username> --docker-password <password>
```

Then name the secret in `imageRegistry.pullSecrets` of the local configuration. The operator, everything it installs and every workshop then pull images with it, as [configuration settings](configuration-settings) describes.

The cache holds private keys and registry credentials, so it is readable only by you. The CLI creates the `secrets` directory with mode `0700` and writes each file in it with mode `0600`. If the directory has looser permissions, as when an earlier release created it, it is changed to `0700` the next time the CLI writes to the cache.

Certificate authorities are cached in three roles:

* A CA certificate `NAME` holds a CA certificate as `ca.crt`, and no private key. It is copied to the cluster so components can trust the CA.
* A CA root key pair `NAME-root-key-pair` holds the private key of the root CA whose certificate is cached as `NAME`. It is never copied to a cluster, and the cache holds at most one.
* A CA key pair `<domain>-ca-key-pair` holds an intermediate CA minted from the root for one ingress domain, with the intermediate followed by the root as `tls.crt`, the intermediate's private key as `tls.key` and the root as `ca.crt`. It is annotated with its domain and the name of its root, and it is copied to a cluster only when that cluster's ingress domain selects it.

A TLS certificate is a `kubernetes.io/tls` secret holding a certificate that is not a CA, optionally followed by its intermediate certificates, as `tls.crt`, and its private key as `tls.key`. The domains it serves are those of its `*.<domain>` DNS names, and any domain annotation it carries, as secrets cached by version 3 do, is ignored.

(local-secrets-cache-managing)=
Managing cached secrets
-----------------------

The `educates local secrets add ca NAME` command generates a root CA. With `--cert` and `--key` it registers an existing root CA with its private key instead, after checking that the certificate is a CA and that the key matches it. Either way it caches the CA certificate `NAME` and the CA root key pair `NAME-root-key-pair`, and it refuses a second root, naming the existing one.

With `--cert` alone, `educates local secrets add ca NAME` caches only the CA certificate `NAME`, for trust.

The `educates local secrets add tls NAME --cert FILE --key FILE` command caches a wildcard TLS certificate, with any intermediate certificates that follow it in the `--cert` file, and its private key. Both options are required. It refuses a CA certificate, a key that does not match the certificate and a certificate with no `*.<domain>` DNS name.

The command has no `--domain` option, since the certificate serves every domain it has a wildcard DNS name for. A deploy whose ingress domain it covers serves it with the `StaticCertificate` provider and installs no cert-manager.

The `educates local secrets add docker-registry NAME` command caches credentials for a container registry. There is no `add` command for a generic secret. To add one, import it with `educates local secrets import --file FILE` from a YAML file holding the Kubernetes secret, such as one written by `kubectl create secret generic NAME --from-literal=KEY=VALUE --dry-run=client -o yaml`.

The `educates local secrets list` command lists the cached secrets as a table, so you can see what each one is and what a deploy uses it for without reading its YAML. For example, with a generated root CA, the CA key pair minted from it for `workshops.test`, a `mkcert` wildcard certificate for two other domains with the `mkcert` root CA certificate and registry credentials, it shows:

```text
NAME                         TYPE                       DOMAINS                EXPIRES
educates-ca                  CA certificate             any                    2036-10-15
educates-ca-root-key-pair    CA root key pair           any                    2036-10-15
labs-tls                     TLS certificate            demo.test, labs.test   2029-01-15
mkcert-ca                    CA certificate             any                    2035-10-15
registry-credentials         Registry credentials
workshops.test-ca-key-pair   CA intermediate key pair   workshops.test         2036-10-15
```

The `TYPE` column is the role of the secret, decided the same way a deploy decides it. It is one of `CA certificate`, `CA root key pair`, `CA intermediate key pair` for a CA key pair, `TLS certificate`, `Registry credentials` or `Generic`.

A secret to remove from the cache is shown as `invalid`, and the rest of the list still prints. A file that cannot be read or decoded is `invalid`, and `educates local secrets view NAME` says what is wrong with it.

So is a CA certificate with its private key that is neither a CA root key pair nor a CA key pair, such as a CA cached by a 4.0.0 alpha release, which deploys neither use nor copy to a cluster. How to keep using such a CA is described in [CAs cached by alpha releases](local-secrets-cache-alpha-cas).

The `DOMAINS` column is what the secret is valid for. That is every wildcard domain of a TLS certificate, the ingress domain of a CA key pair and the permitted DNS name constraints of a CA certificate or CA root key pair, or `any` when it has none. The `EXPIRES` column is the date in UTC that the certificate expires, or `expired`.

The `educates local secrets view NAME` command shows the details of one cached secret that do not fit the table of `educates local secrets list`, so you can inspect it without decoding its YAML. It never prints key material. It shows the type and domains of the secret as `educates local secrets list` shows them, the file it is cached in and its Kubernetes secret type, and for a CA key pair the ingress domain it was minted for and its root CA.

For each certificate the secret holds, those of `tls.crt` and then those of `ca.crt`, the command shows the common name, the subject, the issuer, the subject alternative names, the times it is valid from and expires, whether it is a CA and its path length, the name constraints of a CA, or `any` when it has none, the serial number and the SHA-256 fingerprint. The times are in UTC, followed by `(expired)` once the certificate has expired.

The command shows whether the secret holds a private key but never the key itself. For registry credentials it shows only the registries, never the usernames or passwords, and for a generic secret only the names of its keys.

For a secret that `educates local secrets list` shows as `invalid`, the command shows why, such as a file that cannot be decoded or a CA cached by a 4.0.0 alpha release, and the `educates local secrets remove` command that removes it. For a CA cached by an alpha release it first says to register the CA as the root CA under another name with `educates local secrets add ca ROOT --cert FILE --key FILE`, as [CAs cached by alpha releases](local-secrets-cache-alpha-cas) describes, since removing the secret removes the CA's private key. Naming a secret the cache does not hold is an error.

For example, for the CA key pair of the list above, it shows:

```text
Name:                  workshops.test-ca-key-pair
Type:                  CA intermediate key pair
Location:              /Users/dev/Library/Application Support/educates/secrets/workshops.test-ca-key-pair.yaml
Secret type:           kubernetes.io/tls
Domains:               workshops.test
Ingress domain:        workshops.test
Root CA:               educates-ca

Certificate (tls.crt, 1 of 2):
  Common name:         workshops.test
  Subject:             CN=workshops.test,O=Educates
  Issuer:              CN=educates-dev-ca (educates-ca),O=Educates
  Valid from:          2026-10-15 12:44:58 UTC
  Expires:             2036-10-15 13:44:58 UTC
  CA:                  yes, path length 0
  Name constraints:    permitted: workshops.test; excluded: 0.0.0.0/0, ::/0
  Serial:              E4:B1:7D:82:B5:1F:FD:51:FB:12:76:24:DA:53:54:5A
  SHA-256 fingerprint: 1A:BB:05:B8:CE:B2:03:2E:9A:85:70:A1:49:45:E1:FB:AD:17:F1:DD:15:83:52:22:A3:78:EF:08:8C:93:98:CA

Certificate (tls.crt, 2 of 2):
  Common name:         educates-dev-ca (educates-ca)
  Subject:             CN=educates-dev-ca (educates-ca),O=Educates
  Issuer:              CN=educates-dev-ca (educates-ca),O=Educates
  Valid from:          2026-10-15 12:44:58 UTC
  Expires:             2036-10-15 13:44:58 UTC
  CA:                  yes, no path length limit
  Name constraints:    any
  Serial:              60:F2:29:3C:7D:3B:5B:A4:E3:16:F6:C2:13:0E:66:E7
  SHA-256 fingerprint: FA:23:02:9D:7C:33:95:E4:BF:5B:49:E2:AB:A7:59:42:52:41:2F:5D:DD:57:E7:53:A5:23:A8:9B:39:88:44:6B

Certificate (ca.crt):
  Common name:         educates-dev-ca (educates-ca)
  Subject:             CN=educates-dev-ca (educates-ca),O=Educates
  Issuer:              CN=educates-dev-ca (educates-ca),O=Educates
  Valid from:          2026-10-15 12:44:58 UTC
  Expires:             2036-10-15 13:44:58 UTC
  CA:                  yes, no path length limit
  Name constraints:    any
  Serial:              60:F2:29:3C:7D:3B:5B:A4:E3:16:F6:C2:13:0E:66:E7
  SHA-256 fingerprint: FA:23:02:9D:7C:33:95:E4:BF:5B:49:E2:AB:A7:59:42:52:41:2F:5D:DD:57:E7:53:A5:23:A8:9B:39:88:44:6B

Private key:           present
```

The `educates local secrets remove NAME` command removes a secret from the cache and prints a line for each secret it removes. Removing a root CA, named by its CA certificate `NAME` or by its CA root key pair `NAME-root-key-pair`, removes both together with every CA key pair minted from the root, so no CA material of that root stays in the cache.

To replace the root, remove it and then register the new one with `educates local secrets add ca`. Note that the old root certificate has to be removed from your operating system trust store separately.

The `educates local secrets export` command prints the cached secrets, or the one named, as YAML, including any private keys they hold. With `--pem` it prints only the certificates of the named secret as PEM and never a private key, whatever the secret holds.

For a CA, `--pem` prints the root certificate, which is what you import into a trust store. That is the CA's own certificate for a CA certificate, a CA root key pair or an `invalid` CA cached by a 4.0.0 alpha release, and the root for a CA key pair. For a TLS certificate it prints the certificate and its chain.

The `educates local secrets export` command goes by the type `educates local secrets list` shows for the secret, so a secret of any other type, such as registry credentials or a generic secret, has no certificate to print.

The `educates local secrets import --file FILE` command adds the secrets in a YAML file, such as the output of `educates local secrets export`, to the cache, replacing cached secrets of the same names. Like `add ca`, it keeps the cache to one root CA. It refuses a file holding a CA root key pair when the cache already holds a different root, naming the existing one, and a file holding more than one root.

Importing the root the cache already holds is allowed. The file is checked before anything is written, so a refused import leaves the cache unchanged.

The `educates local secrets sync` command copies the cached secrets into the operator namespace of the cluster, `educates-installer`, the same way a deploy does, creating the namespace when it is missing. If you install the operator yourself with the output of `educates admin platform render`, run it before you do.

The `educates local secrets sync` command never copies a CA root key pair, and it copies a CA key pair only for the `ingress.domain` of the local configuration, minting it first when it is missing or stale. Without a local configuration it copies no CA key pair, and neither does it for a local configuration whose TLS ends at the router, as described in [TLS ended at the router](local-router-tls-termination).

When the certificates of the local configuration cannot be decided, such as for a secure `ingress.domain` with neither a root CA nor a wildcard certificate for it cached, `educates local secrets sync` warns why. It still copies every secret that holds no CA private key, such as registry credentials, while a deploy of that configuration fails.

(local-secrets-cache-alpha-cas)=
CAs cached by alpha releases
----------------------------

The 4.0.0 alpha releases cached a CA as a `kubernetes.io/tls` secret holding the CA certificate and its private key, under a name that is neither a CA root key pair nor a CA key pair. Such a secret is not migrated automatically. `educates local secrets list` shows it as `invalid`, and deploys neither use it nor copy it to a cluster.

To keep using the CA, for example because you already imported it into your operating system trust store, register it as the root CA, then remove the old entry. With `NAME` the name of the old entry and `ROOT` a name for the root CA other than `NAME`, such as `educates-ca`, run:

```
educates local secrets export NAME --pem > NAME.crt
educates local secrets export NAME | awk '$1 == "tls.key:" {print $2}' | base64 --decode > NAME.key
educates local secrets add ca ROOT --cert NAME.crt --key NAME.key
rm NAME.key
educates local secrets remove NAME
```

This exports the certificate and key of the old entry, registers them as the root CA, deletes the exported key and removes the old entry.

If the CA was the root CA of `mkcert`, register it straight from `mkcert` instead, then remove the old entry:

```
educates local secrets add ca ROOT --cert "$(mkcert -CAROOT)/rootCA.pem" --key "$(mkcert -CAROOT)/rootCA-key.pem"
educates local secrets remove NAME
```

The cache holds one root CA, so if you cached a CA for each of several domains, register only one of them and remove the others with `educates local secrets remove`. Deploys for their domains then mint their CAs from the root. Remove those CAs from your trust store too.

Note that a local cluster created by an alpha release received the CA's private key and still holds it, so delete and recreate it with `educates local cluster delete` and `educates local cluster create`.

Local image mirrors
-------------------

A local image mirror acts as a proxy for a remote container registry. When you configure a mirror, images pulled from the remote registry are cached locally, so subsequent pulls are faster and do not consume external bandwidth. This is especially useful for large images, for repeated CI/CD runs and when working in environments with limited or expensive internet access.

(local-mirrors-file)=
Declaring mirrors for every cluster
-----------------------------------

The registry mirrors your local clusters use are declared once, in the file `mirrors.yaml` in the data home, such as `~/Library/Application Support/educates/mirrors.yaml` on macOS. The file serves every local cluster, and when you create or start a cluster, Educates deploys any mirror the file declares which does not exist yet, and links every mirror to every node of the cluster. This ensures that all image pulls for the mirrored registries are routed through your local mirror, improving speed and reliability.

[`educates local mirror deploy`](local-mirror-deploy) records a mirror in the file, creating it the first time, and [`educates local mirror delete`](local-mirror-delete) removes it, so a mirror stays declared until you delete it. A file the commands wrote, or one you wrote yourself, looks like this:

```yaml
# yaml-language-server: $schema=https://schemas.educates.dev/cli/v1alpha1/EducatesLocalMirrors.json
apiVersion: cli.educates.dev/v1alpha1
kind: EducatesLocalMirrors
registryMirrors:
- mirror: ghcr.io
- mirror: docker.io
  url: registry-1.docker.io
  username: my-dockerhub-user
  password: my-dockerhub-token
```

This example mirrors GitHub Container Registry as well as Docker Hub. Each entry names in `mirror` the registry the mirror serves, as image references name it, and the file declares each mirror once.

The entry for Docker Hub has an alternate `url` for the remote registry the mirror pulls from, which otherwise defaults to the name in `mirror`, and a `username` and `password` for Docker Hub, which prevent image pull throttling. Since the file can hold such credentials, the command line tool writes it readable only by you, and you should keep it that way.

The first line points an editor with a YAML language server at the schema of the file, so it validates the file and completes its fields, and `educates local config explain registryMirrors --kind mirrors` describes every field.

You can also edit `mirrors.yaml` by hand, to add a mirror, or to change one before its container exists. The mirror commands rewrite only the entry of the mirror they act on. A new entry goes at the end, and the other entries, their order and your comments are kept as they were.

Without the file, no mirror is declared. If the file does not load, such as when it has a field the `EducatesLocalMirrors` kind lacks or declares a mirror twice, `educates local cluster create`, `educates local cluster start` and the `educates local mirror` commands fail before they change anything, with an error naming the file and why.

To create a cluster with the mirrors the file declares, run:

```
educates local cluster create
```

This will deploy the cluster and all declared mirrors automatically. Any other mirror container which already exists, such as one an earlier version of the command line tool deployed without recording it, is linked into the cluster as well. When you run [several local clusters](multiple-local-clusters), they share `mirrors.yaml` and the mirror containers.

(local-mirrors-move)=
Mirrors in a cluster's configuration
------------------------------------

A cluster's configuration declares no mirrors. If a configuration in the data home still has `cluster.registryMirrors`, or `target.cluster.registryMirrors` in an `EducatesConfig`, the first command that reads it moves the mirrors to `mirrors.yaml`, once. This applies to the default cluster's `config.yaml` and to a named cluster's `clusters/<name>/config.yaml`.

The command writes the entries into `mirrors.yaml`, creating it when it does not exist yet. It then keeps the previous configuration beside it as `config.yaml.bak`, readable only by you since it holds the mirrors' passwords, and removes `cluster.registryMirrors` from the configuration, keeping the rest of the file and its comments.

An existing backup is never overwritten. When `config.yaml.bak` exists, the backup is named with the time instead, such as `config.yaml.20261113-214120.bak`. The command prints a note, and goes on with the configuration as moved:

```
note: moved cluster.registryMirrors of /Users/me/Library/Application Support/educates/config.yaml to /Users/me/Library/Application Support/educates/mirrors.yaml, which declares the registry mirrors of every local cluster: ghcr.io, docker.io. The previous config is kept as /Users/me/Library/Application Support/educates/config.yaml.bak.
```

If `mirrors.yaml` already records a mirror with the same URL and username, the entry there is left as it is, password included, and the note says so. If it records the mirror with another URL or username, the move stops before anything is written, with an error naming the mirror and both values, and the configuration stays as it was until the two agree.

A configuration outside the data home, given with `--config`, is never rewritten. It fails to load with an error showing the `educates local mirror deploy` command that records each of its mirrors, without their passwords:

```
/Users/me/educates/my-config.yaml: cluster.registryMirrors was removed: registry mirrors are now declared once, for every local cluster, in /Users/me/Library/Application Support/educates/mirrors.yaml, which 'educates local mirror deploy' and 'educates local mirror delete' write. Record the registry mirrors of this config there with:

  educates local mirror deploy ghcr.io
  educates local mirror deploy docker.io --url registry-1.docker.io --username my-dockerhub-user

adding --password <password> to the command of docker.io, which the config gives a password, and remove cluster.registryMirrors from the config
```

Run those commands, adding `--password` with the password where the configuration has one, and remove `cluster.registryMirrors` from the configuration.

(local-mirror-deploy)=
Deploying a local registry mirror
---------------------------------

To deploy a local mirror for a remote registry, use the following command:

```
educates local mirror deploy ghcr.io
```

This creates a mirror for GitHub Container Registry (`ghcr.io`). The name of the mirror is also used as the URL of the remote registry, but you can give another remote registry URL to mirror with `--url`.

The mirror is linked to every node of every local cluster, as described in [running several local clusters](multiple-local-clusters), and a warning names any node which is not running and so could not be linked. A cluster which is stopped gets the mirror when you start it.

Optionally, you can also provide credentials, via `--username` and `--password`, for authenticating to the remote registry. Use these if you are mirroring a private registry, or to provide DockerHub credentials to avoid request throttling.

Note that a mirror caches the images of a remote registry only when the registry serves its tokens from its own host, as `ghcr.io`, `quay.io` and `registry.k8s.io` do. This is because the mirror requests tokens only from the host it pulls from, so that the credentials you give it never reach another host. Docker Hub, which serves its tokens from `auth.docker.io`, is the one exception.

If a remote registry serves its tokens from another host, as `registry.gitlab.com` and `docker.elastic.co` do, a mirror of it caches nothing, and the nodes pull its images from the registry itself.

The Kyverno cluster service pulls its images from `reg.kyverno.io`, which serves the images `ghcr.io` holds. If you want a mirror to cache them, you can deploy it for `reg.kyverno.io` with `ghcr.io` as its URL:

```
educates local mirror deploy reg.kyverno.io --url ghcr.io
```

The command records the mirror in [`mirrors.yaml`](local-mirrors-file) before it deploys the container, creating the file the first time, with the mirror's name, and its `url`, `username` and `password` when you give them. Every local cluster you create or start later needs the mirrors the file declares, so the mirror stays until you delete it. A cluster created later gets it, and should its container go, the next `educates local cluster create` or `educates local cluster start` deploys it again.

If `mirrors.yaml` already records the mirror, running the command again keeps the recorded entry. If the file records it with another `--url` or `--username`, or its container already exists with another URL or username, the command refuses it, with an error saying to run `educates local mirror delete` first.

Given the same URL and username with another `--password`, the command records the new password, and warns that the mirror's existing container keeps the password it was created with until you delete the mirror and deploy it again. Without `--password`, the recorded password is kept, and is the one a new container gets.

To clear the images a mirror has cached, delete the mirror, which removes its contents, then deploy it again with this command. Give its `--url`, `--username` and `--password` again, since deleting the mirror removes it from `mirrors.yaml`.

If you upgrade the command line tool, a mirror which already exists keeps the image it was created with. To move it to the image of the new version, delete the mirror and deploy it again in the same way.

(local-mirror-delete)=
Deleting a local registry mirror
--------------------------------

To delete a local registry mirror, run:

```
educates local mirror delete ghcr.io
```

This will remove the mirror from `mirrors.yaml`, keeping the rest of the file as it was, then stop and remove the mirror container, with the images it cached, and clean up the configuration from every running node of every local cluster. Since the mirror is no longer declared, it stays deleted, and no local cluster created or started later deploys it again.

If `mirrors.yaml` records a mirror which has no container, such as one whose container you removed with Docker, the mirror is removed from the file, and the command says so:

```
✓ delete registry mirror ghcr.io: removed registry mirror ghcr.io from /Users/me/Library/Application Support/educates/mirrors.yaml; it had no container
```

Naming a mirror which `mirrors.yaml` does not record, and which has no container, is an error.

(local-mirror-list)=
Listing the local registry mirrors
----------------------------------

To see the registry mirrors, run:

```
educates local mirror list
```

The list has a row for each mirror whose container exists, and for each mirror `mirrors.yaml` declares, and the `DECLARED` column says whether `mirrors.yaml` declares it:

```
NAME        URL                    USERNAME            STATUS       CONTAINER_NAME                       DECLARED
docker.io   registry-1.docker.io   my-dockerhub-user   Up 2 hours   educates-registry-mirror-docker.io   yes
ghcr.io     ghcr.io                                    missing                                           yes
quay.io     quay.io                                    Up 2 hours   educates-registry-mirror-quay.io     no
```

If the container of a declared mirror is missing, as for `ghcr.io` here, the mirror shows the status `missing` with the URL and username `mirrors.yaml` declares, and the next `educates local cluster create` or `educates local cluster start` creates it.

A mirror which is not declared, such as `quay.io` here, has a container that `mirrors.yaml` does not record. It may be one an earlier version of the command line tool deployed, or one you removed from the file by hand, and it is gone once you delete it. To record it, run `educates local mirror deploy` for it with the URL and username it shows.

If `mirrors.yaml` does not load, the command fails, naming the file and why.

(multiple-local-clusters)=
Running several local clusters
------------------------------

The cluster `educates local cluster create` makes is the default local cluster. Next to it you can run any number of named local clusters, for example to test two builds of Educates side by side, or one workshop against both. Each named cluster is a Kind cluster of its own, `educates-<name>`, with the kube context `kind-educates-<name>` and its own configuration.

A named cluster needs no host address of its own, no address alias on the host and no `sudo`, since the router serves every cluster on the one [router address](local-router-address), each at its own domain. A named cluster therefore takes a name, and optionally a domain, and nothing else.

Every cluster shares the local image registry on `localhost:5001`, so an image you push there once can be pulled by any of them. Every registry mirror is linked into every cluster too, since `mirrors.yaml` in the data home declares the mirrors once for all of them.

To create a named cluster called `test2`, run:

```
educates local cluster create --local-cluster test2
```

When the named cluster has no configuration yet, this writes one to `clusters/test2/config.yaml` in the data home, which declares nothing but `ingress.domain` when you add `--domain`. It then creates the Kind cluster `educates-test2` and installs Educates into it, while the default cluster keeps running. The router serves the new cluster at `test2.<router address with dashes>.nip.io`, as described in [ingress domain of a named cluster](multiple-local-clusters-ingress-domain) below.

The install always targets the cluster just created, through its own kube context, whatever `KUBECONFIG` or the current kube context say. A `--domain` that disagrees with an existing configuration fails, since the option only writes a missing configuration and never changes one.

You can also supply the configuration with `--config`, in which case the file supplies the configuration and `--local-cluster` the name of the cluster. The command then makes the cluster's folder `clusters/test2/` in the data home, so the cluster counts as a local cluster, without copying the file into it.

The `educates local cluster create`, `delete`, `start`, `stop` and `status` commands act on the cluster `--local-cluster` names. To act on one cluster for every command in a terminal, set the `EDUCATES_LOCAL_CLUSTER` environment variable instead:

```
export EDUCATES_LOCAL_CLUSTER=test2
educates local cluster status
```

The `--local-cluster` option takes precedence over the environment variable, and an empty value, as in `--local-cluster=`, selects the default cluster even when the variable is set. With neither, the commands act on the default cluster. A cluster name is a lowercase DNS label of at most 31 characters.

Deleting a named cluster with `educates local cluster delete --local-cluster test2` deletes its Kind cluster and keeps its configuration, so you can create it again with just `--local-cluster test2`. It also removes the CA key pair of the cluster's ingress domain from the local secrets cache, unless another local cluster, running or stopped, uses it.

The `--all` option also deletes the local image registry, the DNS resolver, the registry mirrors and the router that every cluster shares, but only once no other local cluster remains, running or stopped. While another one does, `--all` deletes the selected cluster, keeps the shared containers and names the clusters still using them, so the containers go with the last cluster you delete with `--all`.

Selecting a cluster also decides which cluster the `educates cluster` and `educates admin` commands act on, as [commands that follow the selected cluster](local-cluster-kube-context) describes.

(multiple-local-clusters-ingress-domain)=
Ingress domain of a named cluster
---------------------------------

With no `ingress.domain` in its configuration, a named cluster takes its name under the `nip.io` name of the [router address](local-router-address), with dashes, such as `test2.10-10-10-1.nip.io` for the cluster `test2` and the router address `10.10.10.1`, under the default cluster's `10-10-10-1.nip.io`. `ingress.insecure` defaults to true, so the cluster is served over plain HTTP with no certificate authority to manage. As `nip.io` names only IPv4 addresses, a router address that is an IPv6 address leaves every cluster needing an `ingress.domain` of its own.

To use a domain of your own, pass `--domain` when you create the cluster, or set `ingress.domain` in its configuration. A named cluster can use a subdomain of the default cluster's domain:

```
educates local cluster create --local-cluster test2 --domain test2.educates.test
```

As for the default cluster, a domain of your own is served over HTTPS and needs a CA in the local secrets cache, as described in [custom ingress domain](custom-ingress-domain).

The router sends every name under a cluster's domain, and under each of its `resolver.extraDomains`, to that cluster. When several domains match a name, the most specific one wins, as it does for the DNS resolver. With the default cluster on `educates.test` and `test2` on `test2.educates.test`, `workshop.test2.educates.test` reaches `test2`, and `workshop.educates.test` the default cluster.

An `EducatesConfig` with `target.provider: kind` can also serve as a named cluster's configuration. It gets no `nip.io` fallback, and its domain is the one its custom resources declare.

(multiple-local-clusters-domain-clash)=
Domains that clash
------------------

Local clusters don't clash on addresses, since every cluster is served through the router, on the router address, and Kind nodes publish no ports on your host. The only thing two clusters can clash on is a domain, since a name leads to one cluster only.

If another local cluster, running or stopped, already claims the ingress domain of a cluster, or one of its `resolver.extraDomains`, `educates local cluster create` and `educates local cluster start` refuse to create or start the cluster, and name the other cluster. They refuse before they touch the Kind cluster. A subdomain of another cluster's domain is no clash.

A cluster created by an earlier release of the command line tool still publishes ports 80 and 443 from its node, and creating the router fails while one exists, naming it, so delete such a cluster and create it again.

DNS resolver for several clusters
---------------------------------

One local DNS resolver serves every local cluster, and it has no settings of its own. Each cluster contributes its names, its ingress domain and its `resolver.extraDomains`, which resolve to the router address, as described in [Local DNS resolver](local-dns-resolver). Names that resolve to anything other than a local cluster, such as a virtual machine, go in files of your own in the data home's `dnsmasq.d` folder, as described in [names of your own](local-dns-resolver-own-names).

The `educates local resolver deploy`, `update` and `view` commands always cover every cluster, and take no `--local-cluster` option. The `--domain` option of `educates local resolver deploy` overrides the domain of the default cluster only.

To see what the resolver serves, run `educates local resolver view`. Its first table has a row for each cluster, with the address its names resolve to, which is the router address, and the cluster's configuration file.

Its second table has a row for each name, with its cluster and where the name comes from. That is `ingress.domain`, the `nip.io` name of the router address, including a named cluster's name under it, `resolver.extraDomains` or one of your files. Its notes say when a name is covered by a broader name of the same cluster, and when it wins over another cluster's broader name, as `test2.educates.test` does over `educates.test`.

In the resolver's configuration file, `dnsmasq.conf` in the data home, each cluster's entries start with a comment naming the cluster, its configuration file and the router address its names resolve to:

```
# Default local cluster (config.yaml): 10.10.10.1, the router address
address=/educates.test/10.10.10.1

# Local cluster test2 (clusters/test2/config.yaml): 10.10.10.1, the router address
address=/test2.educates.test/10.10.10.1

# Your own entries: dnsmasq.d/*.conf
conf-dir=/etc/dnsmasq.d/,*.conf
```

A named cluster is served while its Kind cluster exists. Creating or deleting a cluster refreshes a resolver that is already running, adding or removing that cluster's domains, so you don't need to run `educates local resolver update` yourself.

If the resolver can't be refreshed, the command warns and still succeeds, since the cluster has been created or deleted by then. In that case, fix the cause the warning names and run `educates local resolver update`.

If another cluster's configuration does not load, such as a named cluster's configuration you edited to declare two control-plane nodes, or the resolver can't use it, it is left out with a warning naming its file. It does not stop `educates local cluster create` from creating a different cluster, nor the resolver commands and the refreshes from serving every other cluster. If the configuration of the cluster being created does not load, or that of the default cluster for the resolver commands, the command still fails.

The resolver answers a name from the most specific domain it serves, so a named cluster can use a subdomain of the default cluster's domain. With the default cluster on `educates.test` and the named cluster `test2` created with `--domain test2.educates.test`, names under `test2.educates.test` reach `test2`, and every other name under `educates.test` still reaches the default cluster, through the resolver and the router alike.

Two clusters claiming the same domain is an error that names both. The resolver commands report it, and `educates local cluster create` and `start` refuse it before they touch the Kind cluster, as described in [domains that clash](multiple-local-clusters-domain-clash) above.

On macOS, the file `/etc/resolver/educates.test` you created for the default cluster's domain also covers its subdomains, so a named cluster on `test2.educates.test` needs no new file. A named cluster on a domain outside the ones you already resolve, such as `workshops.example.test`, needs a file of its own, `/etc/resolver/workshops.example.test`, with the same `nameserver 127.0.0.1` entry. A cluster on its `nip.io` domain needs neither, since `nip.io` names resolve through public DNS.

Registry and mirrors shared by every cluster
--------------------------------------------

Every local cluster pulls from the one local image registry and the one set of registry mirror containers, so the commands which manage them take no `--local-cluster` option and act on every local cluster. `educates local registry deploy` configures every node of every cluster to pull from the registry, and inside each cluster, through its own kube context, points the `registry` Service and the `local-registry-hosting` ConfigMap at it.

`educates local mirror deploy` records the mirror in `mirrors.yaml` and links it into every node of every running local cluster, and `educates local mirror delete` removes it from `mirrors.yaml` and unlinks it from every one of them.

A node which is not running can't be configured, and the deploy commands warn about it. Run `educates local registry deploy` again once its cluster runs. A mirror needs nothing more, since starting the cluster links it.

Every registry mirror container which exists is linked into every local cluster, whether `mirrors.yaml` declares it or not. `educates local cluster create` and `educates local cluster start` link every one of them into every node of the cluster, so a mirror reaches a cluster created later, and a cluster which was stopped when the mirror was deployed gets it when it starts.

Linking a mirror which a node already has writes the same configuration again. If a mirror can't be linked into a node, a warning is shown and that node pulls from the registry directly. A node which has a mirror's configuration tries the mirror first and then the registry the image names, so it still pulls when the mirror's container is stopped or deleted.

Every local cluster needs the mirrors [`mirrors.yaml`](local-mirrors-file) declares. When a declared mirror's container doesn't exist yet, `educates local cluster create` and `educates local cluster start` create it first. When an earlier create or start, or `educates local mirror deploy`, already created it, they reuse that container.

The container keeps the URL and username it was created with. If you then edit the mirror in `mirrors.yaml` by hand to another `url` or `username`, `educates local cluster create` fails before the Kind cluster is created, and `educates local cluster start` before the nodes start. The error names `mirrors.yaml`, the mirror, the values its container has and the values the file declares.

Either declare the mirror as its container has it, or delete the mirror with `educates local mirror delete`, which unlinks it from every cluster and removes it from `mirrors.yaml`, then deploy it with the new values with `educates local mirror deploy`. Note that a different `password` can't be seen on the container, so it is not detected, and the mirror keeps the password it was created with until you delete it.

Since `educates local mirror delete` removes the mirror from `mirrors.yaml` as well as its container, a deleted mirror stays deleted, and no local cluster created or started later deploys it again, as [deleting a local registry mirror](local-mirror-delete) describes.

Listing the local clusters
--------------------------

To see every local cluster, run:

```
educates local cluster list
```

This lists the default cluster, shown as `(default)`, and every named cluster, whatever `--local-cluster` or `EDUCATES_LOCAL_CLUSTER` select. The [router address](local-router-address), where every local cluster is reached, comes first, once, above the table.

Each row has the cluster's state, its number of nodes, its Kubernetes version, its ingress domain and its kube context. The state is `running`, `stopped` or `partly running` when only some nodes of a multi-node cluster run.

The number of nodes counts the cluster's control-plane and worker nodes, running or not, the nodes `kubectl get nodes` lists. `educates local cluster status --local-cluster <name>` shows each one with its labels and taints.

The Kubernetes version, such as `v1.36.4`, is the one the cluster's node image holds, chosen with `--kubernetes-version` or `--kind-cluster-image` when the cluster was created. Like the other columns, it is shown for a stopped cluster too, and it shows as `-` when it can't be read from the cluster's control-plane node.

The domain is the one the DNS resolver serves for the cluster, which is the domain its configuration declares, or else its `nip.io` name of the router address. It shows as `-` when the cluster has none, as for an `EducatesConfig` whose custom resources declare no domain. A configuration that does not load, such as one declaring two control-plane nodes, leaves the domain as `-` and is reported in a warning after the list.

Only the Kind clusters the command line tool manages are local clusters. These are the Kind cluster `educates`, and a Kind cluster `educates-<name>` whose folder `clusters/<name>/` exists in the data home. A Kind cluster you created yourself is left out of the list and ignored by every check, even when its name starts with `educates-`.

The `educates local cluster delete`, `start`, `stop` and `status` commands also leave such a cluster alone. Given the name of a cluster whose folder the data home does not hold, such as `--local-cluster foo` beside a Kind cluster `educates-foo` you created, they refuse with an error saying so.

Configuration of a named cluster
--------------------------------

To write a named cluster's configuration without creating the cluster, for example to change it before you first create the cluster, run `educates local config init` with the same options:

```
educates local config init --local-cluster test2
```

A named cluster needs nothing more, and `--domain` is optional. As for the default cluster, `educates local config init` refuses to replace an existing configuration unless you add `--force`. The `--defaults` option writes only the default cluster's configuration, while `educates local config view --local-cluster test2` shows the defaults a named cluster takes.

The `educates local config get`, `set`, `view` and `edit` commands also select a cluster with `--local-cluster` or the `EDUCATES_LOCAL_CLUSTER` environment variable, and act on that cluster's configuration, or on the default cluster's with neither. For example, to give the named cluster `test2` a domain of its own:

```
educates local config set --local-cluster test2 ingress.domain test2.educates.test
```

As for the default cluster, `educates local config set` and `edit` refuse a change that breaks the rules of a local cluster's configuration, such as a second control-plane node, and `educates local config view` shows the cluster's name under the `nip.io` name of the router address as the domain when the configuration sets none.

To remove a named cluster's configuration once you no longer need the cluster, delete the cluster first and then its configuration:

```
educates local cluster delete --local-cluster test2
educates local config delete --local-cluster test2
```

`educates local config delete` removes the folder `clusters/test2` of the data home, which holds the cluster's configuration and its Kind configuration file. It refuses while the Kind cluster `educates-test2` exists, and it never deletes the default cluster's configuration.

(local-cluster-kube-context)=
Commands that follow the selected cluster
-----------------------------------------

Kind makes the cluster it created last the current context of your kubeconfig. Without a cluster selected, the commands that act on a cluster through a kube context use the current context, so they follow whichever cluster was created last, or whichever context you last switched to with `kubectl config use-context`.

When you select a cluster with `--local-cluster` or `EDUCATES_LOCAL_CLUSTER`, these commands act on that cluster's kube context instead, `kind-educates` for the default cluster and `kind-educates-<name>` for a named one:

* The `educates cluster workshop`, `educates cluster portal` and `educates cluster session` commands, and their aliases such as `educates deploy-workshop` and `educates serve-workshop`.
* `educates admin platform deploy`, `educates admin platform delete`, `educates admin diagnostics collect` and `educates admin lookup kubeconfig`.
* `educates local secrets sync`.

So a terminal set to one cluster stays on it, whichever cluster Kind created last. In a terminal where you ran:

```
export EDUCATES_LOCAL_CLUSTER=test2
educates cluster workshop deploy
```

the workshop is deployed to the cluster `educates-test2`, while in a terminal without the variable the same command deploys it to the current context.

The `--context` option takes precedence over both `--local-cluster` and `EDUCATES_LOCAL_CLUSTER`, so a command given `--context` acts on the context it names. Selecting a cluster never changes the current context of your kubeconfig, which `kubectl` keeps using.

The context of a selected cluster is looked up in the kubeconfig file `educates local cluster create` writes it into. That is the file `--kubeconfig` names, and otherwise `~/.kube/config`, whatever the `KUBECONFIG` environment variable says.

A terminal whose `KUBECONFIG` leaves out `~/.kube/config` therefore still reaches a selected local cluster. Without a cluster selected, the commands read `KUBECONFIG`.

With `--local-config`, `educates admin platform deploy` and `educates admin platform render` read the configuration of the selected cluster, which is `config.yaml` in the data home for the default cluster and `clusters/<name>/config.yaml` for a named one. This lets you redeploy one cluster from its configuration without touching the others:

```
educates admin platform deploy --local-config --local-cluster test2
```

With `--config`, `educates admin platform deploy` installs the file you name into the selected cluster. `educates admin platform render` talks to no cluster, so `--local-cluster` only selects the configuration it renders, and cannot be combined with `--config`. `educates admin platform delete` reads no configuration, so for it `--local-cluster` only selects the cluster to remove Educates from.

`educates local secrets sync` copies into the selected cluster the cached secrets its configuration needs. It copies the CA key pair for its ingress domain when the cluster is served over HTTPS, and no CA key pair for a named cluster on its name under the `nip.io` name of the router address, which is served over plain HTTP. Without a cluster selected, it reads the default cluster's configuration and copies into the current context.

Serving a workshop to several clusters
--------------------------------------

`educates cluster workshop serve` serves a workshop's instructions from your local system to the workshop sessions of a cluster, so that an edit shows in the sessions as you make it. It serves the local cluster you select with `--local-cluster` or `EDUCATES_LOCAL_CLUSTER`. With none selected, it serves the local cluster whose kube context it reaches its cluster through, which is the context `--context` names, or else the current context.

`kind-educates` is the default cluster's context, and `kind-educates-<name>` the context of the named cluster `<name>`. To serve one workshop to two clusters at once, run the command in two terminals, selecting a cluster in each, the default cluster with an empty `--local-cluster=`:

```
educates cluster workshop serve --patch-workshop --local-cluster=
```

```
educates cluster workshop serve --patch-workshop --local-cluster test2
```

When the command serves a local cluster, its defaults change, so that two serves do not compete for the same ports. The proxy that workshop sessions connect to listens on the [router address](local-router-address), such as `10.10.10.1`, instead of on `0.0.0.0`, every host address. This is because a cluster's sessions reach your host through a loopback service under the cluster's ingress domain, `localhost.<domain>`, which resolves to the router address.

As every local cluster shares that address, the proxy listens on a port that is free on the router address, chosen for each run, instead of on port 10081, and `--patch-workshop` patches the workshop with that port. The command prints the address and port the proxy listens on. The Hugo server, which renders the instructions, listens on a free port the operating system picks, instead of on port 1313.

The `--local-host`, `--local-port`, `--proxy-port` and `--hugo-port` options still take precedence when you give them. A workshop is patched with the `--local-port` you give, unless you also give `--proxy-port`, and a workshop definition you configured yourself to reach the proxy on port 10081 needs `--local-port 10081`. With `--patch-workshop`, both commands use the access token the command line tool keeps in the data home.

When the command serves no local cluster, as for a remote cluster or a Kind cluster you created yourself, it listens on `0.0.0.0` and port 10081, with the Hugo server on port 1313.

Using a second data home
------------------------

The `EDUCATES_CLI_DATA_HOME` environment variable moves the data home, where the command line tool keeps its configuration and local secrets cache, but it is not a way to run several local clusters. A second data home still creates the Kind cluster `educates`, binds the same host ports and manages the same registry, resolver and mirror containers as the first, so the two collide. Use named clusters instead, which share one data home.

Customizing local pod and service CIDRs
---------------------------------------

If you need to modify the pod and service CIDRs for the local Kind cluster, you can do so by editing the local cluster configuration using the command `educates local config edit` and adding the following configuration:

```yaml
cluster:
  networking:
    podSubnet: 10.244.0.0/16
    serviceSubnet: 10.96.0.0/12
```

(local-cluster-nodes)=
Clusters with several nodes
---------------------------

By default the local Kind cluster has a single node. If you want a cluster with several nodes, for example to try a workshop which schedules its workloads across pools of nodes, declare every node of the cluster in the `cluster.nodes` list of the local configuration:

```yaml
cluster:
  nodes:
  - role: control-plane
  - role: worker
    labels:
      tier: frontend
  - role: worker
    labels:
      tier: backend
    taints:
    - key: dedicated
      value: backend
      effect: NoSchedule
```

Each node has a `role` of `control-plane` or `worker` and optional Kubernetes node `labels`. A worker node can also have `taints`, each with a `key`, an optional `value` and an `effect` of `NoSchedule`, `PreferNoSchedule` or `NoExecute`.

The list must hold exactly one `control-plane` node, which is the node the router sends the cluster's names to. It can't have taints, since Envoy serves the cluster's ports 80 and 443 from it, and in a cluster with workers Kind already keeps other workloads off it. `educates local cluster create`, `educates local config edit` and `educates local config set` refuse a list with no control-plane node, with more than one or with taints on it, and `educates local config view` says why the cluster can't use it.

Every node pulls from the local image registry and the registry mirrors, and `educates local cluster stop` and `educates local cluster start` stop and start every node. To see the nodes with their roles, labels and taints, run `educates local cluster status`, as described in [checking the cluster](local-cluster-status).

(lookup-service-service-overview)=
Service Overview
================

The Educates lookup service provides a centralized REST API for managing and accessing workshop sessions across multiple Educates training portals and Kubernetes clusters. Rather than interacting with individual training portals directly, a custom front end portal can use the lookup service as a single entry point for discovering available workshops and requesting workshop sessions.

When to use the lookup service
------------------------------

The Educates training portal provides its own web interface for end users to browse and launch workshops. It also exposes a REST API which a custom front end portal can use to integrate workshop access into an existing web site. For details of the training portal REST API, see the [Portal REST API](../portal-rest-api/client-authentication) documentation.

While the training portal REST API works well when you have a single training portal, in a production environment you may need to deploy multiple training portals across one or more Kubernetes clusters. This could be to handle a larger number of concurrent workshop sessions than a single cluster can support, or to provide different sets of workshops to different groups of users.

In this scenario, rather than having a custom front end portal interact with each training portal individually, the lookup service provides a single aggregation point. It monitors the state of training portals across all configured clusters and exposes a unified REST API that handles the details of locating available capacity and routing workshop session requests to the appropriate training portal.

Clusters, tenants and clients
-----------------------------

The lookup service introduces several concepts for organizing how workshops are accessed across a multi-cluster environment.

Clusters are the Kubernetes clusters monitored by the lookup service, each running one or more Educates training portals. A cluster can be the local cluster, which the lookup service is deployed on, or a remote cluster accessed through a kubeconfig. Clusters can be assigned labels to categorize them, such as by the customer or the type of environment they serve, for example production or staging.

Tenants provide a logical partitioning of the available workshop resources. A tenant configuration defines rules that determine which clusters and training portals are accessible through that tenant, matching them by name or by labels. For example, you might create separate tenants for production and staging environments, or for different customers, each mapping to a different set of clusters and portals.

Clients are the user accounts that authenticate against the lookup service REST API. Each client is assigned one or more roles and is granted access to specific tenants.

Two roles are supported. The ``admin`` role provides access to all administrative endpoints for querying the state of clusters, portals and sessions. The ``tenant`` role provides access to the workshop listing and session request endpoints, restricted to the tenants the client has been granted access to.

Training portals are the standard Educates training portals deployed on the monitored clusters. The lookup service watches for training portals across all configured clusters and tracks their available workshops, capacity and active sessions. When a workshop session is requested through the lookup service, it selects the most appropriate training portal based on available capacity.

(enabling-the-lookup-service)=
Enabling the lookup service
---------------------------

The lookup service is an optional component of Educates. The Educates CLI deploys it by default with every configuration kind except ``EducatesConfig``, through the ``lookupService`` setting, which defaults to ``true``. To leave the lookup service out, set it to ``false``:

```yaml
lookupService: false
```

With the ``EducatesConfig`` kind, or when you apply the Educates custom resources yourself, the lookup service is deployed by a ``LookupService`` resource, whose ``spec.ingress.prefix`` is required. See [Configuration Settings](../installation-guides/configuration-settings) for the configuration kinds.

Once deployed, the lookup service is accessible through an ingress at ``https://lookup.<ingress-domain>``, or with ``http`` when the ingress protocol of the installation is ``http``. The host name is the ``spec.ingress.prefix`` of the ``LookupService`` resource followed by the ingress domain, and the Educates CLI sets the prefix to ``lookup``. The ``status.url`` of the ``LookupService`` resource gives this URL, with the scheme of the ingress.

Before the lookup service can be used, you will need to configure at least one monitored cluster, one tenant and one client. These are configured by creating custom resources in the ``educates-config`` namespace of the cluster where the lookup service is running, which the Educates install creates and keeps when Educates is uninstalled.

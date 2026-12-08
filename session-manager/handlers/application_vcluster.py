import os

import yaml

from .helpers import APPLICATION_LABEL, VCLUSTER_APPLICATION, xget

from .operator_config import (
    LOFTSH_VCLUSTER_IMAGE,
    LOFTSH_KUBERNETES_V1_34_IMAGE,
    LOFTSH_KUBERNETES_V1_35_IMAGE,
    LOFTSH_KUBERNETES_V1_36_IMAGE,
    VCLUSTER_INTERNAL_CONTOUR_IMAGE,
    VCLUSTER_INTERNAL_ENVOY_IMAGE,
    CLUSTER_STORAGE_GROUP,
    IMAGE_REGISTRY_PREFIX,
)

# The Contour manifests in packages/contour/upstream pin specific upstream
# image refs. Rewrite them to the refs from the imageVersions inventory so
# the inventory entry — and any air-gap relocation override of it — is what
# actually gets deployed into the vcluster, mirroring how the loft-sh
# images are sourced.
CONTOUR_IMAGE_REPOSITORIES = {
    "ghcr.io/projectcontour/contour": VCLUSTER_INTERNAL_CONTOUR_IMAGE,
    "docker.io/envoyproxy/envoy": VCLUSTER_INTERNAL_ENVOY_IMAGE,
}


def relocate_contour_images(objects):
    for obj in objects:
        pod_spec = xget(obj, "spec.template.spec", {})
        for key in ("initContainers", "containers"):
            for container in pod_spec.get(key, []):
                image = container.get("image")
                if image is None:
                    continue
                repository = image.rsplit(":", 1)[0]
                container["image"] = CONTOUR_IMAGE_REPOSITORIES.get(repository, image)

K8S_DEFAULT_VERSION = "1.36"

K8S_VERSIONS = {
    "1.34": LOFTSH_KUBERNETES_V1_34_IMAGE,
    "1.35": LOFTSH_KUBERNETES_V1_35_IMAGE,
    "1.36": LOFTSH_KUBERNETES_V1_36_IMAGE,
}

# Scenarios
# - Expose k8s api_server in vcluster via a TLS ingress on host.
# - Enable internal vcluster to use it's own ingresses, so deploy an internal ingress controller.


def vcluster_workshop_spec_patches(workshop_spec, application_properties):
    policy = xget(workshop_spec, "session.namespaces.security.policy", "baseline")

    return {
        "spec": {
            "session": {
                "namespaces": {
                    "security": {"policy": policy, "token": {"enabled": False}}
                },
                "variables": [
                    {
                        "name": "vcluster_secret",
                        "value": "$(session_namespace)-vc-kubeconfig",
                    },
                    {
                        "name": "vcluster_namespace",
                        "value": "$(session_namespace)-vc",
                    },
                ],
            }
        }
    }


def vcluster_environment_objects_list(workshop_spec, application_properties):
    return []


def vcluster_session_objects_list(workshop_spec, application_properties):
    def relpath(*paths):
        return os.path.join(os.path.dirname(__file__), *paths)

    syncer_memory = xget(application_properties, "resources.syncer.memory", "1Gi")
    syncer_storage = xget(application_properties, "resources.syncer.storage", "5Gi")

    k8s_version = xget(application_properties, "version", K8S_DEFAULT_VERSION)

    if k8s_version not in K8S_VERSIONS:
        k8s_version = K8S_DEFAULT_VERSION

    k8s_image = K8S_VERSIONS.get(k8s_version)

    ingress_enabled = xget(application_properties, "ingress.enabled", False)

    ingress_subdomains = xget(application_properties, "ingress.subdomains", [])
    ingress_subdomains = sorted(ingress_subdomains + ["default"])

    map_services_from_virtual = xget(application_properties, "services.fromVirtual", [])
    map_services_from_host = xget(application_properties, "services.fromHost", [])

    if ingress_enabled:
        sync_ingress_resources = False
    else:
        sync_ingress_resources = True

    vcluster_objects = xget(application_properties, "objects", [])

    # If ingress controller is enabled for vcluster, add Contour objects

    if ingress_enabled:
        # We need to read the Contour resources objects from files stored in
        # the "../packages/contour/upstream" directory relative to this source
        # file, and add them to the vcluster objects list. The files are:
        #
        #   00-common.yaml
        #   01-contour-config.yaml
        #   01-crds.yaml
        #   02-job-certgen.yaml
        #   02-role-contour.yaml
        #   02-rbac.yaml
        #   02-service-contour.yaml
        #   03-contour.yaml
        #   03-envoy.yaml
        #
        # We ignore "02-service-envoy.yaml" as we need to replace it with a
        # version which exposes the service as a ClusterIP instead of a
        # LoadBalancer.

        contour_objects = []

        with open(
            relpath("../packages/contour/upstream/00-common.yaml"), encoding="utf-8"
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/01-contour-config.yaml"),
            encoding="utf-8",
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/01-crds.yaml"), encoding="utf-8"
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/02-job-certgen.yaml"),
            encoding="utf-8",
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/02-role-contour.yaml"), encoding="utf-8"
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/02-rbac.yaml"), encoding="utf-8"
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/02-service-contour.yaml"),
            encoding="utf-8",
        ) as f:
            contour_objects.extend(yaml.safe_load_all(f))

        with open(
            relpath("../packages/contour/upstream/03-contour.yaml"), encoding="utf-8"
        ) as f:
            for obj in yaml.safe_load_all(f):
                if obj.get("kind") == "Deployment":
                    obj["spec"]["replicas"] = 1

                contour_objects.append(obj)

        with open(
            relpath("../packages/contour/upstream/03-envoy.yaml"), encoding="utf-8"
        ) as f:
            # For the case of the envoy DaemonSet, we need to remove the
            # hostPort properties from the container port definitions, as
            # we do not allow hostPort and do not need it since we will proxy
            # to the envoy service as a ClusterIP.

            for obj in yaml.safe_load_all(f):
                if obj.get("kind") == "DaemonSet":
                    for container in obj["spec"]["template"]["spec"]["containers"]:
                        for port in container.get("ports", []):
                            port.pop("hostPort", None)

                contour_objects.append(obj)

        relocate_contour_images(contour_objects)

        vcluster_objects.extend(contour_objects)

        # Add the Contour service with a ClusterIP instead of a LoadBalancer

        contour_service = {
            "apiVersion": "v1",
            "kind": "Service",
            "metadata": {
                "name": "envoy",
                "namespace": "projectcontour",
            },
            "spec": {
                "type": "ClusterIP",
                "ports": [
                    {
                        "name": "http",
                        "port": 80,
                        "protocol": "TCP",
                        "targetPort": 8080,
                    },
                    {
                        "name": "https",
                        "port": 443,
                        "protocol": "TCP",
                        "targetPort": 8443,
                    },
                ],
                "selector": {
                    "app": "envoy",
                },
            },
        }

        vcluster_objects.append(contour_service)

        # Now need to tell vcluster to map the envoy service from the internal
        # projectcontour namespace to the external namespace for the sessions
        # virtual cluster.

        map_services_from_virtual.append(
            {
                "from": "projectcontour/envoy",
                "to": "my-vcluster-envoy",
            }
        )

    # Load vcluster.yaml configuration - Load reference config verbatim and customize for Educates
    with open(
        relpath("../packages/vcluster/vcluster-all-config.yaml"), encoding="utf-8"
    ) as f:
        vcluster_config = yaml.safe_load(f)

    #
    # CONFIGURATION CUSTOMIZATION
    #
    # Things we WANT this cluster to have:
    # - sync ingresses of the vcluster to the host cluster when dedicated vcluster ingress is enabled
    # - sync storage classes of the host cluster to the vcluster so they can be used by the vcluster
    # - sync ingress classes of the host cluster to the vcluster so they can be used by the vcluster
    # - replicate services to/from the host to/from the vcluster if they are configured in the workshop
    # - expose kubeconfig of the vcluster to the host cluster and save it into a secret for use in the workshop session
    #
    # Things we DO NOT WANT this cluster to have:
    # - sync service accounts of the vcluster to the host cluster. Synced
    #   pods then all run under the workload service account created above,
    #   which names the platform's image pull secrets from creation; a host
    #   service account synced for each virtual one would be created at the
    #   same moment as the pods using it, before the SecretInjector could
    #   name them, and those pods would never get them
    # - Expose the api server of the vcluster as ingress on the host cluster
    # - We don't want policies to be controlled by the virtual cluster as we do use the workshop policies
    #
    #
    # Things that are configured directly via kubernetes resources, and hence no need to tweak in configuration
    # - rbac. This is why the rbac don't need to be enabled/disabled explicitly
    # - distro. We use kubernetes distro, but it's directly configured in the statefulset
    #

    # Disable rbac as it's already been precreated by Educates. This is also done directly as resources
    # vcluster_config["rbac"]["role"]["enabled"] = False
    # vcluster_config["rbac"]["clusterRole"]["enabled"] = False
    # vcluster_config["rbac"]["enableVolumeSnapshotRules"]["enabled"] = False

    # Sync mapping of resources
    # TO_HOST_SYNC
    #vcluster_config["sync"]["toHost"]["services"] = {"enabled": True}
    #vcluster_config["sync"]["toHost"]["endpoints"] = {"enabled": True}
    #vcluster_config["sync"]["toHost"]["endpointSlices"] = {"enabled": True}
    #vcluster_config["sync"]["toHost"]["persistentVolumeClaims"] = {"enabled": True}
    #vcluster_config["sync"]["toHost"]["configMaps"] = {"enabled": True}
    #vcluster_config["sync"]["toHost"]["secrets"] = {"enabled": True}
    vcluster_config["sync"]["toHost"]["serviceAccounts"] = {"enabled": False}
    vcluster_config["sync"]["toHost"]["ingresses"] = {"enabled": sync_ingress_resources}
    # FROM_HOST_SYNC
    vcluster_config["sync"]["fromHost"]["storageClasses"] = {"enabled": True}
    vcluster_config["sync"]["fromHost"]["ingressClasses"] = {"enabled": True}

    # Map services from virtual cluster to host cluster
    vcluster_config["networking"]["replicateServices"]["toHost"] = map_services_from_virtual
    vcluster_config["networking"]["replicateServices"]["fromHost"] = map_services_from_host

    # TODO: Fix the generated Kubeconfig, as it's using localhost:8443 as server instead of the one specified here
    vcluster_config["exportKubeConfig"] = {
        "context": "my-vcluster",
        "server": "https://my-vcluster.$(vcluster_namespace).svc.$(cluster_domain)",
    }
    vcluster_config["policies"]["resourceQuota"]["enabled"] = False
    vcluster_config["policies"]["limitRange"]["enabled"] = False

    # vcluster picks some images itself, which the image inventory does not
    # pin: CoreDNS, at a version that follows the virtual cluster's Kubernetes
    # version, and the init container that rewrites the hosts of stateful set
    # pods. vcluster prepends its default image registry to their upstream
    # repository path, so under the image registry prefix they are where a
    # mirror of the release image list holds them.
    if IMAGE_REGISTRY_PREFIX:
        vcluster_config["controlPlane"]["advanced"]["defaultImageRegistry"] = IMAGE_REGISTRY_PREFIX

    # The host service account every synced pod runs under.
    vcluster_config["controlPlane"]["advanced"]["workloadServiceAccount"]["name"] = "vc-workload-my-vcluster"

    # vcluster_config["controlPlane"]["ingress"]["enabled"] = True
    # vcluster_config["controlPlane"]["ingress"]["host"] = f"$(session_namespace)-vc-api.{INGRESS_DOMAIN}"
    # vcluster_config["controlPlane"]["ingress"]["spec"]["tls"] = ingress_tls
    # Add extra SANs to the proxy
    vcluster_config["controlPlane"]["proxy"]["extraSANs"] = ["my-vcluster.$(vcluster_namespace)", "my-vcluster.$(vcluster_namespace).svc.$(cluster_domain)"]

    # TODO: Work integration with cert-manager

    vcluster_config["experimental"]["deploy"]["vcluster"]["manifests"] = yaml.dump_all(vcluster_objects, Dumper=yaml.Dumper)

    # Definition of vcluster objects:
    # - Namespace for vcluster
    # - SecretCopier to copy the vcluster kubeconfig to the workshop namespace
    # - ServiceAccount for vcluster creation
    # - ServiceAccount for workloads in vcluster
    # - Secret with vcluster configuration
    # - ClusterRole, Role, RoleBinding and ClusterRoleBinding for vcluster creation
    # - vcluster and vcluster-headless services to access vCluster from the host cluster
    # - vCluster statefulset to create the vCluster
    objects = [
        {
            "apiVersion": "v1",
            "kind": "Namespace",
            "metadata": {
                "name": "$(session_namespace)-vc",
                # The session manager's chart copies the image pull Secrets
                # into namespaces with this label even when workshop session
                # namespaces get none: the session user cannot reach this
                # namespace, and the vcluster cannot start without them.
                "labels": {
                    APPLICATION_LABEL: VCLUSTER_APPLICATION,
                },
                "annotations": {
                    "secretgen.carvel.dev/excluded-from-wildcard-matching": "",
                    "training.educates.dev/session.role": "custom",
                    "training.educates.dev/session.budget": "custom",
                    "training.educates.dev/session.policy": "baseline",
                },
            },
        },
        {
            "apiVersion": "secrets.educates.dev/v1beta1",
            "kind": "SecretCopier",
            "metadata": {"name": "$(session_namespace)-vc-kubeconfig"},
            "spec": {
                "rules": [
                    {
                        "sourceSecret": {
                            "name": "vc-my-vcluster",
                            "namespace": "$(session_namespace)-vc",
                        },
                        "targetNamespaces": {
                            "nameSelector": {"matchNames": ["$(workshop_namespace)"]}
                        },
                        "targetSecret": {"name": "$(vcluster_secret)"},
                        "reclaimPolicy": "Delete",
                    }
                ]
            },
        },
        {
            "apiVersion": "v1",
            "kind": "ServiceAccount",
            "metadata": {
                "name": "vc-my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            # Created through create_from_dict, which names the
            # platform's image pull secrets on it.
        },
        {
            "apiVersion": "v1",
            "kind": "ServiceAccount",
            "metadata": {
                "name": "vc-workload-my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            # Every pod the vcluster syncs to the host runs under it, see
            # controlPlane.advanced.workloadServiceAccount below. Created
            # through create_from_dict, which names the platform's image
            # pull secrets on it, so those pods can pull with them from
            # the moment they are created.
        },
        {
            "apiVersion": "v1",
            "kind": "Secret",
            "metadata": {
                "name": "vc-config-my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            "stringData": {
                "config.yaml": yaml.dump(vcluster_config),
            },
        },
        # The ClusterRole/Role objects below grant the vcluster
        # ServiceAccount the host-cluster access vcluster needs.
        # session-manager can only CREATE them if it already HOLDS every
        # permission they grant (Kubernetes privilege-escalation
        # prevention). Those held permissions come from the
        # `educates:session-manager:vcluster` ClusterRole in the chart
        # (installer/charts/educates-training-platform/charts/session-manager/
        # templates/clusterroles.yaml). If you add or change a rule here,
        # mirror it there, or vcluster session creation fails with a 403
        # "attempting to grant RBAC permissions not currently held"
        # (unless session-manager runs with clusterAdmin: true).
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "ClusterRole",
            "metadata": {
                "name": "my-vcluster-$(session_namespace)-vc",
            },
            "rules": [
                {
                    "apiGroups": ["networking.k8s.io"],
                    "resources": ["ingressclasses"],
                    "verbs": ["get", "list", "watch"],
                },
                {
                    "apiGroups": ["storage.k8s.io"],
                    "resources": ["storageclasses"],
                    "verbs": ["get", "list", "watch"],
                },
                {
                    "apiGroups": [""],
                    "resources": ["services", "endpoints"],
                    "verbs": ["get", "list", "watch"],
                },
            ],
        },
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "Role",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            "rules": [
                {
                    "apiGroups": [""],
                    "resources": [
                        "configmaps",
                        "secrets",
                        "services",
                        "serviceaccounts",
                        "pods",
                        "pods/attach",
                        "pods/portforward",
                        "pods/exec",
                        "pods/status",
                        "endpoints",
                        "persistentvolumeclaims",
                    ],
                    "verbs": [
                        "create",
                        "delete",
                        "patch",
                        "update",
                        "get",
                        "list",
                        "watch",
                    ],
                },
                {
                    # patch/update-only pod subresources the vcluster
                    # syncer needs (in-place resize + ephemeral containers).
                    "apiGroups": [""],
                    "resources": ["pods/ephemeralcontainers", "pods/resize"],
                    "verbs": ["patch", "update"],
                },
                {
                    "apiGroups": [""],
                    "resources": ["events"],
                    "verbs": ["create", "get", "list", "watch"],
                },
                {
                    "apiGroups": ["events.k8s.io"],
                    "resources": ["events"],
                    "verbs": ["create", "get", "list", "watch"],
                },
                {
                    "apiGroups": [""],
                    "resources": ["pods/log"],
                    "verbs": ["get", "list", "watch"],
                },
                {
                    "apiGroups": ["discovery.k8s.io"],
                    "resources": ["endpointslices"],
                    "verbs": [
                        "create",
                        "delete",
                        "get",
                        "list",
                        "patch",
                        "update",
                        "watch",
                    ],
                },
                {
                    # The syncer always elects a leader, through the Lease
                    # vcluster-my-vcluster-controller in this namespace.
                    # Without access it runs without leader election and
                    # logs a warning.
                    "apiGroups": ["coordination.k8s.io"],
                    "resources": ["leases"],
                    "verbs": [
                        "create",
                        "delete",
                        "patch",
                        "update",
                        "get",
                        "list",
                        "watch",
                    ],
                },
                {
                    "apiGroups": ["networking.k8s.io"],
                    "resources": ["ingresses"],
                    "verbs": [
                        "create",
                        "delete",
                        "patch",
                        "update",
                        "get",
                        "list",
                        "watch",
                    ],
                },
                {
                    "apiGroups": ["apps"],
                    "resources": ["statefulsets", "replicasets", "deployments"],
                    "verbs": ["get", "list", "watch", "patch", "update"],
                },
            ],
        },
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "RoleBinding",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            "subjects": [
                {
                    "kind": "ServiceAccount",
                    "name": "vc-my-vcluster",
                    "namespace": "$(session_namespace)-vc",
                }
            ],
            "roleRef": {
                "kind": "Role",
                "name": "my-vcluster",
                "apiGroup": "rbac.authorization.k8s.io",
            },
        },
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "Role",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)",
            },
            # This Role is deliberately narrower than the one in the "-vc"
            # namespace: it has no pods/status, so it is not the vcluster
            # syncer's pod sync-target and does not carry the syncer's
            # host-side sync permissions (pod subresources, endpointslices).
            # If a vcluster upgrade makes the syncer manage pods here, mirror
            # the "-vc" Role's rules (see the educates-upgrade-vcluster skill).
            "rules": [
                {
                    "apiGroups": [""],
                    "resources": [
                        "configmaps",
                        "secrets",
                        "services",
                        "pods",
                        "pods/attach",
                        "pods/portforward",
                        "pods/exec",
                        "endpoints",
                        "persistentvolumeclaims",
                    ],
                    "verbs": [
                        "create",
                        "delete",
                        "patch",
                        "update",
                        "get",
                        "list",
                        "watch",
                    ],
                },
                {
                    "apiGroups": [""],
                    "resources": ["events", "pods/log"],
                    "verbs": ["get", "list", "watch"],
                },
                {
                    "apiGroups": ["networking.k8s.io"],
                    "resources": ["ingresses"],
                    "verbs": [
                        "create",
                        "delete",
                        "patch",
                        "update",
                        "get",
                        "list",
                        "watch",
                    ],
                },
                {
                    "apiGroups": ["apps"],
                    "resources": ["statefulsets", "replicasets", "deployments"],
                    "verbs": ["get", "list", "watch"],
                },
            ],
        },
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "RoleBinding",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)",
            },
            "subjects": [
                {
                    "kind": "ServiceAccount",
                    "name": "vc-my-vcluster",
                    "namespace": "$(session_namespace)-vc",
                }
            ],
            "roleRef": {
                "kind": "Role",
                "name": "my-vcluster",
                "apiGroup": "rbac.authorization.k8s.io",
            },
        },
        {
            "apiVersion": "rbac.authorization.k8s.io/v1",
            "kind": "ClusterRoleBinding",
            "metadata": {
                "name": "my-vcluster-$(session_namespace)-vc",
            },
            "subjects": [
                {
                    "kind": "ServiceAccount",
                    "name": "vc-my-vcluster",
                    "namespace": "$(session_namespace)-vc",
                }
            ],
            "roleRef": {
                "kind": "ClusterRole",
                "name": "my-vcluster-$(session_namespace)-vc",
                "apiGroup": "rbac.authorization.k8s.io",
            },
        },
        {
            "apiVersion": "v1",
            "kind": "Service",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)-vc",
                # vcluster looks its own Service up by this label to resolve the
                # in-cluster kubernetes Service ClusterIP.
                "labels": {"vcluster.loft.sh/service": "true"},
            },
            "spec": {
                "type": "ClusterIP",
                "ports": [
                    {
                        "name": "https",
                        "port": 443,
                        "targetPort": 8443,
                        "protocol": "TCP",
                    },
                    {
                        "name": "kubelet",
                        "port": 10250,
                        "targetPort": 8443,
                        "protocol": "TCP",
                    }
                ],
                "selector": {"app": "vcluster", "release": "my-vcluster"},
            },
        },
        {
            "apiVersion": "v1",
            "kind": "Service",
            "metadata": {
                "name": "my-vcluster-headless",
                "namespace": "$(session_namespace)-vc",
            },
            "spec": {
                "publishNotReadyAddresses": True,
                "ports": [
                    {
                        "name": "https",
                        "port": 443,
                        "targetPort": 8443,
                        "protocol": "TCP",
                    }
                ],
                "clusterIP": "None",
                "selector": {"app": "vcluster", "release": "my-vcluster"},
            },
        },
        {
            "apiVersion": "apps/v1",
            "kind": "StatefulSet",
            "metadata": {
                "name": "my-vcluster",
                "namespace": "$(session_namespace)-vc",
            },
            "spec": {
                "serviceName": "my-vcluster-headless",
                "podManagementPolicy": "Parallel",
                "persistentVolumeClaimRetentionPolicy": {"whenDeleted": "Retain"},
                "replicas": 1,
                "selector": {
                    "matchLabels": {"app": "vcluster", "release": "my-vcluster"}
                },
                "volumeClaimTemplates": [
                    {
                        "metadata": {"name": "data"},
                        "spec": {
                            "accessModes": ["ReadWriteOnce"],
                            "storageClassName": None,
                            "resources": {"requests": {"storage": syncer_storage}},
                        },
                    }
                ],
                "template": {
                    "metadata": {
                        "labels": {"app": "vcluster", "release": "my-vcluster"}
                    },
                    "spec": {
                        "terminationGracePeriodSeconds": 15,
                        "enableServiceLinks": True,
                        "nodeSelector": {},
                        "affinity": {},
                        "tolerations": [],
                        "serviceAccountName": "vc-my-vcluster",
                        "volumes": [
                            {"name": "helm-cache", "emptyDir": {}},
                            {"name": "binaries", "emptyDir": {}},
                            {"name": "tmp", "emptyDir": {}},
                            {"name": "certs", "emptyDir": {}},
                            {
                                "name": "vcluster-config",
                                "secret": {"secretName": "vc-config-my-vcluster"},
                            },
                        ],
                        "securityContext": {
                            "fsGroup": CLUSTER_STORAGE_GROUP,
                            "supplementalGroups": [CLUSTER_STORAGE_GROUP],
                        },
                        "initContainers": [
                            {
                                "name": "kubernetes",
                                "image": k8s_image,
                                "command": ["cp"],
                                "args": ["-r", "/kubernetes/.", "/binaries/"],
                                "volumeMounts": [
                                    {"mountPath": "/binaries", "name": "binaries"}
                                ],
                                "securityContext": {},
                                # The copy reads and writes about 400 MB each,
                                # and the page cache it fills is charged to this
                                # container. vcluster's chart default limit of
                                # 256Mi makes the copy depend on the kernel
                                # reclaiming that cache in time, and on a busy
                                # node it can be OOM-killed. The request keeps
                                # the chart default, as scheduling uses it. Keep
                                # this limit when a vcluster version bump
                                # reconciles the pod against the chart (see the
                                # educates-upgrade-vcluster skill).
                                "resources": {
                                    "limits": {"cpu": "100m", "memory": "1Gi"},
                                    "requests": {"cpu": "40m", "memory": "64Mi"},
                                },
                            }
                        ],
                        "containers": [
                            {
                                "name": "syncer",
                                "image": LOFTSH_VCLUSTER_IMAGE,
                                "livenessProbe": {
                                    "httpGet": {
                                        "path": "/healthz",
                                        "port": 8443,
                                        "scheme": "HTTPS",
                                    },
                                    "initialDelaySeconds": 60,
                                    "periodSeconds": 2,
                                    "timeoutSeconds": 3,
                                    "failureThreshold": 60,
                                },
                                "readinessProbe": {
                                    "httpGet": {
                                        "path": "/readyz",
                                        "port": 8443,
                                        "scheme": "HTTPS",
                                    },
                                    "periodSeconds": 2,
                                    "timeoutSeconds": 3,
                                    "failureThreshold": 60,
                                },
                                "startupProbe": {
                                    "httpGet": {
                                        "path": "/readyz",
                                        "port": 8443,
                                        "scheme": "HTTPS",
                                    },
                                    "periodSeconds": 6,
                                    "timeoutSeconds": 3,
                                    "failureThreshold": 300,
                                },
                                # Educates runs the vcluster control plane as a
                                # non-root user. vcluster's own Helm chart renders
                                # this container as root (runAsUser 0); we keep the
                                # hardened non-root settings. If the control plane
                                # misbehaves after a vcluster version bump, revisit
                                # whether running non-root is still supported
                                # upstream (see the educates-upgrade-vcluster skill).
                                "securityContext": {
                                    "allowPrivilegeEscalation": False,
                                    "runAsNonRoot": True,
                                    "runAsGroup": 1001,
                                    "runAsUser": 12345,
                                },
                                "resources": {
                                    "limits": {
                                        "ephemeral-storage": syncer_storage,
                                        "memory": syncer_memory,
                                    },
                                    "requests": {
                                        "cpu": "200m",
                                        "ephemeral-storage": syncer_storage,
                                        "memory": syncer_memory,
                                    },
                                },
                                "env": [
                                    {"name": "VCLUSTER_NAME", "value": "my-vcluster"},
                                    {"name": "LOFT_LOG_ENCODING", "value": "console"},
                                    {
                                        "name": "POD_NAME",
                                        "valueFrom": {
                                            "fieldRef": {"fieldPath": "metadata.name"}
                                        },
                                    },
                                    {
                                        "name": "POD_IP",
                                        "valueFrom": {
                                            "fieldRef": {"fieldPath": "status.podIP"}
                                        },
                                    },
                                    {
                                        "name": "NODE_NAME",
                                        "valueFrom": {
                                            "fieldRef": {"fieldPath": "spec.nodeName"}
                                        },
                                    },
                                    {
                                        "name": "NODE_IP",
                                        "valueFrom": {
                                            "fieldRef": {"fieldPath": "status.hostIP"}
                                        },
                                    },
                                ],
                                "volumeMounts": [
                                    {"name": "data", "mountPath": "/data"},
                                    {"name": "binaries", "mountPath": "/binaries"},
                                    {"name": "certs", "mountPath": "/pki"},
                                    {"name": "helm-cache", "mountPath": "/.cache/helm"},
                                    {"name": "vcluster-config", "mountPath": "/var/lib/vcluster"},
                                    {"name": "tmp", "mountPath": "/tmp"},
                                ],
                            },
                        ],
                    },
                },
            },
        },
    ]

    if ingress_enabled:
        ingress_body = {
            "apiVersion": "networking.k8s.io/v1",
            "kind": "Ingress",
            "metadata": {
                "name": "contour-$(session_namespace)",
                "namespace": "$(session_namespace)-vc",
                "annotations": {
                    "nginx.ingress.kubernetes.io/proxy-send-timeout": "3600",
                    "nginx.ingress.kubernetes.io/proxy-read-timeout": "3600",
                    "projectcontour.io/websocket-routes": "/",
                    "projectcontour.io/response-timeout": "3600s",
                },
            },
            "spec": {
                "rules": [
                    {
                        "host": "*.$(session_namespace).$(ingress_domain)",
                        "http": {
                            "paths": [
                                {
                                    "path": "/",
                                    "pathType": "Prefix",
                                    "backend": {
                                        "service": {
                                            "name": "my-vcluster-envoy",
                                            "port": {"number": 80},
                                        }
                                    },
                                }
                            ]
                        },
                    }
                ]
            },
        }

        for subdomain in filter(len, ingress_subdomains):
            ingress_body["spec"]["rules"].append(
                {
                    "host": f"*.{subdomain}.$(session_namespace).$(ingress_domain)",
                    "http": {
                        "paths": [
                            {
                                "path": "/",
                                "pathType": "Prefix",
                                "backend": {
                                    "service": {
                                        "name": "my-vcluster-envoy",
                                        "port": {"number": 80},
                                    }
                                },
                            }
                        ]
                    },
                }
            )

        objects.append(ingress_body)

    return objects


def vcluster_pod_template_spec_patches(workshop_spec, application_properties):
    return {
        "containers": [
            {
                "name": "workshop",
                "volumeMounts": [
                    {"name": "kubeconfig", "mountPath": "/opt/kubeconfig"}
                ],
            }
        ],
        "volumes": [
            {
                "name": "kubeconfig",
                "secret": {"secretName": "$(vcluster_secret)"},
            }
        ],
    }

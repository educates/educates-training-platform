---
name: educates-upgrade-vcluster
description: Upgrade the vcluster software version (and the Kubernetes versions the virtual cluster provisions) used by the vcluster workshop application in session-manager. Invoke when asked to "upgrade vcluster", "bump vcluster", "update vcluster to vX.Y.Z", or "align vcluster kubernetes versions".
argument-hint: "[<new-vcluster-version>] (e.g. 0.37.8)"
allowed-tools: "Read, Edit, Glob, Bash, WebFetch"
---

# Educates vcluster Upgrade Protocol

Upgrade the `vcluster` workshop application to the vcluster version in
`$ARGUMENTS` (e.g. `0.37.8`). With no argument, find the latest stable release
at `https://github.com/loft-sh/vcluster/releases` and confirm the target with
the user before proceeding.

When the user picks a release line for its support window, such as an LTS
line, read its row on vCluster's lifecycle policy
(`https://www.vcluster.com/docs/vcluster/reference/lifecycle-policy`) and tell
the user what applies to Educates. Educates runs `vcluster-oss` standalone,
and vCluster's LTS dates apply only when vCluster runs with vCluster Platform:
standalone, v0.37 (the LTS line) got the standard lifecycle, with end of
support on 2026-12-08.

This is a **runtime-component** change (`session-manager/`). Confirm the scope
with the user before starting if it was not explicitly requested.

## Why this is not a one-line bump

Educates does **not** `helm install` vcluster at runtime. session-manager
(`session-manager/handlers/application_vcluster.py`) deploys each virtual
cluster by applying **hand-written host-cluster objects** and embeds the
vcluster config as a Secret (`vc-config-my-vcluster`, key `config.yaml`) mounted
into the control-plane pod. The **StatefulSet, Services, and RBAC in that file
are hand-maintained transcriptions of what the upstream vcluster Helm chart
renders**. Nothing regenerates them, so a version bump means re-rendering the
chart and reconciling those objects by hand, preserving Educates' own
customizations. Since vcluster 0.20 the `k8s` distro runs in-process inside the
single `syncer` container (no separate apiserver/etcd Deployment); an init
container stages the Kubernetes binaries from the `loftsh-kubernetes` image.

vcluster's Helm **chart version equals its app/binary version** (chart `0.37.8`
ships vcluster `0.37.8`), unlike the cluster-service charts. There is no
separate appVersion to resolve.

## The version-state surface (all must move together)

1. **`installer/charts/educates-training-platform/charts/session-manager/templates/_helpers.tpl`**:
   the `imageVersions` inventory, with `loftsh-vcluster`
   (`ghcr.io/loft-sh/vcluster-oss:<ver>`, the **OSS** variant Educates uses),
   the `loftsh-kubernetes-v1.NN` image set, and `vcluster-internal-contour` /
   `vcluster-internal-envoy` (the Contour/Envoy used only when a workshop
   enables vcluster ingress). The air-gap image list reads the inventory
   through `hack/generate-image-list.sh`, so it needs no separate edit.
2. **`session-manager/handlers/operator_config.py`**: the
   `LOFTSH_KUBERNETES_V1_NN_IMAGE = image_reference(...)` constants and
   `LOFTSH_VCLUSTER_IMAGE` (the latter is version-agnostic; it resolves through
   the inventory).
3. **`session-manager/handlers/application_vcluster.py`**: the `operator_config`
   imports, the `K8S_VERSIONS` map, and `K8S_DEFAULT_VERSION`, plus the embedded
   StatefulSet / Service / RBAC objects (see reconciliation below). A
   `version` outside `K8S_VERSIONS` falls back to `K8S_DEFAULT_VERSION`.
4. **`session-manager/packages/vcluster/vcluster-all-config.yaml`**: the
   upstream chart `values.yaml`, copied verbatim (with comments, trailing
   whitespace stripped) for the target tag. session-manager loads it, applies a
   handful of Educates overrides, and ships it as the config Secret. Update the
   version pin in its 4-line header.
5. **`hack/generate-image-list.sh`**: `VCLUSTER_OWN_IMAGES`, the images
   vcluster picks itself and the inventory does not pin. These are the CoreDNS
   tag of each `K8S_VERSIONS` entry, from `CoreDNSVersionMap` in
   `pkg/constants/coredns.go` of `loft-sh/vcluster` at the target tag, and the
   rewrite-hosts init container image from `vcluster-all-config.yaml`
   (`sync.toHost.pods.rewriteHosts.initContainer.image`). With an image
   registry prefix, session-manager sets vcluster's
   `controlPlane.advanced.defaultImageRegistry` to it, so these are pulled from
   `<prefix>/coredns/coredns` and `<prefix>/library/alpine`, and the mirror
   needs them.
6. **`project-docs/custom-resources/workshop-definition.md`**, section
   "Provisioning a virtual cluster": names the default and the selectable
   Kubernetes versions of the virtual cluster.

### When a `loftsh-kubernetes-v1.NN` name leaves the inventory

Dropping a Kubernetes version removes its inventory name, and two things
depend on that name:

- **The pre-puller.** The session-manager chart fails its render on an
  `imagePrePuller.images` name the inventory does not hold, so an install whose
  enabled pre-puller lists the name ends at `SessionManager` `InstallFailed`.
  The release-notes entry names the removed name and says to remove it from
  `imagePrePuller.images`.
- **The v3 migration.** The v3 inventory (`support/3.x`,
  `carvel-packages/installer/config/images.yaml`) held
  `loftsh-kubernetes-v1.31` to `v1.34`. When v4 drops one of those, add it to
  `v3OnlyImageNames` in `client-programs/pkg/config/migrate.go`, add it to the
  first case of `TestMaybeMigrateV3_PrePullNamesMissingFromV4Inventory_AreDroppedAndNoted`
  in `migrate_test.go`, and add it to the name lists and the name count in
  `project-docs/installation-guides/migrating-from-v3.md`. `client-programs/`
  is outside the session-manager boundary, so get the user's sign-off first.

## Release-page artifacts

From `https://github.com/loft-sh/vcluster/releases/tag/v<VER>`:

- **`images-optional.txt`**: the **OSS** vcluster image and every
  **optional** (non-default) Kubernetes version the release supports
  (`ghcr.io/loft-sh/kubernetes:v1.NN.p`), plus etcd/coredns variants.
- **`images.txt`**: the **default** images, with the `vcluster-pro` image, the
  **default** k8s version (the newest, not in `images-optional.txt`), and the
  default coredns.
- **`vcluster-images-k8s-1.NN.txt`** (one per k8s version): the full image set
  for **full air-gap** support of that k8s version (etcd, coredns, kine, etc.).
  Out of scope for a version bump, but note it for the air-gap follow-up.

```bash
curl -sSfL https://github.com/loft-sh/vcluster/releases/download/v<VER>/images-optional.txt
curl -sSfL https://github.com/loft-sh/vcluster/releases/download/v<VER>/images.txt
```

Both lists are generated from `K8SVersionMap` in `config/default_extra_values.go`
of `loft-sh/vcluster` at the tag, the release's own statement of the Kubernetes
versions it supports and their exact patch tags. From 0.37.5 and 0.38.0 on it
holds only the two newest minors. An older minor still runs, as the syncer runs
whatever binaries the init container stages: the lifecycle policy says older
versions "can still be used but are not guaranteed to work", and its
compatibility matrix lists the tested pairs. `ghcr.io/loft-sh/kubernetes` keeps
publishing patch tags for older minors; for a minor the user keeps outside the
lists, pin the tag `K8SVersionMap` held at the newest vcluster tag that still
listed it.

## Keeping vcluster and platform Kubernetes versions aligned

**The set of Kubernetes versions the vcluster application provisions
(`K8S_VERSIONS`) should match the platform's supported Kubernetes versions**
(the kubectl / kind set managed by the **`educates-upgrade-kubernetes`** skill),
as far as the target vcluster release supports them. `K8S_DEFAULT_VERSION`
should match `DefaultKubernetesVersion` in
`client-programs/pkg/constants/kubernetes.go`.

When you run this skill:

1. Read the platform's current set from `pkg/constants/kubernetes.go`
   (`KubernetesVersionToKindImage`, `DefaultKubernetesVersion`).
2. Intersect it with what the target vcluster release supports
   (`K8SVersionMap`, as the release lists show it). A version also needs an
   entry in `CoreDNSVersionMap`. If a platform version falls outside the
   release's support, **stop and ask the user** how to reconcile: hold vcluster
   back, keep offering the version outside vcluster's lists (unsupported
   upstream, see above), or leave it out of `K8S_VERSIONS` as a deliberate
   divergence. A version newer than the release supports, such as 1.37 under
   vcluster 0.37, can only be left out.
3. If the two sets already match and are supported, align `K8S_VERSIONS` to
   them. If they diverge, **ask the user for permission to run
   `educates-upgrade-kubernetes`** to bring the platform set in line (or to
   accept a deliberate divergence), rather than silently picking one.

The `educates-upgrade-kubernetes` skill carries the reciprocal reminder.

## Step-by-step

Keep downloads (charts, values files, image lists) in a scratch directory of
their own, outside the repository.

1. **Resolve versions.** Read the release lists and `K8SVersionMap`. Confirm
   the `vcluster-oss:<VER>` tag and the exact `loftsh-kubernetes:v1.NN.p` patch
   tags for the k8s set you will support. Reconcile with the platform set
   (above).
2. **Update the version-state surface** (inventory, constants, handler map +
   default, values file, `VCLUSTER_OWN_IMAGES`). Re-copy
   `vcluster-all-config.yaml` from
   `https://github.com/loft-sh/vcluster/blob/v<VER>/chart/values.yaml` and
   update its header pin. Diff the new values file against the old one, and
   check that every key `vcluster_session_objects_list` sets on
   `vcluster_config` still exists with the same shape.
3. **Render the current and the target chart with Educates' effective config**,
   and diff the two renders: their delta is what changed upstream, and it is
   what the embedded objects need. `helm pull` keeps the user's Helm repository
   configuration untouched:

   ```bash
   for v in <CURRENT> <VER>; do
     helm pull --repo https://charts.loft.sh vcluster --version $v -d .
     curl -sSfL https://raw.githubusercontent.com/loft-sh/vcluster/v$v/chart/values.yaml -o values-$v.yaml
     helm template my-vcluster vcluster-$v.tgz -n my-vcluster-vc \
       -f values-$v.yaml -f overrides.yaml > render-$v.yaml
   done
   ```

   `overrides.yaml` mirrors what `vcluster_session_objects_list` sets on
   `vcluster_config`, because those settings change the generated RBAC. Read
   them from the handler, which is the source of truth; at the time of writing
   they were:

   ```yaml
   sync:
     toHost:
       serviceAccounts: { enabled: false }
       ingresses: { enabled: true }
     fromHost:
       storageClasses: { enabled: true }
       ingressClasses: { enabled: true }
   networking:
     replicateServices:
       toHost: [{from: projectcontour/envoy, to: my-vcluster-envoy}]
       fromHost: [{from: default/foo, to: default/foo}]
   controlPlane:
     advanced:
       workloadServiceAccount: { name: vc-workload-my-vcluster }
   policies:
     resourceQuota: { enabled: false }
     limitRange: { enabled: false }
   ```

   When the renders differ, read the template diff of the two chart tarballs
   (`templates/role.yaml`, `clusterrole.yaml`, `statefulset.yaml`) to learn
   whether a new rule is conditional, and on what.

   Then compare the embedded `StatefulSet`, `Service`s, `ClusterRole` and
   `Role`s against the target render. To get the embedded objects as YAML,
   import the handler from a scratch package beside stub `helpers.py`
   (`xget`, `APPLICATION_LABEL`, `VCLUSTER_APPLICATION`) and
   `operator_config.py` (the image constants, `CLUSTER_STORAGE_GROUP`,
   `IMAGE_REGISTRY_PREFIX`), with `packages/vcluster` and `packages/contour`
   symlinked beside the `handlers` folder, and run
   `vcluster_session_objects_list` under `uv run --no-project --with pyyaml`.
   Apply the deltas, and **preserve Educates' customizations**:
   - the `k8s_image` init container and `LOFTSH_VCLUSTER_IMAGE` syncer image;
   - the init container's memory limit of `1Gi`, above the chart's
     `controlPlane.distro.k8s.resources` default (`256Mi` in 0.37). The page
     cache of its copy is charged to it, and at the chart default it can be
     OOM-killed. Keep the chart's request, and take the chart's limit only
     when it is higher;
   - parametrized resources (`syncer_memory` / `syncer_storage`);
   - `storageClassName: None` on the data volumeClaimTemplate;
   - the pod `securityContext` storage-group (`CLUSTER_STORAGE_GROUP`);
   - the **non-root** syncer `securityContext` (`runAsUser 12345`). vcluster's
     chart renders this container as **root** (`runAsUser 0`); keep non-root
     and validate at runtime. If the control plane misbehaves after the bump,
     revisit whether non-root is still supported upstream.
4. **Reconcile RBAC** (the load-bearing, error-prone step). The embedded
   `ClusterRole`/`Role`s are **Educates-curated**, not a verbatim chart copy.
   They add `ingressclasses`/`storageclasses`/`ingresses`/`serviceaccounts`
   grants for Educates' sync toggles, and leave out the volume-snapshot rules
   the chart adds through `rbac.enableVolumeSnapshotRules`
   (`snapshot.storage.k8s.io` and `persistentvolumes` get/list), as Educates
   does not support volume snapshots. Add whatever the new render newly
   requires. Past bumps added `pods/resize`, `pods/ephemeralcontainers`,
   `events.k8s.io` events, `endpointslices` create/delete, and in 0.37
   `coordination.k8s.io` `leases`, since the syncer always elects a leader
   through the Lease `vcluster-my-vcluster-controller` in the `-vc` namespace.
   The `-vc` namespace Role is the syncer's sync-target Role (it holds
   `pods/status`); the session-namespace Role is intentionally narrower.
   **Mirror every added rule into `educates:session-manager:vcluster` in
   `installer/charts/educates-training-platform/charts/session-manager/templates/clusterroles.yaml`.**
   Kubernetes privilege-escalation prevention means session-manager can only
   create the per-session Roles if it already holds every permission they grant,
   so that ClusterRole must stay a superset. Under-granting shows up at runtime
   as a `403 "attempting to grant RBAC permissions not currently held"` when a
   vcluster session is created. Check the superset as (apiGroup, resource,
   verb) triples: every triple of the handler's two Roles and ClusterRole is a
   triple of the rendered `educates:session-manager:vcluster`.
5. **Release note + docs.** In the release notes of the version under
   development, `project-docs/release-notes/version-<X.Y.Z>.md`, give the
   vcluster version and the k8s set change in a `Features Changed` entry. When
   that file already has a vcluster entry, rewrite it, as it describes the
   change from the last release. Name any removed inventory name (see above).
   Update the "Provisioning a virtual cluster" section of the workshop
   definition page, and review `project-docs` for anything else that names the
   vcluster or k8s versions. Write the entry and any docs change with the
   `educates-docs-writing` skill.

## Verify

```bash
python3 -I -c "import ast,sys; ast.parse(open(sys.argv[1]).read())" session-manager/handlers/application_vcluster.py
helm template sm installer/charts/educates-training-platform/charts/session-manager \
  -n educates --set clusterIngress.domain=educates.test   # inventory + ClusterRole render
```

- The embedded StatefulSet / Services / RBAC match the target render, apart
  from the preserved Educates customizations and the curated RBAC above.
- The `config.yaml` of the handler's `vc-config-my-vcluster` Secret, with
  ingress off and on, validates against the target chart's
  `values.schema.json` (`jsonschema` under `uv run`).
- `K8S_VERSIONS` resolves: the default, each listed version, and a dropped
  version falling back to the default.

The authoritative check is a **runtime smoke test** on a kind cluster built
from the branch (`make local-build`, then `hack/harnesses/local-cluster.sh
create`): the session-acceptance harness's `terminal-vcluster` fixture
(`hack/harnesses/session-acceptance/`, see its README) checks that the
control-plane pod reaches Ready, the kubeconfig Secret is copied into the
session, and `kubectl` and the console use the virtual cluster. Run it with
the default version and once more at the oldest version in `K8S_VERSIONS`,
especially when that version is outside vcluster's release lists: copy the
fixture to a temporary fixture directory whose workshop sets `version`, and
remove that directory afterwards.

The harness reports nothing about the virtual cluster's version or the
syncer's permissions, so run it with `--hold 5m` and, while the console is
held, read the session's `<session namespace>-vc` namespace:

- `my-vcluster-0` runs the expected `loftsh-kubernetes` init image and
  `vcluster-oss` image;
- the Lease `vcluster-my-vcluster-controller` exists, held by
  `my-vcluster-0` (vcluster creates it only with lease access);
- the syncer log has `Acquired leadership`, and no `forbidden` or
  `may not access leases` line;
- `kubectl version` in the workshop container (the pod labelled
  `deployment=<session namespace>`) reports the expected server version;
- the session-manager log has no `403` / "not currently held" line.

## Post-upgrade checklist

- [ ] `_helpers.tpl` inventory: `loftsh-vcluster` (oss) + `loftsh-kubernetes-v1.NN` set updated (exact patch tags from `K8SVersionMap`)
- [ ] `operator_config.py` constants match the inventory names
- [ ] `application_vcluster.py`: imports, `K8S_VERSIONS`, `K8S_DEFAULT_VERSION` updated
- [ ] `K8S_VERSIONS` aligned with the platform set (`pkg/constants/kubernetes.go`), or divergence agreed with the user
- [ ] `vcluster-all-config.yaml` re-copied from the tag + header pin updated; every key the handler sets still exists
- [ ] `VCLUSTER_OWN_IMAGES` in `hack/generate-image-list.sh` matches vcluster's `CoreDNSVersionMap` for every `K8S_VERSIONS` entry and the rewrite-hosts init image
- [ ] Embedded StatefulSet / Services reconciled against the render, Educates customizations preserved
- [ ] Embedded RBAC reconciled AND mirrored into `educates:session-manager:vcluster` (clusterroles.yaml), superset checked
- [ ] Non-root syncer securityContext kept + flagged for runtime validation
- [ ] A removed `loftsh-kubernetes-v1.NN` name: named in the release notes; added to `v3OnlyImageNames`, its test and `migrating-from-v3.md` when v3 held it (with sign-off)
- [ ] Release note added or rewritten; "Provisioning a virtual cluster" updated; `project-docs` reviewed
- [ ] `application_vcluster.py` parses; chart re-render matches; generated config validates against the chart schema
- [ ] Runtime `terminal-vcluster` fixture passes with the default version and the oldest offered version
- [ ] Air-gap follow-up noted (per-k8s-version image txt files) if full air-gap is in scope

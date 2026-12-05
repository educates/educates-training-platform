Release Procedures
==================

The procedures below are for maintainers cutting release branches, tagging versions, finishing releases and maintaining released lines. They use the terms of the [branching strategy](branching-strategy.md), which describes the branching model itself and the workflow for contributing features and fixes, so read that first.

All of the operations below are maintainer actions and should be run from a direct clone of the canonical repository, where `origin` is the canonical repository, not from a fork. The exceptions are the cases noted below of testing the release process itself in a fork.

If you use Claude Code, the `educates-git-workflow` skill in this repository drives all of these operations, with the project's checks and confirmation gates built in, as described under Claude Code Skill in the [branching strategy](branching-strategy.md).

The version numbers in the examples, such as `4.0.0` and `support/3.7.x`, only illustrate the commands, so substitute the current versions.

Updates to the Documentation
----------------------------

Documentation changes follow the normal development workflow, landing on `develop` through `feature/*` or `bugfix/*` branches and pull requests, the same as code changes. The published documentation web site provides a `latest` version built from the `develop` branch alongside the `stable` version built from the `main` branch, so documentation changes which have not yet shipped in a release are still publicly accessible from the `latest` version, and there is no separate process for pushing documentation updates out between releases.

Before any release is performed, documentation should first be updated for any changes being made in the release. Documentation updates should consist of:

* Additions or updates to core documentation related to any new features or changes.
* Addition of release notes for the release. This should be added to the [project-docs/release-notes](../project-docs/release-notes) directory.
* Link the release notes into the documentation table of contents. This should be added to [project-docs/index.rst](../project-docs/index.rst).

Where changes are non trivial or need further explanation, the release notes should include a cross reference to other parts of the documentation describing the feature.

Once a `release/*` branch has been cut, release notes and documentation updates for that release count as stabilization work and are made on the `release/*` branch. They reach `develop` through the back-merge when the release is finished.

The support branch of a maintained line is never merged into `develop`, so the release notes of its patch releases reach the `latest` version of the documentation only when they are copied onto `develop`, as described under Support Branches and Patch Releases below.

Updating the Host Images
------------------------

The `educates` CLI runs three images as shared host services on a developer's Docker, for the local registry and its mirrors, the DNS resolver and the router which serves every local cluster. The [hack/list-host-images.sh](../hack/list-host-images.sh) script lists them with the Go constants which pin them.

No dependency bot reads those constants, so an image rebuilt with security fixes reaches developers only once its pin moves, and a pin moves only by hand.

For the local registry and its mirrors, a released CLI runs the `educates-docker-registry` image of its own release in place of the registry pin. That image is built from [docker-registry/Dockerfile](../docker-registry/Dockerfile), so a vulnerability in it is fixed there, and the fix reaches developers with the next release. Only a CLI built against `localhost:5001` runs the image of the registry pin, since the local registry can't serve the image it runs itself.

Before any release, each pin whose image has a fixable vulnerability or a newer release should be moved, and a release notes entry added for it. To see what each pinned image carries, you can run:

```
hack/scan-host-images.sh
```

This will scan each pinned image and report the vulnerabilities which have a fix. The pins should be moved before the first release candidate is tagged, so that the rc builds carry the new images, and once the `release/*` branch has been cut, a pin moved for a vulnerability is a stabilization fix made on that branch.

If you use Claude Code, the `educates-upgrade-host-images` skill in this repository does all of this, including the check that a new HAProxy image accepts the configuration the CLI renders for the router.

Between releases, the Host Images Scan workflow, [.github/workflows/host-images-scan.yaml](../.github/workflows/host-images-scan.yaml), scans the pinned images every week. While an image has a fixable vulnerability of High or Critical severity, the workflow keeps one issue open with the latest report, titled "Fixable vulnerabilities in the CLI's host container images", and it closes the issue once a scan finds none.

An open issue is the signal to move the pin as a security fix, on `develop` and on every maintained line whose CLI pins the same image, as described under Propagating Fixes Across Maintained Lines below.

Release Artefacts
-----------------

A release build, triggered by pushing a version tag, produces:

* Container images pushed to `ghcr.io/<owner>/educates-*`, for the platform components such as session-manager, training-portal and secrets-manager, the installer operator (`educates-operator`), the workshop base and language environments, the CLI (`educates-cli`) and the Docker Desktop extension.
* Two Helm charts pushed to `oci://ghcr.io/<owner>/charts/`, the `educates-installer` chart of the operator, which users install with `helm install` or point Argo CD or Flux at, and the `educates-training-platform` chart of the runtime alone, without the operator. The chart tarballs are also attached to the GitHub release.
* The `educates` CLI binaries for Linux and macOS (amd64 and arm64), attached to the GitHub release together with a `checksums.txt`.
* A list of every image an install can need, pinned by digest, as `educates-images-<version>.txt`, generated by [hack/generate-image-list.sh](../hack/generate-image-list.sh) and attached to the GitHub release. It holds the platform and workshop images at the released version, the images the vcluster workshop application runs and the upstream cluster service images from the vendored charts, and users of an air-gapped install mirror these under the same names into their internal registry, with a tool such as `skopeo` or `crane`, then install with the registry overrides, the `educates-installer` chart's `development.imageRegistry` and `EducatesClusterConfig.spec.imageRegistry.prefix`.
* The JSON schemas of the CLI configuration, for a final release only, deployed to GitHub Pages at `https://schemas.educates.dev/cli/v1alpha1/<Kind>.json`, or for a fork at `https://<owner>.github.io/educates-training-platform/...`. A failed deploy, as where a fork has not enabled Pages, does not fail the release, and the one time setup of Pages and DNS, and the registration with SchemaStore, are described in the [CLI JSON schemas](json-schemas.md).
* A GitHub release for the tag, marked as a pre-release when the tag contains a `-`, as alpha, beta and rc tags do.

Release Versioning and Stamping
-------------------------------

The committed tree tracks the last released version. After `4.0.1` ships, the charts carry a `version` and `appVersion` of `4.0.1`, and stay at that on `develop` until the next release is prepared.

Until the first 4.x release ships, the tree carries the development placeholder version `4.0.0-alpha.1`, with the `appVersion` of the runtime charts still at `3.7.1`, the last 3.x runtime. The first `release-prep` retires it.

The version bump is a single commit made on the `release/*` branch during stabilization, as described under Cutting a Release Branch below, and is produced by running:

```
make release-prep VERSION=4.0.1
```

This will run [hack/stamp-release-version.sh](../hack/stamp-release-version.sh) in full mode, which rewrites every place a version or registry appears, so that the whole tree stays consistent under one command. The diff should be reviewed and committed on the release branch, and the back-merge then carries it to `develop`.

Note that it needs `helm`, since it repackages the runtime subchart tarballs the operator embeds.

The `REGISTRY_HOST` and `REGISTRY_NAMESPACE` variables default to `ghcr.io` and `educates`, so that the image registry annotations stay at the canonical values. They should only be overridden when preparing a release from a fork.

The `release-prep` target, through the stamp script, rewrites:

* The `version` and `appVersion` of the `educates-installer` chart, of the `educates-training-platform` umbrella chart, including its `dependencies[].version` pins, and of the five runtime subcharts. Stamping `appVersion` too is what makes a release consistent, since the runtime images the charts reference are then exactly the ones the same release run published.
* The `educates.dev/image-registry-host` and `educates.dev/image-registry-namespace` annotations on every chart which renders images, set to `REGISTRY_HOST` and `REGISTRY_NAMESPACE`. These annotations give the default registry, at publish time, of every image reference a chart renders, and for an upstream release the rewrite changes nothing, since the committed annotations already name `ghcr.io` and `educates`.
* The `//go:embed` filenames and `<X>ChartVersion` constants in `installer/operator/vendored-charts/embed.go`, which name the five runtime subchart tarballs at the stamped version. The tarballs themselves are repackaged at that version too, but they are gitignored build output, so they are not part of the commit and have no `SHA256SUMS` entries.
* The CLI's embedded copy of the `educates-installer` chart, regenerated from the stamped chart.

Note that the upstream cluster service charts, for cert-manager, Contour, external-dns and Kyverno, are not touched, since they are only ever vendored again on purpose, with `make vendor-charts`.

The release workflow runs the same stamp script again from the git tag at build time. It runs before the operator image build, so that the image embeds the runtime subchart tarballs at the released version, with `--charts-only` in the four CLI binary builds and the CLI image build, to stamp the chart embedded in the CLI, and in the `publish-charts` job.

On a properly prepared release this changes nothing, since it derives the version already committed, but it remains the authority at publish time, so a tag pushed without a `release-prep` commit, such as a test tag in a fork, still produces correctly versioned artefacts.

The CLI binaries also get their version from the tag, and their image registry from the owner of the repository, through `-ldflags` setting `main.projectVersion` and `main.imageRepository`. The container images are tagged from the tag by `docker/metadata-action`.

For example, for an upstream release, tagging `4.2.0` after a `make release-prep VERSION=4.2.0` commit publishes charts at a `version` and `appVersion` of `4.2.0`, whose annotations resolve images to `ghcr.io/educates`, matching the images the same run pushed.

For a release from a fork, `<user>/educates-training-platform`, you would run:

```
make release-prep VERSION=0.0.1-alpha.1 REGISTRY_NAMESPACE=<user>
```

before tagging `0.0.1-alpha.1`, adding `REGISTRY_HOST` if needed. The published charts then resolve images to `ghcr.io/<user>`, the operator image embeds subcharts stamped `0.0.1-alpha.1` and the CLI binaries default to `ghcr.io/<user>`, so a fork release is self-contained and needs nothing published upstream.

Note that the annotations rewritten for a fork should never be committed to a branch destined for the canonical repository.

The stamping relies on the committed tree staying uniform, with one chart version everywhere, identical annotations and `embed.go` naming each runtime subchart at its chart version. This is enforced by [hack/lint-chart-versions.sh](../hack/lint-chart-versions.sh), the first check `make ci-operator` runs in the installer operator CI workflow, which a `release-prep` commit keeps passing because it rewrites every location at once.

If you only want to see what a release would produce without committing it, you can run `make release-prep VERSION=X.Y.Z` in a separate clone, or discard the changes it makes to the working tree afterwards.

Triggering a Development Build
------------------------------

For any individual code changes the developer of the changes should have already built and tested the changes on their local system. If a complete build of Educates consisting of all code changes for a release is required, a build can be triggered using a GitHub actions workflow dispatch trigger event. This can be done from the GitHub actions page of the main Educates GitHub repository located at:

* [https://github.com/educates/educates-training-platform/actions](https://github.com/educates/educates-training-platform/actions)

![](github-actions-build.png)

From the GitHub actions page select "Build and Publish Images" from the list of workflows, then click on the "Run workflow" dropdown. In the drop down select the branch to build and the list of platforms to run the build for. This will usually be the `develop` branch, but a build can equally be run from a `release/*` branch during stabilization, or a `support/*` branch when preparing a patch release.

By default the build will only be run for the `linux/amd64` platform. The `linux/arm64` platform can instead be selected, or both, by selecting `linux/amd64,linux/arm64`. Note that any `linux/arm64` build will take significantly longer as the build is done under GitHub actions using the QEMU machine emulator and virtualizer.

Being a development build, all the container images and client programs will be created, but no version stamping occurs, no Helm charts are published and no GitHub release is created. A development build is installed with the CLI, which carries the operator chart embedded, or with `helm install` from a clone of the repository.

The CLI binaries for all platforms can be downloaded from the build artefacts of the GitHub actions workflow run. For a build of the `develop` branch, the Linux binaries are also available from the `ghcr.io/educates/educates-cli:develop` container image, from which you can copy them with `docker create` and `docker cp`.

A development build prior to a release would be done against the main Educates GitHub repository. If necessary a developer of some changes could also trigger such a build using GitHub actions from their fork of the Educates GitHub repository. In this case all container image references will resolve to images built and pushed to the developers GitHub container registry namespace and not that of the main Educates GitHub repository. For more complicated changes, it possibly should be a requirement that a developer do a full development build from their fork and test it before creating a pull request with their changes.

Note that builds done in a fork will only include container images built for the `linux/amd64` platform by default, due to the significantly longer build times required for `linux/arm64`. If you need a build in a fork to include support for the `linux/arm64` platform, create a GitHub secret in the repository fork called `TARGET_PLATFORMS` with a value of `linux/arm64` or `linux/amd64,linux/arm64`.

Tagged Pre-release Versions
---------------------------

Development builds created by manually invoking the GitHub actions workflow are mutable and would be replaced by a subsequent development build. If you want to generate a more official pre-release version for testing, an alpha, beta or release candidate, you can create a version tag against the appropriate commit and push the tag to GitHub.

Pushing the tag will automatically trigger the GitHub actions workflow to run. A pre-release tag produces all the release artefacts described above apart from the JSON schemas, including the Helm charts published to the OCI registry, with the GitHub release marked as pre-release.

The format of the tags for pre-release builds are:

* `X.Y.Z-alpha.N`
* `X.Y.Z-beta.N`
* `X.Y.Z-rc.N`

The pre-release stages mark increasing maturity on the road to a final release, and which branch each is tagged on follows from the feature freeze line described below:

* Alpha - Early and unstable. Features for the release are still being added and may change or break, and APIs are not settled, so alpha builds are for early testing of work in progress. Alpha tags are made on `develop`, before feature freeze.
* Beta - Feature complete, or nearly so, but not yet stabilized. The intended scope of the release is present and the focus shifts from adding features to finding and fixing bugs, but breakage is still expected. Beta tags are made on `develop`, still before feature freeze, but later in that window than alpha tags.
* Release candidate (rc) - Believed ready to ship. The release is frozen for features and on the `release/*` branch, and only fixes for genuine release blockers go in. Each rc is a concrete candidate for the final release, and if no blocker is found, that exact code becomes the release. Rc tags are made on the `release/*` branch, after feature freeze.

The `release-prep` version bump only happens on the `release/*` branch, so alpha and beta versions tagged on `develop` still carry the previous release's version in their committed tree. This does no harm, since the workflow stamps every tag build from the tag itself, so the published alpha and beta artefacts carry the correct version regardless.

The rc and final builds, tagged after the bump, also match their committed tree.

Note that GitHub cannot enforce this placement, since a tag names a commit, not a branch, so it is a convention upheld by process. Nothing pushes a tag automatically, so to tag a pre-release version, such as a release candidate, you should create the tag and push it explicitly by running:

```
git switch release/4.0.0
git tag 4.0.0-rc.1
git push origin 4.0.0-rc.1
```

Once pushed to the canonical repository, a version tag is immutable, since the tag ruleset blocks updates and deletions, so a tag cannot be moved or removed afterwards without bypassing the ruleset. If a pre-release build turns out to be broken, move on to the next pre-release number rather than attempting to tag again.

Version tags can also be created in a fork, in which case the GitHub release will be added against the fork and not the main GitHub repository.

Because the same tag might be used in the main GitHub repository, which would be propagated to the fork when the repositories are synchronized, use of these tags is discouraged in forks except for testing release procedures. If done for this purpose, it is suggested that a tag of the form `0.0.1-???.N` be used, and that after testing both the tag and GitHub release be deleted from the fork once no longer required, so that the same tag can be used again in such future testing.

Note that the chart versions and image tags pushed to the fork's `ghcr.io` namespace by the test release should be deleted as well.

Cutting a Release Branch
------------------------

A `release/*` branch isolates the stabilization of a version from ongoing development. It is named for the target version as `release/<major>.<minor>.<patch>`, for example `release/4.0.0`. It is only created once a release is imminent, not during active development.

The dividing line is feature freeze. Everything before it happens on `develop` and everything after it on the `release/*` branch, so while features are still landing for the release, that work stays on `develop`, and alpha and beta tags are made there.

At feature freeze, the `release/*` branch should be created from `develop` by running:

```
git switch develop
git pull
git switch -c release/4.0.0
git push -u origin release/4.0.0
```

From this point the release is frozen and no new features go onto it. Only stabilization work should be done on the `release/*` branch, which is bug fixes, the version bump, changelog and documentation updates.

The version bump is a `make release-prep VERSION=X.Y.Z` commit, as described under Release Versioning and Stamping above. It should be run early in stabilization, so that the rc builds tagged on the branch carry the right version in their committed tree, and run again if anything it touches changes later, which is safe since a second run only repeats the first.

Rc builds are tagged on this branch, since it holds the exact code being proposed for release.

Cutting the branch at feature freeze lets the team start adding features to `develop` for the next version while this release is being finalized.

Fixes During Stabilization
--------------------------

A small fix found during stabilization can be committed directly to the release branch, switching to it with:

```
git switch release/4.0.0
```

and pushing the fix once committed with:

```
git push
```

A larger fix which warrants its own review or CI run goes on a `bugfix/*` branch created from the release branch, which you can create by running:

```
git switch release/4.0.0
git switch -c bugfix/some-fix
```

Once the fix is committed, it is merged back through a pull request targeting the release branch, which you can open by running:

```
git push -u origin bugfix/some-fix
gh pr create --base release/4.0.0 --head bugfix/some-fix --title "Fix ..."
```

To pull in a fix which already exists on `develop`, you can cherry-pick it by running:

```
git switch release/4.0.0
git cherry-pick <commit-sha>
git push
```

Note that `develop` should never be merged into the release branch instead, since that drags all of the work in progress on `develop` into the release and defeats the freeze.

Creating the Final Release
--------------------------

Because the shared branches are protected by GitHub rulesets which require pull requests, the merges which finish a release go through pull requests, not a direct push. A local helper command which merges and pushes, such as `git flow release finish`, does not work against these branches, because its push is a direct push the ruleset rejects.

To start, create a pull request merging the release branch into `main` by running:

```
gh pr create --base main --head release/4.0.0 --title "Release 4.0.0"
```

or open it in the GitHub web UI. The pull request is then reviewed and merged.

Once it is merged, tag the final release on the merge commit on `main` by running:

```
git switch main
git pull
git tag 4.0.0
git push origin 4.0.0
```

The format of the tag for a final release is `X.Y.Z`, with no suffix. Only final release tags are ever made on `main`. Pushing the tag triggers the GitHub actions workflow, which produces the full set of release artefacts described above and a GitHub release not marked as pre-release.

Next, `main` should be merged back into `develop`, so that `develop` reflects what shipped. To do this, create a branch for the merge by running:

```
git switch develop
git pull
git switch -c merge/4.0.0-to-develop
git merge main
```

resolving any conflicts and committing the merge, then push the branch and open a pull request into `develop` by running:

```
git push -u origin merge/4.0.0-to-develop
gh pr create --base develop --head merge/4.0.0-to-develop --title "Back-merge 4.0.0 into develop"
```

or open it in the GitHub web UI. The pull request is then reviewed and merged.

Finally, delete the finished release and back-merge branches by running:

```
git push origin --delete release/4.0.0
git push origin --delete merge/4.0.0-to-develop
```

The back-merge ensures that the release's stabilization fixes and its version bump commits are not lost, and that `develop` reflects exactly what shipped.

The release branch and the `merge/X.Y.Z-to-develop` branch are both short lived. Once merged and tagged they have done their job, and the permanent record is the tag and the merge commits, not the branches.

Deleting them is a deliberate step, which should be kept on the release checklist so that stale `release/*` and `merge/*` branches don't accumulate. The remote `merge/*` branch may already have been deleted from the pull request page when the back-merge was merged, in which case the second delete fails with "remote ref does not exist" and can be ignored.

Note that you should not rely on that having happened, since an undeleted back-merge branch otherwise lingers silently.

Once the workflow completes, you should verify that the release is installable from the published artefacts alone. To pull the published charts, run:

```
helm pull oci://ghcr.io/educates/charts/educates-installer --version X.Y.Z
helm pull oci://ghcr.io/educates/charts/educates-training-platform --version X.Y.Z
```

Then confirm that a cluster install from the published chart reaches `Ready`, either by running `educates admin platform deploy` with the released CLI, or by installing the chart with:

```
helm install educates-installer oci://ghcr.io/educates/charts/educates-installer --version X.Y.Z --namespace educates-installer --create-namespace
```

and then applying the platform custom resources.

As with pre-release tags, a pushed final release tag is immutable on the canonical repository and cannot be moved or removed.

Creation of a final release in a fork should only be done if testing the release process. In this case the version tag `0.0.1` should be used and the tag and GitHub release should be deleted from the fork once the test has been completed.

Support Branches and Patch Releases
-----------------------------------

A support branch is not created by default. One is created only when there is an actual need to patch a released line, typically when development of the next `<major>.<minor>` will take a while and the current line needs fixes in the meantime, and until that need arises, no support branch exists for the line.

More than one can be active at the same time when older versions still need patching, for example `support/3.6.x` for a user who cannot leave 3.6, alongside `support/3.7.x`.

When one is needed, it is created from `main` at that line's latest release tag, following the `support/<major>.<minor>.x` convention, by running:

```
git switch -c support/3.7.x 3.7.0
git push -u origin support/3.7.x
```

where `3.7.0` is the last 3.7 release tag.

All fixes for a line happen on its support branch, through a hotfix branch named for the next patch version. Merges into `support/*` branches have to go through pull requests, the same as for `main` and `develop`, so to make a fix, create the hotfix branch by running:

```
git switch support/3.7.x
git pull
git switch -c hotfix/3.7.1
```

and once the fix is committed, push the branch and open a pull request by running:

```
git push -u origin hotfix/3.7.1
gh pr create --base support/3.7.x --head hotfix/3.7.1 --title "Fix ... (3.7.1)"
```

or open it in the GitHub web UI. The pull request is then reviewed and merged.

Then tag the patch release on the support branch and push the tag, which triggers the same release build as a final release:

```
git switch support/3.7.x
git pull
git tag 3.7.1
git push origin 3.7.1
```

The support branch is never merged into `develop`, so the release notes of the patch release reach the `latest` version of the documentation, which is built from `develop`, only when they are copied there. Once the tag is pushed, copy the notes file as tagged onto a `bugfix/*` branch created from `develop` by running:

```
git switch develop
git pull
git switch -c bugfix/release-notes-3.7.1
git show 3.7.1:project-docs/release-notes/version-3.7.1.md > project-docs/release-notes/version-3.7.1.md
```

then list `release-notes/version-3.7.1` in the Release Notes table of contents in `develop`'s [project-docs/index.rst](../project-docs/index.rst), in version order with the newest first, and commit both files.

The copy is the record of what was released, so it should stay byte for byte as tagged, even where the file falls short of the style newer release notes follow. It is verbatim when the commands:

```
git rev-parse 3.7.1:project-docs/release-notes/version-3.7.1.md
git rev-parse HEAD:project-docs/release-notes/version-3.7.1.md
```

print the same blob hash. To finish, push the branch and open a pull request into `develop` by running:

```
git push -u origin bugfix/release-notes-3.7.1
gh pr create --base develop --head bugfix/release-notes-3.7.1 --title "Add the 3.7.1 release notes"
```

or open it in the GitHub web UI. The pull request is then reviewed and merged.

When a maintained line reaches the end of its security-support window, retire its `support/*` branch. For each maintained line, the length of that window should be decided and documented when the line ships.

Propagating Fixes Across Maintained Lines
-----------------------------------------

A vulnerability usually affects more than one line, often several `support/*` branches as well as `develop`. Every fix should include a decision about which lines it applies to, and it has to land on every affected line which is still maintained.

The default workflow is to apply the fix on the oldest affected maintained line first, then port it forward:

* Fix on the oldest affected line, for example `support/3.6.x`.
* Port forward into each newer maintained line in order (`support/3.7.x`), then into `develop`, by merge or cherry-pick. Cherry-pick is usually cleaner where the surrounding code has diverged.

Working oldest-to-newest keeps the porting in one direction and avoids re-doing the fix. When a fix already exists on a newer line and an older maintained line turns out to be affected, back-port it by cherry-picking down to that older support branch.

Treat "applied to every affected maintained line, including `develop`" as a required checklist item on every security fix, so a patched line never ships alongside another still-vulnerable one.

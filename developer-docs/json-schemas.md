CLI JSON Schemas
================

Each configuration kind of the `educates` CLI, in `cli.educates.dev/v1alpha1`, has a JSON schema under [client-programs/pkg/config/v1alpha1/schemas](../client-programs/pkg/config/v1alpha1/schemas). The schemas are embedded in the CLI with `go:embed`, where they drive the validation of a configuration when a command loads it and the path checks of `local config set`, and they are published for editor support.

How each schema is maintained depends on its kind:

* `EducatesLocalConfig`, `EducatesGKEConfig`, `EducatesEKSConfig` and `EducatesInlineConfig` - Maintained by hand alongside their Go types.
* `EducatesLocalMirrors` - Maintained by hand too. It is not a cluster configuration kind but the data home's `mirrors.yaml`, which declares the registry mirrors every local cluster shares, so it stays out of `EducatesAnyConfig` and has its own SchemaStore entry.
* `EducatesLocalRouter` - Maintained by hand too, and not a cluster configuration kind either. It is the data home's `router.yaml`, which declares the router address every local cluster shares, so it also stays out of `EducatesAnyConfig` and has its own SchemaStore entry.
* `EducatesConfig` - Generated from the OpenAPI schemas of the operator's CRDs, and regenerated with `make generate-cli-schemas`. The client-programs CI workflow fails when the committed schema drifts from them.
* `EducatesAnyConfig` - An umbrella schema over the five cluster configuration kinds, a `oneOf` chosen by kind, used only for matching by file name in editors through SchemaStore. It is not embedded in the CLI, and when a new configuration kind ships, its `$ref` should be added here.

Publishing
----------

The `publish-schemas` job in the release workflow deploys the schemas to this repository's GitHub Pages site on every final release tag, at paths matching the `$id` of each schema. Pre-release tags, for alpha, beta and rc versions, skip the job, so the published schemas only change with a final release. The schemas are published at:

```
https://schemas.educates.dev/cli/v1alpha1/<Kind>.json
```

A fork deploys to `https://<owner>.github.io/educates-training-platform/...`, with no custom domain. The job is marked `continue-on-error`, so the failed deploy of a fork which never enabled Pages does not fail its release.

One time setup
--------------

The upstream repository needs GitHub Pages set up once. In the Pages settings of the repository, the source should be GitHub Actions and the custom domain `schemas.educates.dev`, for which GitHub provisions the TLS certificate. The DNS then needs a `CNAME` record for `schemas.educates.dev` pointing at `educates.github.io.`.

Editor discovery
----------------

Editors find the schemas by two mechanisms, a modeline in the file and the file name matching of SchemaStore.

The `educates local config init` command writes a `# yaml-language-server: $schema=…/EducatesLocalConfig.json` header, so any editor with a YAML language server validates the file immediately. A hand-written file of a scenario kind can carry the same modeline, with the URL of its kind.

The CLI writes `mirrors.yaml` with the `…/EducatesLocalMirrors.json` modeline whenever it creates the file, as the v3 migration and `educates local mirror deploy` do, and a hand-written one can carry it too. It writes a missing `router.yaml` with the `…/EducatesLocalRouter.json` modeline, as `educates local config init` and `educates local cluster create` do.

SchemaStore matches files without a modeline by their file names. Registering with it is a one time pull request against [SchemaStore/schemastore](https://github.com/SchemaStore/schemastore), adding the following to `src/api/json/catalog.json`:

```
{
  "name": "Educates CLI config",
  "description": "Educates training platform CLI configuration (cli.educates.dev/v1alpha1)",
  "fileMatch": ["**/educates/config.yaml", "**/educates/clusters/*/config.yaml", "*.educates.yaml"],
  "url": "https://schemas.educates.dev/cli/v1alpha1/EducatesAnyConfig.json"
},
{
  "name": "Educates CLI registry mirrors",
  "description": "Registry mirrors shared by every Educates local cluster (cli.educates.dev/v1alpha1)",
  "fileMatch": ["**/educates/mirrors.yaml"],
  "url": "https://schemas.educates.dev/cli/v1alpha1/EducatesLocalMirrors.json"
},
{
  "name": "Educates CLI router address",
  "description": "Router address shared by every Educates local cluster (cli.educates.dev/v1alpha1)",
  "fileMatch": ["**/educates/router.yaml"],
  "url": "https://schemas.educates.dev/cli/v1alpha1/EducatesLocalRouter.json"
}
```

The pull request should be filed after the first release publishes the schemas, so that the URLs resolve.

The `**/educates/config.yaml` pattern matches the configuration of the default local cluster at `$XDG_DATA_HOME/educates/config.yaml` in the CLI data home, and `**/educates/clusters/*/config.yaml` that of a named local cluster. The `*.educates.yaml` pattern matches files of a scenario kind kept in user repositories under that name, while `**/educates/mirrors.yaml` matches the data home's registry mirrors file and `**/educates/router.yaml` its router file.

Note that SchemaStore requires a positive and a negative test file under `src/test/`, for which a minimal `EducatesLocalConfig`, holding only its `apiVersion` and `kind`, serves as the positive case.

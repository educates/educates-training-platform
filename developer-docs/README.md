Developer Documentation
=======================

The Educates project consists of the following Git repositories:

* Educates Training Platform - https://github.com/educates/educates-training-platform
* Educates GitHub Actions - https://github.com/educates/educates-github-actions

The Educates Training Platform repository (this repository), holds all source code for building and making releases of the core platform, as well as documentation.

The Educates GitHub Actions repository holds GitHub actions to assist in publishing workshops to GitHub container registry.

If wanting to contribute to Educates, you can build and deploy a local copy of Educates by following the [build instructions](build-instructions.md).

If you need to check a change by hand in real workshop sessions, on a local cluster of its own built from your change, you can use the [harnesses](../hack/harnesses/README.md), which cover the runtime components with few automated tests, such as session-manager, the training portal and tunnel-manager.

If you want to look at a component's states by hand, such as every failing state of the secrets-manager's resources, you can use the [validation kits](../hack/kits/README.md), which leave the states in an existing cluster for you to inspect, check that the cluster shows them as described and remove them when asked.

If you want to make a theme, or change the colours, fonts and corner radii that Educates itself gives its pages, you can use the [theme tuner](../hack/theme-tuner/README.md), which shows your changes on those pages without a cluster.

For how Git branches and version tags are managed, and the workflow for contributing features and fixes, see the [branching strategy](branching-strategy.md).

For details on the design of Educates and how it works check out notes on it's [platform architecture](platform-architecture.md).

For decisions which shaped the platform, and the reasoning behind them, see the [architecture decision records](adr/README.md).

If you want to learn about future directions the Educates project may take, check out the [project roadmap](project-roadmap.md).

For maintainers, steps required to create a release of Educates are detailed in the [release procedures](release-procedures.md).

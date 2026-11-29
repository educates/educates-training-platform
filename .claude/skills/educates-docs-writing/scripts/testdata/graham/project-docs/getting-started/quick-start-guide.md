To download the Educates CLI visit the releases page at:

* [https://github.com/educates/educates-training-platform/releases](https://github.com/educates/educates-training-platform/releases)

Find the most recent released version and download the `educates` CLI program for your platform.

* `educates-linux-amd64` - Linux (amd64)
* `educates-linux-arm64` - Linux (arm64)
* `educates-darwin-amd64` - macOS (amd64)
* `educates-darwin-arm64` - macOS (arm64)

Rename the downloaded program to `educates`, make it executable (`chmod +x educates`), and place it somewhere in your application search path.

To download the latest version using `curl` and mark it executable, you can use the appropriate command for your operating system and architecture below.

::::{tab-set}

:::{tab-item} Linux (amd64)
```
curl -o educates -sL https://github.com/educates/educates-training-platform/releases/latest/download/educates-linux-amd64 && chmod +x educates
```
:::

:::{tab-item} Linux (arm64)
```
curl -o educates -sL https://github.com/educates/educates-training-platform/releases/latest/download/educates-linux-arm64 && chmod +x educates
```
:::

:::{tab-item} macOS (amd64)
```
curl -o educates -sL https://github.com/educates/educates-training-platform/releases/latest/download/educates-darwin-amd64 && chmod +x educates
```
:::

:::{tab-item} macOS (arm64)
```
curl -o educates -sL https://github.com/educates/educates-training-platform/releases/latest/download/educates-darwin-arm64 && chmod +x educates
```
:::

::::

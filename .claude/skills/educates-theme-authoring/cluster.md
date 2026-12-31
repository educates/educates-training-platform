# Trying a Theme on a cluster

The steps are those of "Checking a theme on a local cluster" on the themes
page, with the secret of its "Providing a theme". Read both sections. What
follows is what they don't say, because you run the steps for someone else.

## Which cluster

`educates local cluster list` names the local clusters. Ask the user which one
to use. Creating one, or starting a stopped one, is a step of the plan below. A
cluster which isn't in the list isn't a local cluster: go to
[Any other cluster](#any-other-cluster).

Name the cluster in every command, since the current context can be another
one:

- `educates`: `--local-cluster=<name>`, which is `--local-cluster=` with
  nothing after it for the one listed as `(default)`.
- `kubectl`: `--context <context>`, from the list's CONTEXT column, on both
  sides of a pipe.

## Show the plan

These read, and change nothing:

1. `educates admin platform deploy --local-config --local-cluster=<name> --diff`
   shows what a deploy would change before the Theme is part of it. Anything
   there is a change the user didn't ask for. Another chart version or another
   operator image means that this `educates` isn't the build the cluster runs,
   and a deploy would replace the cluster's Educates: ask the user for the one
   which installed it. **Stop.** When the cluster has no configuration, it was
   created from a file: ask the user for that file, edit it in place of the
   configuration below, and deploy with `--config <file>` in place of
   `--local-config`.
2. The secret, in the namespace `themes`, and the test portal, both named for
   the Theme, such as `example-theme` and `example-theme-test`. See with
   `kubectl get` that neither name is taken by something else.
3. The configuration as it is and as it would be. In a directory of your own,
   `<work>`, which `mktemp -d` makes, write what
   `educates local config view --raw --local-cluster=<name>` prints to
   `before.yaml`, and copy it to `after.yaml`. There, add the entry for the
   secret under `websiteStyling.themeDataRefs`, beside those it has, and leave
   `defaultTheme` as it is. The `diff -u` of the two goes in the plan.

Show the user the cluster, the secret, that diff, the deploy and what else it
would change, the test portal, the workshop to deploy to it, and how each is
taken back. For the workshop, ask for one of theirs, or offer
`https://github.com/educates/lab-k8s-fundamentals/releases/latest/download/workshop.yaml`,
which has clickable actions. Say that the default Theme stays as it is.
**Stop.** Only a yes to this plan starts the next section, and a plan which
changes needs another.

## Carry it out

1. Create the secret from `<theme>`.
2. Put `after.yaml` in place, as [The configuration](#the-configuration) says.
3. Deploy, with `--local-config` and the cluster's name, and see that the
   `SessionManager` lists the Theme under `spec.themes`.
4. Create the test portal with `--portal` and `--theme-name`, and deploy the
   workshop to it with the same `--portal`.
5. Open the portal, and give the user the list of what to look at from the
   themes page, in each mode the Theme offers. **Stop.**

When they want a change, go back to the tuner, check the Theme, and create the
secret again, which this yes covers. A new session shows the change.

When they are done, offer to take everything back, in this order: the portal,
the entry in the configuration, a deploy, the secret, and the namespace when
you created it.

### The configuration

The CLI validates the configuration when `educates local config edit` puts it
in place, and that command opens an editor. Give it one which makes your
change. Write this to `<work>/editor`, starting at the first column, and make
it executable:

```sh
#!/bin/sh
# Replaces the file $1 with after.yaml. The CLI adds lines which start with ##,
# and opens the file again, with the reason in them, when it refuses it.
here=$(dirname "$0")
plain() { grep -v '^[[:space:]]*##' "$1"; }
if [ "$(plain "$1")" != "$(plain "$here/before.yaml")" ]; then
  echo "Refused by the CLI, for the reason below, or changed since before.yaml:" >&2
  grep '^##' "$1" >&2
  exit 1
fi
cp "$here/after.yaml" "$1"
```

```bash
VISUAL=<work>/editor educates local config edit --local-cluster=<name>
```

It exits 0 when the configuration is in place. When it exits 1, the
configuration is as it was. After a reason, correct `after.yaml`. After a
change since `before.yaml`, which has no reason, make the plan again.

## Any other cluster

Print the commands for the user to run, and run none of them, those which only
read included. Take them from the themes page, with the Theme's directory, the
secret's name and the cluster's `--context` filled in: the secret, the entry
under `themes` for how that cluster is installed, and a test portal which
selects the Theme.

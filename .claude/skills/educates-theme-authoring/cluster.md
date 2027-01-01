# Trying a Theme on a cluster

The steps are those of "Checking a theme on a local cluster" on the themes
page, with the secret of its "Providing a theme". Read both sections. What
follows is what they don't say, because you run the steps for someone else.

## Which cluster

`educates local cluster list` names the local clusters. Ask the user which one
to use. Creating one, or starting a stopped one, is a step of the plan below. A
cluster which isn't in the list isn't a local cluster: go to
[Any other cluster](#any-other-cluster).

Name what each command acts on, here and in the commands you take from the
themes page, since a default can be something of the user's:

- **The cluster**, in every command, as the current context can be another one.
  For `educates`, `--local-cluster=<name>`, which is `--local-cluster=` with
  nothing after it for the one listed as `(default)`. For `kubectl`, `--context
  <context>`, from the list's CONTEXT column, on both sides of a pipe.
- **The portal**, in every `educates cluster` command but `portal list`:
  `--portal <portal>`, with the test portal's name. Without it the CLI takes
  `educates-cli`, which can hold the user's own workshops, and `portal delete`
  doesn't ask.
- **The namespace** of the secret, in every `kubectl` command on it:
  `--namespace themes`.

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
   `kubectl get -o name` that neither name is taken by something else, and
   whether the namespace is there or the plan creates it. Without `-o name`,
   the table of training portals shows the password of each.
3. The configuration as it is and as it would be. In a directory of your own,
   `<work>`, which `mktemp -d` makes, write what
   `educates local config view --raw --local-cluster=<name>` prints to
   `before.yaml`, and copy it to `after.yaml`. There, add the entry for the
   secret under `websiteStyling.themeDataRefs`, beside those it has, and leave
   `defaultTheme` as it is.
4. `educates admin platform deploy --config <work>/after.yaml
   --local-cluster=<name> --diff` shows what the deploy would change with the
   Theme: beside what step 1 showed, one entry under `themes` of the
   `SessionManager`.

Show the user the cluster, the secret, the `diff -u` of the two files, what the
deploy would change, the test portal, the workshop to deploy to it, and how
each is taken back. For the workshop, ask for one of theirs, or offer
`https://github.com/educates/lab-k8s-fundamentals/releases/latest/download/workshop.yaml`,
which has clickable actions. Say that the default Theme stays as it is.
**Stop.** Only a yes to this plan starts the next section, and a plan which
changes needs another.

## Carry it out

1. Create the secret from `<theme>`.
2. Put `after.yaml` in place, as [The configuration](#the-configuration) says.
3. Deploy, with `--local-config` and the cluster's name, and see that the
   `SessionManager` lists the Theme under `spec.themes`.
4. Create the test portal with `--portal <portal>` and `--theme-name`, and
   deploy the workshop to it with `--portal <portal>` and `--file`. Keep the
   name of the workshop, which the CLI prints as it loads it.
5. Open the portal with `educates cluster portal open --portal <portal>`, and
   give the user the list of what to look at from the themes page, in each mode
   the Theme offers. The CLI opens it already logged in, so for the login page
   give them the portal's address, which `educates cluster portal list` shows,
   to open in a private window, and the command for its password, `educates
   cluster portal password --portal <portal>`. **Stop.**

When they want a change, go back to the tuner, check the Theme, and create the
secret again, which this yes covers. A new session shows the change, and the
portal's own pages can take a minute more.

When they are done, offer to take everything back, in this order:

1. The test portal, with `educates cluster portal delete --portal <portal>`.
2. The `Workshop` of the name you kept, with `kubectl delete`, since the CLI
   leaves it on the cluster.
3. The entry in the configuration. Write `before.yaml` again from the
   configuration as it is now, copy it to `after.yaml`, take out there only what
   you added, and put it in place. The `after.yaml` of the plan lacks what the
   user changed since.
4. A deploy, and see that the `SessionManager` no longer lists the Theme.
5. The secret, and the namespace when you created it and no other secret is in
   it by now.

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
names of the secret, its namespace and the test portal, and the cluster's
`--context` filled in: the secret, the entry under `themes` for how that cluster
is installed, and a test portal which selects the Theme.

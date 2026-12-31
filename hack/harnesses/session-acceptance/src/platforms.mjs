// The Educates platforms a run drives, version 4 and 3.x, each with what the
// run does differently on it: how it reads the install and takes its
// version, how the CLI prints its version, the markup the instruction pages
// render actions in, how the website theme is named to the install, whether
// the run can give the install an authenticated mirror, and whether its pages
// read the theme tokens. The cluster's CRDs tell which platform it runs.

import {
  V3_CONFIG_KEY,
  V3_NAMESPACE,
  V3_SESSION_MANAGER,
  ingressFromInstallConfig,
  installConfigSecretName,
  parseVersion,
  themeDataRefsFromInstallConfig,
} from "./install.mjs";
import { THEMES_IN_INSTALL_CONFIG, THEMES_IN_SESSION_MANAGER } from "./theme.mjs";

// The CRDs that tell the platform a cluster runs: version 4 has the
// EducatesClusterConfig CRD, and 3.x has the training CRDs without it.
const CLUSTER_CONFIG_CRD = "educatesclusterconfigs.config.educates.dev";
const TRAINING_PORTAL_CRD = "trainingportals.training.educates.dev";

// readFromStatus reads a version 4 install from what its custom resources
// publish: the ingress domain and protocol from the EducatesClusterConfig's
// status, and the session-manager chart version the SessionManager's status
// records, or null when it records none.
async function readFromStatus(cluster) {
  const config = await cluster.kubectlJson(["get", CLUSTER_CONFIG_CRD, "cluster"]);
  const ingress = config.status?.ingress;
  if (!ingress?.domain || !ingress?.protocol) {
    throw new Error(`the EducatesClusterConfig of ${cluster.description} publishes no ingress domain and protocol yet`);
  }
  const sm = await cluster.kubectl(["get", "sessionmanagers.platform.educates.dev", "cluster", "-o", "json"]);
  return {
    domain: ingress.domain,
    protocol: ingress.protocol,
    ingressFrom: "the EducatesClusterConfig's status.ingress",
    installedVersion: sm.code === 0 ? (JSON.parse(sm.stdout).status?.installedVersion ?? null) : null,
    themeDataRefs: null,
  };
}

// readFromInstallConfig reads a 3.x install from its session manager's
// install configuration: the ingress domain and protocol, and the website
// theme Secrets the install copies. A 3.x install records no version.
async function readFromInstallConfig(cluster) {
  const deployment = await cluster.kubectlJson(["-n", V3_NAMESPACE, "get", "deployment", V3_SESSION_MANAGER]);
  const name = installConfigSecretName(deployment);
  const secret = await cluster.kubectlJson(["-n", V3_NAMESPACE, "get", "secret", name]);
  const text = Buffer.from(secret.data?.[V3_CONFIG_KEY] ?? "", "base64").toString("utf8");
  if (!text) throw new Error(`the session manager's install configuration, Secret ${V3_NAMESPACE}/${name}, holds no ${V3_CONFIG_KEY}`);
  const ingress = ingressFromInstallConfig(text);
  return {
    domain: ingress.domain,
    protocol: ingress.protocol,
    ingressFrom: `the session manager's install configuration, Secret ${V3_NAMESPACE}/${name}: the domain from clusterIngress.domain, the protocol from ${ingress.protocolFrom}`,
    installedVersion: null,
    themeDataRefs: themeDataRefsFromInstallConfig(text),
  };
}

// Each platform holds:
//
// - major: its major version, which a report records it by;
// - name: how a run names it, as in "a version 4 install";
// - localCluster: whether the version 4 CLI's local clusters can run it;
// - cliVersionArgs: the arguments that make its CLI print its version;
// - actionMarkup: the markup its instruction pages render actions in, which
//   the walk finds and clicks them by;
// - readInstall(cluster): what the run reads of the install, its ingress
//   domain and protocol, where it read them, the version it records and
//   the website themes it copies;
// - installVersion({ installedVersion, cliVersion, cli }): the version of the
//   install, which a fixture's since is compared with, and where it was
//   taken from, from the version the install records or the CLI's;
// - themeNaming: how the run's website theme is named to the install, of
//   theme.mjs;
// - authenticatedMirror: whether the run can give the install an
//   authenticated registry mirror;
// - themeTokens: whether its training portal, dashboard and instructions
//   take their colours from the website theme's tokens, the terminals' among
//   them.

export const VERSION_4 = {
  major: "4",
  name: "version 4",
  localCluster: true,
  cliVersionArgs: ["version", "--full"],
  actionMarkup: "clickable-action",
  readInstall: readFromStatus,
  // Version 4 records the session-manager chart version it installed in the
  // SessionManager's status.
  installVersion({ installedVersion }) {
    if (parseVersion(installedVersion)) return { version: installedVersion, from: "the SessionManager's status.installedVersion" };
    return { version: "4.0", from: "the platform, as the SessionManager's status.installedVersion holds no version" };
  },
  themeNaming: THEMES_IN_SESSION_MANAGER,
  authenticatedMirror: true,
  themeTokens: true,
  toJSON() {
    return this.major;
  },
};

export const VERSION_3 = {
  major: "3",
  name: "3.x",
  localCluster: false,
  // The 3.x CLI has no --full.
  cliVersionArgs: ["version"],
  // The 3.x dashboard script turns each action's code block into a magic
  // code block.
  actionMarkup: "magic-code-block",
  readInstall: readFromInstallConfig,
  // 3.x records no version, and is driven by the 3.x CLI of its release, so
  // its version is that CLI's, and a CLI that reports no 3.x version is
  // refused.
  installVersion({ cliVersion, cli }) {
    if (parseVersion(cliVersion)?.[0] === 3) return { version: cliVersion, from: "the 3.x CLI's version, as a 3.x install records none" };
    throw new Error(`the cluster runs Educates 3.x, which the 3.x CLI of its release drives: pass it with --cli; ${cli} reports ${JSON.stringify(cliVersion ?? "")}`);
  },
  themeNaming: THEMES_IN_INSTALL_CONFIG,
  // A 3.x install takes its image pull secrets when it is deployed.
  authenticatedMirror: false,
  // The 3.x style sheets read no theme token.
  themeTokens: false,
  toJSON() {
    return this.major;
  },
};

// describeInstall returns what a run on the platform takes from the install
// and the CLI driving it: the CLI's version, from what the CLI printed for
// the platform's cliVersionArgs, on standard error as both platforms' CLIs
// print it, the install's version and where it was taken from, and the
// install's description. It refuses an install whose version the platform
// can't take.
export function describeInstall(platform, { installedVersion, cli, cliOutput }) {
  const cliVersion = (cliOutput.stderr || cliOutput.stdout).trim() || "unknown";
  const install = platform.installVersion({ installedVersion, cliVersion, cli });
  return { cliVersion, version: install.version, versionFrom: install.from, description: `Educates ${install.version}, a ${platform.name} install` };
}

// platformFromCrds returns the platform a cluster runs, from its CRD names as
// 'kubectl get crds -o name' prints them.
export function platformFromCrds(output) {
  const names = new Set(
    output
      .split("\n")
      .map((line) => line.trim().replace(/^customresourcedefinition\.apiextensions\.k8s\.io\//, ""))
      .filter(Boolean),
  );
  if (names.has(CLUSTER_CONFIG_CRD)) return VERSION_4;
  if (names.has(TRAINING_PORTAL_CRD)) return VERSION_3;
  throw new Error("no Educates install: the cluster has neither the EducatesClusterConfig CRD nor the TrainingPortal CRD");
}

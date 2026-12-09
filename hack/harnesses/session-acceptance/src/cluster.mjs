// The cluster a run drives, and the commands that reach it: kubectl through
// the cluster's own kube context, and the educates CLI with the cluster
// selected the way the CLI selects it. The cluster is a local cluster of the
// version 4 CLI, or any cluster selected by its kube context, version 4 or
// 3.x, which the run reaches on an ingress address it is given.

import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { parseClusterList } from "../../lib/local-cluster-list.mjs";
import { routerAddressFor } from "../../lib/local-router-status.mjs";
import {
  V3_CONFIG_KEY,
  V3_NAMESPACE,
  V3_SESSION_MANAGER,
  ingressFromInstallConfig,
  installConfigSecretName,
  platformFromCrds,
  themeDataRefsFromInstallConfig,
} from "./install.mjs";

// run runs a command and resolves with its exit code and output. It never
// rejects on a non-zero exit, so callers decide what a failure means.
export function run(command, args, { input, timeout = 300_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + String(error) });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, signal, stdout, stderr });
    });
    child.stdin.end(input ?? "");
  });
}

// mustRun runs a command and rejects, with its output, when it fails.
export async function mustRun(command, args, options) {
  const result = await run(command, args, options);
  if (result.code !== 0) {
    const output = (result.stderr || result.stdout).trim();
    throw new Error(`${path.basename(command)} ${args.join(" ")} failed (exit ${result.code}): ${output}`);
  }
  return result;
}

// contextWorkshopVersion returns the workshop version a run on the cluster
// of a kube context tags fixture images with: the platform and the context,
// made a valid image tag, so that a 3.x run and a version 4 run never share
// a tag in the local registry, even on clusters of the same context name.
export function contextWorkshopVersion(platform, context) {
  return `v${platform}-${context}`.replace(/[^A-Za-z0-9_.-]+/g, "-").slice(0, 128);
}

// Cluster holds what every cluster a run drives shares: its kube context,
// the commands that reach it, and what resolve reads of its Educates
// install.
class Cluster {
  constructor({ cli, context }) {
    this.cli = cli;
    this.context = context;
    // The version 4 CLI writes every local cluster's context into this
    // file, whatever KUBECONFIG says, and the 3.x CLI writes its local
    // cluster's there too, so kubectl reads it from there.
    this.kubeconfig = path.join(os.homedir(), ".kube", "config");
    // The address Chrome and the harness's own requests reach the
    // cluster's ingress on.
    this.ingressAddress = null;
    this.domain = null;
    this.protocol = null;
    // The major version of the platform, "4" or "3", where the ingress
    // domain and protocol were read, and the session-manager chart version
    // a version 4 install records.
    this.platform = null;
    this.ingressFrom = null;
    this.installedVersion = null;
    // On 3.x, the website theme Secrets the install configuration names.
    this.themeDataRefs = null;
  }

  // readPlatform tells the platform the cluster runs from its CRDs.
  async readPlatform() {
    const crds = await this.kubectl(["get", "crds", "-o", "name"]);
    if (crds.code !== 0) throw new Error(`listing the CRDs of ${this.description} failed: ${(crds.stderr || crds.stdout).trim()}`);
    this.platform = platformFromCrds(crds.stdout);
  }

  // readIngress reads the cluster's ingress domain and protocol: from the
  // EducatesClusterConfig's status on version 4, and from the session
  // manager's install configuration on 3.x.
  async readIngress() {
    if (this.platform === "4") await this.readVersion4();
    else await this.readVersion3();
  }

  async readVersion4() {
    const config = await this.kubectlJson(["get", "educatesclusterconfigs.config.educates.dev", "cluster"]);
    const ingress = config.status?.ingress;
    if (!ingress?.domain || !ingress?.protocol) {
      throw new Error(`the EducatesClusterConfig of ${this.description} publishes no ingress domain and protocol yet`);
    }
    this.domain = ingress.domain;
    this.protocol = ingress.protocol;
    this.ingressFrom = "the EducatesClusterConfig's status.ingress";
    const sm = await this.kubectl(["get", "sessionmanagers.platform.educates.dev", "cluster", "-o", "json"]);
    this.installedVersion = sm.code === 0 ? (JSON.parse(sm.stdout).status?.installedVersion ?? null) : null;
  }

  async readVersion3() {
    const deployment = await this.kubectlJson(["-n", V3_NAMESPACE, "get", "deployment", V3_SESSION_MANAGER]);
    const name = installConfigSecretName(deployment);
    const secret = await this.kubectlJson(["-n", V3_NAMESPACE, "get", "secret", name]);
    const text = Buffer.from(secret.data?.[V3_CONFIG_KEY] ?? "", "base64").toString("utf8");
    if (!text) throw new Error(`the session manager's install configuration, Secret ${V3_NAMESPACE}/${name}, holds no ${V3_CONFIG_KEY}`);
    const ingress = ingressFromInstallConfig(text);
    this.domain = ingress.domain;
    this.protocol = ingress.protocol;
    this.ingressFrom = `the session manager's install configuration, Secret ${V3_NAMESPACE}/${name}: the domain from clusterIngress.domain, the protocol from ${ingress.protocolFrom}`;
    this.themeDataRefs = themeDataRefsFromInstallConfig(text);
  }

  kubectl(args, options) {
    return run("kubectl", ["--kubeconfig", this.kubeconfig, "--context", this.context, ...args], options);
  }

  async kubectlJson(args, options) {
    const result = await mustRun("kubectl", ["--kubeconfig", this.kubeconfig, "--context", this.context, ...args, "-o", "json"], options);
    return JSON.parse(result.stdout);
  }

  // runCli runs a CLI command that acts on no cluster.
  runCli(args, options) {
    return mustRun(this.cli, args, options);
  }

  hostname(prefix) {
    return `${prefix}.${this.domain}`;
  }
}

// LocalCluster is a local cluster of the version 4 CLI, which the router
// serves.
export class LocalCluster extends Cluster {
  // name is the named local cluster, or "" for the default local cluster.
  constructor({ name, cli }) {
    super({ cli, context: name ? `kind-educates-${name}` : "kind-educates" });
    this.name = name;
  }

  get description() {
    return this.name ? `local cluster ${this.name}` : "the default local cluster";
  }

  get reachedThrough() {
    return `the router on ${this.ingressAddress}`;
  }

  get workshopVersion() {
    return this.name || "default";
  }

  // resolve reads the cluster's state from the CLI's list of local clusters,
  // its platform and ingress, and the router address, where the router
  // serves every local cluster, from the CLI's router status, which has to
  // show the router running and sending the domain to this cluster.
  async resolve() {
    const list = await mustRun(this.cli, ["local", "cluster", "list"]);
    const row = parseClusterList(list.stdout).find((r) => r.context === this.context);
    if (!row) {
      throw new Error(`${this.description} (kube context ${this.context}) is not in 'educates local cluster list'`);
    }
    if (row.state !== "running") {
      throw new Error(`${this.description} is ${row.state}, not running`);
    }
    await this.readPlatform();
    if (this.platform !== "4") {
      throw new Error(`${this.description} runs Educates 3.x: select it with --context and --ingress-address instead`);
    }
    await this.readIngress();
    const status = await mustRun(this.cli, ["local", "router", "status"]);
    this.ingressAddress = routerAddressFor(status.stdout, { name: this.name, domain: this.domain });
    return this;
  }

  // educates runs a CLI command that acts on a cluster, selecting this one.
  educates(args, options) {
    return mustRun(this.cli, [...args, `--local-cluster=${this.name}`], options);
  }
}

// ContextCluster is the cluster of a kube context, which the run reaches on
// the ingress address it is given, such as a 3.x local cluster publishing
// its ingress on this host.
export class ContextCluster extends Cluster {
  constructor({ context, ingressAddress, cli }) {
    super({ cli, context });
    this.ingressAddress = ingressAddress;
  }

  get description() {
    return `the cluster of kube context ${this.context}`;
  }

  get reachedThrough() {
    return `the ingress address ${this.ingressAddress}`;
  }

  get workshopVersion() {
    return contextWorkshopVersion(this.platform, this.context);
  }

  // resolve reads the cluster's platform and ingress.
  async resolve() {
    await this.readPlatform();
    await this.readIngress();
    return this;
  }

  // educates runs a CLI command that acts on a cluster, selecting this one
  // by its kube context, as both the version 4 and the 3.x CLI take it.
  educates(args, options) {
    return mustRun(this.cli, [...args, "--kubeconfig", this.kubeconfig, "--context", this.context], options);
  }
}

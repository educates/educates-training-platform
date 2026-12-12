// The cluster the harness checks, reached with kubectl through one kube
// context.

import { spawn } from "node:child_process";

// run starts command with args, writes input to its standard input when
// given, and resolves to { code, stdout, stderr } once it exits. A command
// still running after timeout milliseconds is killed, and resolves with a
// null code and the timeout at the end of its stderr.
export function run(command, args, { input, timeout = 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      stderr += `\n${command} did not finish within ${timeout / 1000} seconds`;
      child.kill();
    }, timeout);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    child.stdin.end(input ?? "");
  });
}

export class Cluster {
  constructor(context) {
    this.context = context;
  }

  kubectl(args, options) {
    return run("kubectl", ["--context", this.context, ...args], options);
  }

  async mustKubectl(args, options) {
    const result = await this.kubectl(args, options);
    if (result.code !== 0) throw new Error(`kubectl ${args.join(" ")}: ${result.stderr.trim() || `exit status ${result.code}`}`);
    return result;
  }

  // serverVersion returns the API server's gitVersion, such as "v1.36.4".
  async serverVersion() {
    const { stdout } = await this.mustKubectl(["version", "--output=json"]);
    return JSON.parse(stdout).serverVersion.gitVersion;
  }

  // validatingPolicies returns the cluster's Kyverno ValidatingPolicy
  // resources, by name.
  async validatingPolicies() {
    const { stdout } = await this.mustKubectl(["get", "validatingpolicies.policies.kyverno.io", "--output=json"]);
    return new Map(JSON.parse(stdout).items.map((p) => [p.metadata.name, p]));
  }

  async apply(objects) {
    await this.mustKubectl(["apply", "--filename=-"], { input: JSON.stringify({ apiVersion: "v1", kind: "List", items: objects }) });
  }

  async deleteNamespaces(names) {
    await this.mustKubectl(["delete", "namespace", ...names, "--ignore-not-found", "--wait=true"], { timeout: 300_000 });
  }

  // dryRun asks the API server to create manifest in namespace without
  // persisting it, so every admission plugin and webhook judges it.
  dryRun(namespace, manifest) {
    return this.kubectl(["create", "--dry-run=server", `--namespace=${namespace}`, "--filename=-"], { input: JSON.stringify(manifest) });
  }
}

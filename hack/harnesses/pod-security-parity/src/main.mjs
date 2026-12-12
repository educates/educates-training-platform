// Pod Security parity harness: on a cluster whose cluster policy engine is
// Kyverno, dry runs each fixture at each Pod Security level, in a namespace
// the bundled cluster policies select and in one where Pod Security
// Admission enforces the level, and checks that Kyverno admits and denies
// what Pod Security Admission does. See README.md beside the src directory.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Cluster } from "./cluster.mjs";
import { FIXTURES } from "./fixtures.mjs";
import { readOutcome } from "./outcome.mjs";
import { judgeCase } from "./verdict.mjs";

const HARNESS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(HARNESS_DIR, "..", "..", "..");
const CLUSTER_POLICIES = path.join(
  REPO_ROOT,
  "installer/charts/educates-training-platform/charts/session-manager/files/kyverno-policies/cluster-policies",
);

const LEVELS = ["baseline", "restricted"];
const NAMESPACE_PREFIX = "pss-parity";
const POLICY_WAIT_SECONDS = 120;
const CONCURRENCY = 8;

const USAGE = `Usage: run.sh [options]

Dry runs pods and workloads at the baseline and restricted Pod Security
levels, once in a namespace the bundled Kyverno cluster policies select and
once in a namespace where Pod Security Admission enforces the level, and
checks that Kyverno admits and denies what Pod Security Admission does. The
cluster's cluster policy engine must be Kyverno. Creates four namespaces
named ${NAMESPACE_PREFIX}-*, and deletes them at the end.

  --local-cluster <name>   the named local cluster to check (default: the
                           default local cluster, or EDUCATES_LOCAL_CLUSTER)
  --context <name>         the kube context of the cluster to check, in place
                           of a local cluster
  --keep                   leave the namespaces in place
  -h, --help               print this help

Exit status: 0 when every check passed, 1 when one failed or the run
stopped on an error, 2 when the run could not start.`;

class UsageError extends Error {}

function parseOptions() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        "local-cluster": { type: "string" },
        context: { type: "string" },
        keep: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (e) {
    throw new UsageError(e.message);
  }
  if (values.context && values["local-cluster"]) throw new UsageError("pass --local-cluster or --context, not both");
  return values;
}

// kubeContext returns the context the CLI gives a local cluster, kind's
// context for its kind cluster.
function kubeContext(options) {
  if (options.context) return options.context;
  const name = options["local-cluster"] ?? process.env.EDUCATES_LOCAL_CLUSTER;
  return name ? `kind-educates-${name}` : "kind-educates";
}

// bundledPolicyNames returns the names of the cluster policies the
// session-manager chart bundles, read from its files.
function bundledPolicyNames() {
  const names = [];
  for (const level of fs.readdirSync(CLUSTER_POLICIES)) {
    for (const file of fs.readdirSync(path.join(CLUSTER_POLICIES, level))) {
      const text = fs.readFileSync(path.join(CLUSTER_POLICIES, level, file), "utf8");
      const match = text.match(/^metadata:\n(?:[ ]{2}.*\n)*?[ ]{2}name: (\S+)$/m);
      if (!match) throw new Error(`no metadata.name in ${path.join(level, file)}`);
      names.push(match[1]);
    }
  }
  return names.sort();
}

function condition(policy, type) {
  return policy?.status?.conditionStatus?.conditions?.find((c) => c.type === type);
}

// checkPolicies waits until Kyverno has configured its admission webhook for
// every bundled policy, so that it enforces them, then reports each policy
// that is not ready.
async function checkPolicies(cluster, names, say) {
  const deadline = Date.now() + POLICY_WAIT_SECONDS * 1000;
  let policies = await cluster.validatingPolicies();
  if (!names.some((n) => policies.has(n))) {
    throw new UsageError(`${cluster.context} has none of the bundled cluster policies; is its cluster policy engine Kyverno?`);
  }
  const unconfigured = () => names.filter((n) => condition(policies.get(n), "WebhookConfigured")?.status !== "True");
  while (unconfigured().length && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    policies = await cluster.validatingPolicies();
  }
  const results = [];
  for (const name of names) {
    const policy = policies.get(name);
    if (!policy) {
      results.push({ status: "fail", name, detail: "not on the cluster" });
    } else if (condition(policy, "WebhookConfigured")?.status !== "True") {
      results.push({ status: "fail", name, detail: `Kyverno has not configured its webhook after ${POLICY_WAIT_SECONDS} seconds` });
    } else if (policy.status.conditionStatus.ready !== true) {
      const notReady = policy.status.conditionStatus.conditions.filter((c) => c.status !== "True");
      results.push({ status: "fail", name, detail: `enforced but not ready: ${notReady.map((c) => `${c.type}: ${c.message}`).join("; ")}` });
    } else {
      results.push({ status: "pass", name, detail: "ready" });
    }
  }
  for (const r of results) say(`${r.status.toUpperCase().padEnd(4)}  policy ${r.name}: ${r.detail}`);
  return results;
}

// testNamespaces returns, for each level, the namespace the bundled policies
// select and the namespace where Pod Security Admission enforces the level.
function testNamespaces() {
  const kyverno = (level) => ({
    name: `${NAMESPACE_PREFIX}-kyverno-${level}`,
    labels: {
      "training.educates.dev/policy.engine": "kyverno",
      "training.educates.dev/policy.name": level,
      // Pod Security Admission keeps out of this namespace, so that its
      // verdicts are Kyverno's alone, whatever the cluster's default level.
      "pod-security.kubernetes.io/enforce": "privileged",
    },
  });
  const podSecurity = (level) => ({
    name: `${NAMESPACE_PREFIX}-pod-security-${level}`,
    labels: {
      "pod-security.kubernetes.io/enforce": level,
      "pod-security.kubernetes.io/enforce-version": "latest",
    },
  });
  return Object.fromEntries(LEVELS.map((level) => [level, { kyverno: kyverno(level), podSecurity: podSecurity(level) }]));
}

// inPool runs task on each item, at most limit at a time.
async function inPool(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function checkFixtures(cluster, serverVersion, namespacesByLevel, say) {
  const cases = FIXTURES.flatMap((fixture) => LEVELS.map((level) => ({ fixture, level })));
  const results = await inPool(cases, CONCURRENCY, async ({ fixture, level }) => {
    const observed = { kyverno: readOutcome(await cluster.dryRun(namespacesByLevel[level].kyverno.name, fixture.manifest)) };
    if (fixture.kind === "Pod") observed.podSecurity = readOutcome(await cluster.dryRun(namespacesByLevel[level].podSecurity.name, fixture.manifest));
    return { fixture: fixture.name, level, ...judgeCase(fixture, level, observed, serverVersion) };
  });
  for (const r of results) say(`${r.status.toUpperCase().padEnd(4)}  ${r.level.padEnd(10)}  ${r.fixture}: ${r.detail}`);
  return results;
}

async function main() {
  const options = parseOptions();
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  const cluster = new Cluster(kubeContext(options));
  const say = (message) => console.log(message);

  let serverVersion;
  try {
    serverVersion = await cluster.serverVersion();
  } catch (e) {
    throw new UsageError(`cannot reach the cluster of kube context ${cluster.context}: ${e.message}`);
  }
  say(`Cluster of kube context ${cluster.context}, Kubernetes ${serverVersion}`);

  const results = [...(await checkPolicies(cluster, bundledPolicyNames(), say))];
  const namespacesByLevel = testNamespaces();
  const allNamespaces = LEVELS.flatMap((level) => [namespacesByLevel[level].kyverno, namespacesByLevel[level].podSecurity]);
  // A namespace an earlier run kept goes first, so that each run starts from
  // the labels this run sets.
  await cluster.deleteNamespaces(allNamespaces.map((n) => n.name));
  await cluster.apply(allNamespaces.map((n) => ({ apiVersion: "v1", kind: "Namespace", metadata: { name: n.name, labels: n.labels } })));
  try {
    results.push(...(await checkFixtures(cluster, serverVersion, namespacesByLevel, say)));
  } finally {
    if (options.keep) say(`Kept the namespaces ${allNamespaces.map((n) => n.name).join(", ")}`);
    else await cluster.deleteNamespaces(allNamespaces.map((n) => n.name));
  }

  const count = (status) => results.filter((r) => r.status === status).length;
  say(`${count("pass")} passed, ${count("fail")} failed, ${count("skip")} skipped`);
  return count("fail") ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`pod-security-parity: ${e.message}`);
    process.exit(e instanceof UsageError ? 2 : 1);
  },
);

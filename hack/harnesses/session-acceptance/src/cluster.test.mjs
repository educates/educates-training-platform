import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ContextCluster, LocalCluster, contextRunTag } from "./cluster.mjs";
import { VERSION_3, VERSION_4 } from "./platforms.mjs";

// LIST is what 'educates local cluster list' prints with the default local
// cluster and the named local cluster test2 running.
const LIST = `Router address: 10.10.10.1

NAME        STATE     NODES   KUBERNETES   DOMAIN                CONTEXT
(default)   running   3       v1.36.4      educates.test         kind-educates
test2       running   1       v1.36.4      test2.educates.test   kind-educates-test2
`;

// STATUS is what 'educates local router status' prints for those clusters.
const STATUS = `Router address:   10.10.10.1
Router:           running (educates-router), publishing ports 80 and 443 on 10.10.10.1
Image:            haproxy:3.4.8-alpine@sha256:8aa6458a9d22a8364a2d2ee9ce93de0cc4a2789e3cf63f0b44adc972863724d7

NAME                  CLUSTER     TLS           STATE
educates.test         (default)   passthrough   running
test2.educates.test   test2       passthrough   running
`;

// fakeCli writes an executable that prints LIST for 'local cluster list'
// and status for 'local router status', whatever other arguments it gets,
// removed when the test ends, and returns its path.
function fakeCli(t, status = STATUS) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(dir, "educates");
  fs.writeFileSync(
    cli,
    `#!/bin/sh
case "$1 $2 $3" in
"local cluster list") cat <<'EOF'
${LIST}EOF
;;
"local router status") cat <<'EOF'
${status}EOF
;;
*) echo "unexpected educates $*" >&2; exit 1 ;;
esac
`,
    { mode: 0o755 },
  );
  return cli;
}

// cluster returns the local cluster name, running Educates version 4, whose
// EducatesClusterConfig publishes the ingress domain domain over HTTPS,
// driven by the CLI cli. crds is what 'kubectl get crds -o name' prints.
function cluster(name, domain, cli, crds = "customresourcedefinition.apiextensions.k8s.io/educatesclusterconfigs.config.educates.dev\n") {
  const c = new LocalCluster({ name, cli });
  c.kubectl = async (args) => {
    if (args.join(" ") === "get crds -o name") return { code: 0, stdout: crds, stderr: "" };
    return { code: 0, stdout: JSON.stringify({ status: { installedVersion: "4.0.0-alpha.1" } }), stderr: "" };
  };
  c.kubectlJson = async () => ({ status: { ingress: { domain, protocol: "https" } } });
  return c;
}

test("the default local cluster resolves to the router address", async (t) => {
  const c = await cluster("", "educates.test", fakeCli(t)).resolve();
  assert.equal(c.ingressAddress, "10.10.10.1");
  assert.equal(c.domain, "educates.test");
  assert.equal(c.protocol, "https");
  assert.equal(c.platform, VERSION_4);
  assert.equal(c.install.installedVersion, "4.0.0-alpha.1");
});

test("a named local cluster resolves to the router address", async (t) => {
  const c = await cluster("test2", "test2.educates.test", fakeCli(t)).resolve();
  assert.equal(c.ingressAddress, "10.10.10.1");
  assert.equal(c.domain, "test2.educates.test");
});

test("a local cluster running Educates 3.x is refused", async (t) => {
  const v3 = "customresourcedefinition.apiextensions.k8s.io/trainingportals.training.educates.dev\n";
  await assert.rejects(cluster("", "educates.test", fakeCli(t), v3).resolve(), /the default local cluster runs Educates 3\.x: select it with --context and --ingress-address/);
});

test("a local cluster does not resolve while the router does not run", async (t) => {
  const stopped = STATUS.replace(/^Router: .*$/m, "Router:           stopped (educates-router)");
  await assert.rejects(cluster("test2", "test2.educates.test", fakeCli(t, stopped)).resolve(), /router is stopped/);
});

test("a 3.x cluster selected by its context takes its ingress from the session manager's install configuration", async (t) => {
  const config = `clusterIngress:
  domain: v38.educates.test
  protocol: ""
  tlsCertificateRef:
    namespace: educates-secrets
    name: v38.educates.test-tls
websiteStyling:
  themeDataRefs:
  - name: session-acceptance-theme
    namespace: session-acceptance-theme
`;
  const objects = {
    "-n educates get deployment session-manager": {
      metadata: { name: "session-manager", namespace: "educates" },
      spec: {
        template: {
          spec: {
            containers: [{ name: "operator", volumeMounts: [{ name: "config", mountPath: "/opt/app-root/config/" }] }],
            volumes: [{ name: "config", secret: { secretName: "educates-config-ver-1" } }],
          },
        },
      },
    },
    "-n educates get secret educates-config-ver-1": { data: { "educates-operator-config.yaml": Buffer.from(config).toString("base64") } },
  };
  const c = new ContextCluster({ context: "kind-educates", ingressAddress: "127.0.0.1", cli: fakeCli(t) });
  c.kubectl = async () => ({ code: 0, stdout: "customresourcedefinition.apiextensions.k8s.io/trainingportals.training.educates.dev\n", stderr: "" });
  c.kubectlJson = async (args) => objects[args.join(" ")] ?? assert.fail(`unexpected kubectl ${args.join(" ")}`);
  await c.resolve();
  assert.equal(c.platform, VERSION_3);
  assert.equal(c.domain, "v38.educates.test");
  assert.equal(c.protocol, "https");
  assert.equal(
    c.install.ingressFrom,
    "the session manager's install configuration, Secret educates/educates-config-ver-1: the domain from clusterIngress.domain, " +
      "the protocol from clusterIngress.tlsCertificateRef, which names a TLS certificate",
  );
  assert.deepEqual(c.install.themeDataRefs, [{ name: "session-acceptance-theme", namespace: "session-acceptance-theme" }]);
  assert.equal(c.ingressAddress, "127.0.0.1");
  assert.equal(c.runTag, "v3-kind-educates");
  assert.equal(c.selectedWith, "--context and --ingress-address");
});

test("a cluster selected by its context whose CRDs can't be listed is refused, with kubectl's message", async () => {
  const c = new ContextCluster({ context: "kind-educates", ingressAddress: "127.0.0.1", cli: "/bin/echo" });
  const refused = 'error: context "kind-educates" does not exist';
  c.kubectl = async () => ({ code: 1, stdout: "", stderr: `${refused}\n` });
  c.kubectlJson = async (args) => assert.fail(`unexpected kubectl ${args.join(" ")}`);
  await assert.rejects(c.resolve(), { message: `listing the CRDs of the cluster of kube context kind-educates failed: ${refused}` });
});

test("a cluster selected by its context runs CLI commands with its kube context", async () => {
  const c = new ContextCluster({ context: "kind-educates", ingressAddress: "127.0.0.1", cli: "/bin/echo" });
  const { stdout } = await c.educates(["cluster", "portal", "delete", "--portal", "p"]);
  assert.equal(stdout.trim(), `cluster portal delete --portal p --kubeconfig ${path.join(os.homedir(), ".kube", "config")} --context kind-educates`);
});

test("a local cluster's run tag, which its fixture images are tagged with, is its name, or default", () => {
  assert.equal(new LocalCluster({ name: "", cli: "educates" }).runTag, "default");
  assert.equal(new LocalCluster({ name: "labs-dev", cli: "educates" }).runTag, "labs-dev");
  assert.equal(new LocalCluster({ name: "labs-dev", cli: "educates" }).selectedWith, "--local-cluster");
});

test("the run tag of a cluster selected by its context is the platform's major version and the context, as an image tag", () => {
  assert.equal(contextRunTag("3", "kind-educates"), "v3-kind-educates");
  assert.equal(
    contextRunTag("4", "arn:aws:eks:eu-west-1:123456789012:cluster/workshops"),
    "v4-arn-aws-eks-eu-west-1-123456789012-cluster-workshops",
  );
  const long = contextRunTag("4", `gke_${"x".repeat(200)}`);
  assert.equal(long.length, 128);
  assert.match(long, /^v4-gke_x+$/);
});

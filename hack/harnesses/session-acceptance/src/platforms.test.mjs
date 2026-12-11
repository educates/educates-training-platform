import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSION_3, VERSION_4, describeInstall, platformFromCrds } from "./platforms.mjs";

// crds lists CRD names as 'kubectl get crds -o name' prints them.
function crds(...names) {
  return names.map((n) => `customresourcedefinition.apiextensions.k8s.io/${n}\n`).join("");
}

test("a cluster with the EducatesClusterConfig CRD runs version 4", () => {
  assert.equal(
    platformFromCrds(crds("educatesclusterconfigs.config.educates.dev", "trainingportals.training.educates.dev", "workshops.training.educates.dev")),
    VERSION_4,
  );
});

test("a cluster with the training CRDs but no EducatesClusterConfig CRD runs 3.x", () => {
  assert.equal(platformFromCrds(crds("certificates.cert-manager.io", "trainingportals.training.educates.dev", "workshops.training.educates.dev")), VERSION_3);
});

test("a cluster with neither runs no Educates", () => {
  const message = /no Educates install: the cluster has neither the EducatesClusterConfig CRD nor the TrainingPortal CRD/;
  assert.throws(() => platformFromCrds(crds("certificates.cert-manager.io")), message);
  assert.throws(() => platformFromCrds(""), message);
});

test("a platform is recorded in a report by its major version", () => {
  assert.equal(JSON.stringify({ platform: VERSION_4 }), '{"platform":"4"}');
  assert.equal(JSON.stringify({ platform: VERSION_3 }), '{"platform":"3"}');
});

test("a version 4 install's version is the session-manager chart version its SessionManager records", () => {
  assert.deepEqual(VERSION_4.installVersion({ installedVersion: "4.0.0-alpha.1", cliVersion: "labs-dev" }), {
    version: "4.0.0-alpha.1",
    from: "the SessionManager's status.installedVersion",
  });
});

test("a version 4 install whose SessionManager records no version counts as 4.0", () => {
  for (const installedVersion of [undefined, "", "latest"]) {
    assert.deepEqual(VERSION_4.installVersion({ installedVersion, cliVersion: "labs-dev" }), {
      version: "4.0",
      from: "the platform, as the SessionManager's status.installedVersion holds no version",
    });
  }
});

test("a 3.x install's version is that of the 3.x CLI driving it", () => {
  assert.deepEqual(VERSION_3.installVersion({ cliVersion: "3.8.0" }), { version: "3.8.0", from: "the 3.x CLI's version, as a 3.x install records none" });
});

test("a 3.x install driven by another CLI than a 3.x one is refused", () => {
  for (const cliVersion of ["4.0.0-alpha.13", "labs-dev", ""]) {
    assert.throws(
      () => VERSION_3.installVersion({ cliVersion, cli: "/path/to/educates" }),
      /the cluster runs Educates 3\.x, which the 3\.x CLI of its release drives: pass it with --cli; \/path\/to\/educates reports /,
    );
  }
});

test("a 3.x install takes the run's website theme only when its configuration names the theme's Secret", () => {
  const named = { themeDataRefs: [{ name: "session-acceptance-theme", namespace: "session-acceptance-theme" }] };
  assert.doesNotThrow(() => VERSION_3.themeNaming.checkInstall(named, "session-acceptance-theme"));
  for (const themeDataRefs of [[], [{ name: "session-acceptance-theme", namespace: "default" }]]) {
    assert.throws(
      () => VERSION_3.themeNaming.checkInstall({ themeDataRefs }, "session-acceptance-theme"),
      /the 3\.x install configuration names no website theme session-acceptance-theme in websiteStyling\.themeDataRefs/,
    );
  }
});

test("a version 4 install takes the run's website theme without a check, since the run names it in the SessionManager", () => {
  assert.doesNotThrow(() => VERSION_4.themeNaming.checkInstall({ themeDataRefs: null }, "session-acceptance-theme"));
});

// What the CLIs print for their platform's cliVersionArgs, captured from the
// released 3.8.0 CLI's 'educates version' and the 4.0.0-alpha.15 CLI's
// 'educates version --full': both print their version on standard error.
const CLI_3_8_0 = { stdout: "", stderr: "3.8.0\n" };
const CLI_4_ALPHA_15 = { stdout: "", stderr: "4.0.0-alpha.15 [commit: 2a8c3f0 (2026-12-05)]\n" };

test("a 3.x install driven by its release's CLI takes that CLI's version, which the CLI prints on standard error", () => {
  assert.deepEqual(describeInstall(VERSION_3, { installedVersion: null, cli: "/bin/educates3", cliOutput: CLI_3_8_0, authenticatedMirror: false }), {
    cliVersion: "3.8.0",
    version: "3.8.0",
    versionFrom: "the 3.x CLI's version, as a 3.x install records none",
    description: "Educates 3.8.0, a 3.x install",
  });
});

test("a version 4 install takes the version its SessionManager records, and the CLI's full version is kept as the CLI's", () => {
  assert.deepEqual(describeInstall(VERSION_4, { installedVersion: "4.0.0-alpha.14", cli: "/bin/educates", cliOutput: CLI_4_ALPHA_15, authenticatedMirror: false }), {
    cliVersion: "4.0.0-alpha.15 [commit: 2a8c3f0 (2026-12-05)]",
    version: "4.0.0-alpha.14",
    versionFrom: "the SessionManager's status.installedVersion",
    description: "Educates 4.0.0-alpha.14, a version 4 install",
  });
});

test("a 3.x install driven by a CLI printing no 3.x version is refused, naming what the CLI printed", () => {
  for (const [cliOutput, printed] of [
    [{ stdout: "", stderr: "4.0.0-alpha.15\n" }, "4.0.0-alpha.15"],
    [{ stdout: "", stderr: "" }, "unknown"],
  ]) {
    assert.throws(
      () => describeInstall(VERSION_3, { installedVersion: null, cli: "/bin/educates", cliOutput, authenticatedMirror: false }),
      { message: `the cluster runs Educates 3.x, which the 3.x CLI of its release drives: pass it with --cli; /bin/educates reports "${printed}"` },
    );
  }
});

test("an authenticated mirror is refused on a 3.x install, and taken on a version 4 install", () => {
  assert.throws(() => describeInstall(VERSION_3, { installedVersion: null, cli: "/bin/educates3", cliOutput: CLI_3_8_0, authenticatedMirror: true }), {
    message: "--authenticated-mirror needs Educates version 4: a 3.x install takes its image pull secrets when it is deployed",
  });
  assert.doesNotThrow(() => describeInstall(VERSION_4, { installedVersion: "4.0.0-alpha.15", cli: "/bin/educates", cliOutput: CLI_4_ALPHA_15, authenticatedMirror: true }));
});

// fakeCluster returns a cluster holding objects, each under the kubectl
// arguments that get it, without '-o json'. kubectlJson returns the object
// and kubectl prints it as JSON; for an object it doesn't hold, kubectlJson
// throws and kubectl fails, as kubectl does for one the cluster lacks.
function fakeCluster(objects) {
  const notFound = (args) => `Error from server (NotFound): ${args.join(" ")} not found`;
  return {
    description: "the cluster of kube context kind-educates",
    async kubectlJson(args) {
      const key = args.join(" ");
      if (!(key in objects)) throw new Error(`kubectl ${key} -o json failed (exit 1): ${notFound(args)}`);
      return objects[key];
    },
    async kubectl(args) {
      const key = args.join(" ").replace(/ -o json$/, "");
      if (!(key in objects)) return { code: 1, stdout: "", stderr: notFound(args) };
      return { code: 0, stdout: JSON.stringify(objects[key]), stderr: "" };
    },
  };
}

const CLUSTER_CONFIG = "get educatesclusterconfigs.config.educates.dev cluster";
const SESSION_MANAGER = "get sessionmanagers.platform.educates.dev cluster";

// clusterConfig returns an EducatesClusterConfig publishing ingress in its
// status.
function clusterConfig(ingress) {
  return { apiVersion: "config.educates.dev/v1alpha1", kind: "EducatesClusterConfig", metadata: { name: "cluster" }, status: { phase: "Ready", ingress } };
}

const PUBLISHED_INGRESS = {
  domain: "labs-dev.educates.test",
  ingressClassName: "contour",
  protocol: "https",
  wildcardCertificateSecretRef: { name: "educates-wildcard-tls", namespace: "educates" },
  caCertificateSecretRef: { name: "educates-ingress-ca", namespace: "educates" },
};

test("a version 4 install is read from its EducatesClusterConfig's status.ingress and its SessionManager's status.installedVersion", async () => {
  const cluster = fakeCluster({
    [CLUSTER_CONFIG]: clusterConfig(PUBLISHED_INGRESS),
    [SESSION_MANAGER]: { kind: "SessionManager", metadata: { name: "cluster" }, status: { phase: "Ready", installedVersion: "4.0.0-alpha.15" } },
  });
  assert.deepEqual(await VERSION_4.readInstall(cluster), {
    domain: "labs-dev.educates.test",
    protocol: "https",
    ingressFrom: "the EducatesClusterConfig's status.ingress",
    installedVersion: "4.0.0-alpha.15",
    themeDataRefs: null,
  });
});

test("a version 4 install whose SessionManager can't be read, or records no version, is read without a version", async () => {
  for (const sessionManager of [{}, { [SESSION_MANAGER]: { kind: "SessionManager", metadata: { name: "cluster" }, status: { phase: "Pending" } } }]) {
    const install = await VERSION_4.readInstall(fakeCluster({ [CLUSTER_CONFIG]: clusterConfig(PUBLISHED_INGRESS), ...sessionManager }));
    assert.equal(install.domain, "labs-dev.educates.test");
    assert.equal(install.installedVersion, null);
  }
});

test("a version 4 install whose EducatesClusterConfig publishes no ingress yet is refused", async () => {
  for (const ingress of [undefined, { ...PUBLISHED_INGRESS, domain: "" }, { ...PUBLISHED_INGRESS, protocol: "" }]) {
    await assert.rejects(
      VERSION_4.readInstall(fakeCluster({ [CLUSTER_CONFIG]: clusterConfig(ingress) })),
      { message: "the EducatesClusterConfig of the cluster of kube context kind-educates publishes no ingress domain and protocol yet" },
    );
  }
});

const V3_SESSION_MANAGER = "-n educates get deployment session-manager";
const V3_INSTALL_CONFIG = "-n educates get secret educates-config-ver-2";

// v3SessionManager is the session-manager Deployment of a 3.8.0 install,
// whose config volume kapp points at the second version of the install
// configuration Secret.
const v3SessionManager = {
  apiVersion: "apps/v1",
  kind: "Deployment",
  metadata: { name: "session-manager", namespace: "educates" },
  spec: {
    template: {
      spec: {
        serviceAccountName: "session-manager",
        containers: [
          {
            name: "operator",
            image: "ghcr.io/educates/educates-session-manager:3.8.0",
            volumeMounts: [
              { name: "config", mountPath: "/opt/app-root/config/" },
              { name: "token", mountPath: "/var/run/secrets/kubernetes.io/serviceaccount", readOnly: true },
            ],
          },
        ],
        volumes: [
          { name: "config", secret: { secretName: "educates-config-ver-2" } },
          { name: "token", secret: { secretName: "session-manager-token" } },
        ],
      },
    },
  },
};

// v3InstallConfig returns the install configuration a 3.8.0 install renders
// from its data values for the domain v38.educates.test, with the given
// clusterIngress.tlsCertificateRef, and naming the run's website theme.
function v3InstallConfig({ tlsCertificateRef }) {
  return `version: 3.8.0
operator:
  namespace: educates
sessionManager:
  clusterAdmin: true
imageRegistry:
  host: ""
  namespace: ""
imageVersions: []
clusterRuntime:
  class: ""
clusterIngress:
  domain: v38.educates.test
  class: ""
  protocol: ""
  tlsCertificate:
    tls.crt: ""
    tls.key: ""
  tlsCertificateRef:
    namespace: ${JSON.stringify(tlsCertificateRef.namespace)}
    name: ${JSON.stringify(tlsCertificateRef.name)}
  caCertificate:
    ca.crt: ""
  caCertificateRef:
    namespace: ""
    name: ""
  caNodeInjector:
    enabled: false
sessionCookies:
  domain: ""
clusterSecurity:
  policyEngine: kyverno
workshopSecurity:
  rulesEngine: kyverno
websiteStyling:
  workshopDashboard:
    html: ""
    script: ""
    style: ""
  defaultTheme: ""
  themeDataRefs:
  - name: session-acceptance-theme
    namespace: session-acceptance-theme
`;
}

// v3InstallConfigSecret returns the install configuration Secret of a 3.x
// install holding data, each key's text base64-encoded.
function v3InstallConfigSecret(data) {
  return {
    apiVersion: "v1",
    kind: "Secret",
    metadata: { name: "educates-config-ver-2", namespace: "educates" },
    type: "Opaque",
    data: Object.fromEntries(Object.entries(data).map(([key, text]) => [key, Buffer.from(text).toString("base64")])),
  };
}

test("a 3.x install is read from the install configuration Secret its session-manager Deployment mounts", async () => {
  const config = v3InstallConfig({ tlsCertificateRef: { namespace: "educates-secrets", name: "v38.educates.test-tls" } });
  const cluster = fakeCluster({
    [V3_SESSION_MANAGER]: v3SessionManager,
    [V3_INSTALL_CONFIG]: v3InstallConfigSecret({ "educates-operator-config.yaml": config, "kyverno-policies.yaml": "[]\n" }),
  });
  assert.deepEqual(await VERSION_3.readInstall(cluster), {
    domain: "v38.educates.test",
    protocol: "https",
    ingressFrom:
      "the session manager's install configuration, Secret educates/educates-config-ver-2: the domain from clusterIngress.domain, " +
      "the protocol from clusterIngress.tlsCertificateRef, which names a TLS certificate",
    installedVersion: null,
    themeDataRefs: [{ name: "session-acceptance-theme", namespace: "session-acceptance-theme" }],
  });
});

test("a 3.x install whose configuration names no TLS certificate is read as served over HTTP", async () => {
  const config = v3InstallConfig({ tlsCertificateRef: { namespace: "", name: "" } });
  const cluster = fakeCluster({
    [V3_SESSION_MANAGER]: v3SessionManager,
    [V3_INSTALL_CONFIG]: v3InstallConfigSecret({ "educates-operator-config.yaml": config }),
  });
  const install = await VERSION_3.readInstall(cluster);
  assert.equal(install.protocol, "http");
  assert.equal(
    install.ingressFrom,
    "the session manager's install configuration, Secret educates/educates-config-ver-2: the domain from clusterIngress.domain, " +
      "the protocol from clusterIngress, which has no TLS certificate",
  );
});

test("a 3.x install whose configuration Secret holds no install configuration is refused", async () => {
  for (const data of [{ "kyverno-policies.yaml": "[]\n" }, { "educates-operator-config.yaml": "" }]) {
    const cluster = fakeCluster({ [V3_SESSION_MANAGER]: v3SessionManager, [V3_INSTALL_CONFIG]: v3InstallConfigSecret(data) });
    await assert.rejects(VERSION_3.readInstall(cluster), {
      message: "the session manager's install configuration, Secret educates/educates-config-ver-2, holds no educates-operator-config.yaml",
    });
  }
});

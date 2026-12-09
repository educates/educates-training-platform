import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ingressFromInstallConfig,
  installConfigSecretName,
  installVersionOf,
  platformFromCrds,
  themeDataRefsFromInstallConfig,
} from "./install.mjs";

// crds lists CRD names as 'kubectl get crds -o name' prints them.
function crds(...names) {
  return names.map((n) => `customresourcedefinition.apiextensions.k8s.io/${n}\n`).join("");
}

test("a cluster with the EducatesClusterConfig CRD runs version 4", () => {
  assert.equal(
    platformFromCrds(crds("educatesclusterconfigs.config.educates.dev", "trainingportals.training.educates.dev", "workshops.training.educates.dev")),
    "4",
  );
});

test("a cluster with the training CRDs but no EducatesClusterConfig CRD runs 3.x", () => {
  assert.equal(platformFromCrds(crds("certificates.cert-manager.io", "trainingportals.training.educates.dev", "workshops.training.educates.dev")), "3");
});

test("a cluster with neither runs no Educates", () => {
  const message = /no Educates install: the cluster has neither the EducatesClusterConfig CRD nor the TrainingPortal CRD/;
  assert.throws(() => platformFromCrds(crds("certificates.cert-manager.io")), message);
  assert.throws(() => platformFromCrds(""), message);
});

// installConfig returns a 3.x session manager's install configuration as its
// Secret holds it, with the schema's defaults for every clusterIngress key
// but those given.
function installConfig({ domain = "v38.educates.test", protocol = "", crt = "", key = "", refName = "" } = {}) {
  return `version: latest
operator:
  namespace: educates
clusterIngress:
  domain: ${domain}
  class: ""
  protocol: "${protocol}"
  tlsCertificate:
    tls.crt: ${JSON.stringify(crt)}
    tls.key: ${JSON.stringify(key)}
  tlsCertificateRef:
    namespace: ${refName ? "educates-secrets" : '""'}
    name: "${refName}"
  caCertificate:
    ca.crt: ""
websiteStyling:
  defaultTheme: ""
`;
}

test("a 3.x install with a TLS certificate Secret is served over HTTPS", () => {
  assert.deepEqual(ingressFromInstallConfig(installConfig({ refName: "v38.educates.test-tls" })), {
    domain: "v38.educates.test",
    protocol: "https",
    protocolFrom: "clusterIngress.tlsCertificateRef, which names a TLS certificate",
  });
});

test("a 3.x install with a TLS certificate inline is served over HTTPS", () => {
  const ingress = ingressFromInstallConfig(installConfig({ crt: "-----BEGIN CERTIFICATE-----\n", key: "-----BEGIN PRIVATE KEY-----\n" }));
  assert.equal(ingress.protocol, "https");
  assert.equal(ingress.protocolFrom, "clusterIngress.tlsCertificate, which holds a TLS certificate");
});

test("a 3.x install without a whole TLS certificate is served over HTTP", () => {
  for (const config of [installConfig(), installConfig({ crt: "-----BEGIN CERTIFICATE-----\n" })]) {
    const ingress = ingressFromInstallConfig(config);
    assert.equal(ingress.protocol, "http");
    assert.equal(ingress.protocolFrom, "clusterIngress, which has no TLS certificate");
  }
});

test("a 3.x install's own protocol wins over its TLS certificate", () => {
  const ingress = ingressFromInstallConfig(installConfig({ protocol: "http", refName: "v38.educates.test-tls" }));
  assert.equal(ingress.protocol, "http");
  assert.equal(ingress.protocolFrom, "clusterIngress.protocol");
});

// sessionManager returns a 3.x session-manager Deployment, whose config
// volume kapp points at the versioned name of the config Secret.
function sessionManager(volumes) {
  return {
    metadata: { name: "session-manager", namespace: "educates" },
    spec: {
      template: {
        spec: {
          containers: [
            {
              name: "operator",
              volumeMounts: [
                { name: "config", mountPath: "/opt/app-root/config/" },
                { name: "token", mountPath: "/var/run/secrets/kubernetes.io/serviceaccount", readOnly: true },
              ],
            },
          ],
          volumes,
        },
      },
    },
  };
}

test("a 3.x session manager's install configuration is the Secret its config directory mounts", () => {
  const deployment = sessionManager([
    { name: "config", secret: { secretName: "educates-config-ver-2" } },
    { name: "token", secret: { secretName: "session-manager-token" } },
  ]);
  assert.equal(installConfigSecretName(deployment), "educates-config-ver-2");
});

test("a session manager that mounts no Secret on its config directory is refused", () => {
  assert.throws(
    () => installConfigSecretName(sessionManager([{ name: "config", configMap: { name: "educates-config" } }])),
    /the session-manager Deployment educates\/session-manager mounts no Secret on \/opt\/app-root\/config/,
  );
});

test("the website themes a 3.x install copies are those websiteStyling.themeDataRefs names", () => {
  const config = `${installConfig()}  themeDataRefs:
  - name: session-acceptance-theme
    namespace: session-acceptance-theme
  - name: ""
    namespace: ""
`;
  assert.deepEqual(themeDataRefsFromInstallConfig(config), [{ name: "session-acceptance-theme", namespace: "session-acceptance-theme" }]);
  assert.deepEqual(themeDataRefsFromInstallConfig(installConfig()), []);
});

test("a 3.x install configuration without an ingress domain is refused", () => {
  assert.throws(() => ingressFromInstallConfig("clusterIngress:\n  protocol: https\n"), /names no clusterIngress\.domain/);
  assert.throws(() => ingressFromInstallConfig("- a list\n"), /is not a YAML mapping/);
  assert.throws(() => ingressFromInstallConfig("clusterIngress: [\n"), /is not YAML/);
});

test("a version 4 install's version is the session-manager chart version its SessionManager records", () => {
  assert.deepEqual(installVersionOf("4", { installedVersion: "4.0.0-alpha.1", cliVersion: "labs-dev" }), {
    version: "4.0.0-alpha.1",
    from: "the SessionManager's status.installedVersion",
  });
});

test("a version 4 install whose SessionManager records no version counts as 4.0", () => {
  for (const installedVersion of [undefined, "", "latest"]) {
    assert.deepEqual(installVersionOf("4", { installedVersion, cliVersion: "labs-dev" }), {
      version: "4.0",
      from: "the platform, as the SessionManager's status.installedVersion holds no version",
    });
  }
});

test("a 3.x install's version is that of the 3.x CLI driving it", () => {
  assert.deepEqual(installVersionOf("3", { cliVersion: "3.8.0" }), { version: "3.8.0", from: "the 3.x CLI's version, as a 3.x install records none" });
});

test("a 3.x install driven by another CLI than a 3.x one is refused", () => {
  for (const cliVersion of ["4.0.0-alpha.13", "labs-dev", ""]) {
    assert.throws(
      () => installVersionOf("3", { cliVersion, cli: "/path/to/educates" }),
      /the cluster runs Educates 3\.x, which the 3\.x CLI of its release drives: pass it with --cli; \/path\/to\/educates reports /,
    );
  }
});

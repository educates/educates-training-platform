import assert from "node:assert/strict";
import { test } from "node:test";
import { ingressFromInstallConfig, installConfigSecretName, themeDataRefsFromInstallConfig } from "./install.mjs";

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

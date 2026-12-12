// What a run reads of the Educates install it drives and of the fixtures it
// runs: the versions they name, and a 3.x install's configuration.

import { parse as parseYaml } from "yaml";
import { isPlainObject } from "./validation.mjs";

// parseVersion returns the major, minor and patch numbers of a version such
// as "4.0", "3.8.0" or "v4.0.0-alpha.1", or null when the text is not one.
// A pre-release counts as the version it leads to, since a development
// build of a release has its features.
export function parseVersion(text) {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:[-+].*)?$/.exec(String(text ?? "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : null;
}

// versionAtLeast reports whether the version is since or later.
export function versionAtLeast(version, since) {
  const [a, b] = [parseVersion(version), parseVersion(since)];
  if (!a || !b) throw new Error(`can't compare versions ${JSON.stringify(version)} and ${JSON.stringify(since)}`);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

// Where a 3.x install keeps its session manager's install configuration:
// the Secret the session-manager Deployment mounts on its config directory,
// whose name kapp versions, as educates-config-ver-2, under this key.
export const V3_NAMESPACE = "educates";
export const V3_SESSION_MANAGER = "session-manager";
export const V3_CONFIG_KEY = "educates-operator-config.yaml";
const V3_CONFIG_DIR = "/opt/app-root/config";

// installConfigSecretName returns the name of the Secret a 3.x
// session-manager Deployment mounts on its config directory.
export function installConfigSecretName(deployment) {
  const pod = deployment.spec?.template?.spec ?? {};
  const mount = (pod.containers ?? [])
    .flatMap((c) => c.volumeMounts ?? [])
    .find((m) => m.mountPath.replace(/\/$/, "") === V3_CONFIG_DIR);
  const secret = (pod.volumes ?? []).find((v) => v.name === mount?.name)?.secret?.secretName;
  if (!secret) {
    const { namespace, name } = deployment.metadata;
    throw new Error(`the session-manager Deployment ${namespace}/${name} mounts no Secret on ${V3_CONFIG_DIR}`);
  }
  return secret;
}

// parseInstallConfig parses the text of a 3.x session manager's install
// configuration, the YAML its config Secret holds.
function parseInstallConfig(text) {
  let config;
  try {
    config = parseYaml(text);
  } catch (e) {
    throw new Error(`the session manager's install configuration is not YAML: ${e.message.split("\n")[0]}`);
  }
  if (!isPlainObject(config)) {
    throw new Error("the session manager's install configuration is not a YAML mapping");
  }
  return config;
}

// ingressFromInstallConfig returns the ingress domain and protocol of a 3.x
// install, from the text of its session manager's install configuration,
// as the 3.x session manager takes them: the protocol clusterIngress.protocol
// names, else https when clusterIngress names a TLS certificate Secret or
// holds a certificate and its key, else http. protocolFrom says which.
export function ingressFromInstallConfig(text) {
  const ingress = parseInstallConfig(text).clusterIngress ?? {};
  if (!ingress.domain) throw new Error("the session manager's install configuration names no clusterIngress.domain");
  let protocol = "http";
  let protocolFrom = "clusterIngress, which has no TLS certificate";
  if (ingress.protocol) {
    protocol = ingress.protocol;
    protocolFrom = "clusterIngress.protocol";
  } else if (ingress.tlsCertificateRef?.name) {
    protocol = "https";
    protocolFrom = "clusterIngress.tlsCertificateRef, which names a TLS certificate";
  } else if (ingress.tlsCertificate?.["tls.crt"] && ingress.tlsCertificate?.["tls.key"]) {
    protocol = "https";
    protocolFrom = "clusterIngress.tlsCertificate, which holds a TLS certificate";
  }
  return { domain: ingress.domain, protocol, protocolFrom };
}

// themeDataRefsFromInstallConfig returns the website theme Secrets a 3.x
// install copies into the session manager's namespace, each a name and a
// namespace its websiteStyling.themeDataRefs names, leaving out the
// schema's empty entry.
export function themeDataRefsFromInstallConfig(text) {
  const refs = parseInstallConfig(text).websiteStyling?.themeDataRefs ?? [];
  return refs.filter((r) => r?.name && r?.namespace).map((r) => ({ name: r.name, namespace: r.namespace }));
}

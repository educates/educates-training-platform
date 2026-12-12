import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSION_3, VERSION_4 } from "./platforms.mjs";
import { WebsiteTheme } from "./theme.mjs";

const THEME = "session-acceptance-theme";

// v3Cluster returns a cluster running Educates 3.x, whose install
// configuration names the run's website theme in themeDataRefs. Its kubectl
// keeps the namespaces and Secrets applied to it, and its install's
// SecretCopier copies a theme Secret the configuration names into the
// session manager's namespace, educates. It has no SessionManager, as a 3.x
// install has none, so reading or patching one fails as kubectl does.
function v3Cluster() {
  const themeDataRefs = [{ name: THEME, namespace: THEME }];
  const namespaces = new Set(["default", "educates"]);
  const secrets = new Map();
  const noSessionManager = (args) => `error: the server doesn't have a resource type "${args.find((a) => a.startsWith("sessionmanagers")) ?? ""}"`;
  return {
    platform: VERSION_3,
    install: { themeDataRefs },
    namespaces,
    async kubectl(args, options) {
      const command = args.join(" ");
      if (command.includes("sessionmanagers")) return { code: 1, stdout: "", stderr: noSessionManager(args) };
      if (command === "apply -f -") {
        for (const item of JSON.parse(options.input).items) {
          if (item.kind === "Namespace") namespaces.add(item.metadata.name);
          if (item.kind !== "Secret") continue;
          const data = Object.fromEntries(Object.entries(item.stringData).map(([k, v]) => [k, Buffer.from(v).toString("base64")]));
          secrets.set(`${item.metadata.namespace}/${item.metadata.name}`, data);
          if (themeDataRefs.some((r) => r.name === item.metadata.name && r.namespace === item.metadata.namespace)) secrets.set(`educates/${item.metadata.name}`, data);
        }
        return { code: 0, stdout: "", stderr: "" };
      }
      let m = /^-n (\S+) get secret (\S+) -o json$/.exec(command);
      if (m) {
        const data = secrets.get(`${m[1]}/${m[2]}`);
        return data ? { code: 0, stdout: JSON.stringify({ data }), stderr: "" } : { code: 1, stdout: "", stderr: `Error from server (NotFound): secrets "${m[2]}" not found` };
      }
      m = /^get namespace (\S+) --ignore-not-found -o name$/.exec(command);
      if (m) return { code: 0, stdout: namespaces.has(m[1]) ? `namespace/${m[1]}\n` : "", stderr: "" };
      m = /^delete namespace (\S+) /.exec(command);
      if (m) {
        namespaces.delete(m[1]);
        for (const key of [...secrets.keys()]) if (key.startsWith(`${m[1]}/`)) secrets.delete(key);
        return { code: 0, stdout: `namespace "${m[1]}" deleted\n`, stderr: "" };
      }
      assert.fail(`unexpected kubectl ${command}`);
    },
    async kubectlJson(args) {
      if (args.some((a) => a.startsWith("sessionmanagers"))) throw new Error(`kubectl ${args.join(" ")} -o json failed (exit 1): ${noSessionManager(args)}`);
      assert.fail(`unexpected kubectl ${args.join(" ")} -o json`);
    },
  };
}

test("a version 4 install takes the run's website theme without a check, since the run names it in the SessionManager", () => {
  const cluster = { platform: VERSION_4, install: { themeDataRefs: null } };
  assert.doesNotThrow(() => new WebsiteTheme({ cluster, portal: "session-acceptance", log: () => {} }).checkInstall());
});

test("a 3.x install takes the run's website theme from its own namespace into educates, and the run names it to no SessionManager", async () => {
  const cluster = v3Cluster();
  const theme = new WebsiteTheme({ cluster, portal: "session-acceptance", log: () => {} });
  theme.checkInstall();
  await theme.install();
  assert.ok((await theme.copiedCss()).includes(theme.marker));
  assert.equal(
    theme.describe(),
    `Secret ${THEME}/${THEME}, named in the install configuration's websiteStyling.themeDataRefs and copied into educates`,
  );
});

test("removing the run's website theme from a 3.x install deletes its namespace and changes no SessionManager, and a second removal finds nothing to remove", async () => {
  const cluster = v3Cluster();
  const theme = new WebsiteTheme({ cluster, portal: "session-acceptance", log: () => {} });
  await theme.install();
  await theme.remove();
  assert.equal(cluster.namespaces.has(THEME), false);
  await theme.remove();
});

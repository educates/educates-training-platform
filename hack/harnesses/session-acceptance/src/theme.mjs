// The run's custom website theme. Its files are a Secret in a namespace of
// its own, which the SessionManager names in spec.themes on version 4, and
// the install configuration in websiteStyling.themeDataRefs on 3.x, so that
// a SecretCopier of the install copies it into the session-manager's
// namespace. The test portal selects it, so that session-manager's
// SecretCopiers for the portal and for each workshop environment copy it on
// into the portal's namespace and into each environment's namespace, where
// the portal and the workshop dashboards serve it. The cluster's platform
// says which of the two ways below names the theme to its install. Each
// holds where the theme is named, as namedIn, the namespace the install
// copies it into, from copyNamespace, and the steps its way has: checkInstall
// to refuse an install the theme can't be named to, and name and unname for
// a run that names the theme itself.

import { randomUUID } from "node:crypto";
import { V3_NAMESPACE } from "./install.mjs";
import { patchResource, sessionManagerDeployment } from "./custom-resources.mjs";
import { removeNamedEntry, setNamedEntry } from "./patches.mjs";
import { colorModeStyles } from "./color-modes.mjs";
import { terminalTokensCss } from "./terminal-theme.mjs";
import { THEME_TOKEN_STYLES } from "./theme-tokens.mjs";
import { sleep } from "./timing.mjs";

// The CSS custom property the theme's style sheets set to the run's marker,
// which a page shows it applied the theme by.
export const THEME_PROPERTY = "--session-acceptance-theme";

// The theme's files, as the session-manager's default theme names them. The
// portal's and the dashboard's style sheets set THEME_PROPERTY to marker, the
// dashboard's also sets the terminal tokens of terminal-theme.mjs, all three
// style sheets set the theme tokens of theme-tokens.mjs and declare the light
// and dark modes of color-modes.mjs, the dashboard's and the instructions'
// with their dark values; the other files are empty.
export function themeFiles(marker) {
  const css = `/* session-acceptance website theme, run ${marker} */\n:root { ${THEME_PROPERTY}: "${marker}"; }\n`;
  const files = {};
  for (const page of ["training-portal", "workshop-dashboard", "workshop-instructions"]) {
    for (const ext of ["html", "js", "css"]) files[`${page}.${ext}`] = "";
  }
  files["workshop-started.html"] = "";
  files["workshop-finished.html"] = "";
  files["training-portal.css"] = css;
  files["workshop-dashboard.css"] = css;
  files["workshop-dashboard.css"] += terminalTokensCss();

  files["workshop-dashboard.css"] += THEME_TOKEN_STYLES.dashboard;
  files["workshop-instructions.css"] += THEME_TOKEN_STYLES.instructions;
  files["training-portal.css"] += THEME_TOKEN_STYLES.portal;

  const colorModes = colorModeStyles();
  files["workshop-dashboard.css"] += colorModes.dashboard;
  files["workshop-instructions.css"] += colorModes.instructions;
  files["training-portal.css"] += colorModes.portal;
  return files;
}

// The paths, on the portal's host and on a session's host, of the style
// sheets the theme sets.
export const PORTAL_STYLESHEET = "/static/workshops/theme/training-portal.css";
export const DASHBOARD_STYLESHEET = "/static/theme/workshop-dashboard.css";

const SESSION_MANAGER = ["sessionmanagers.platform.educates.dev", "cluster"];

// THEMES_IN_SESSION_MANAGER names the theme to a version 4 install: the run
// names its Secret in the SessionManager's spec.themes, which the
// session-manager chart's SecretCopier copies from, and takes it out again.
export const THEMES_IN_SESSION_MANAGER = {
  namedIn: "the SessionManager's spec.themes",
  copyNamespace: async (cluster) => (await sessionManagerDeployment(cluster)).namespace,
  async name(cluster, name, log) {
    log(`Naming the website theme ${name} in the SessionManager's spec.themes`);
    const entry = { name, source: { type: "Secret", secretRef: { name, namespace: name } } };
    await patchResource(cluster, SESSION_MANAGER, (sm) => setNamedEntry(sm, "/spec/themes", entry));
  },
  async unname(cluster, name, log) {
    const sm = await cluster.kubectlJson(["get", ...SESSION_MANAGER]);
    if (!removeNamedEntry(sm, "/spec/themes", name).length) return;
    log(`Removing the website theme ${name} from the SessionManager's spec.themes`);
    await patchResource(cluster, SESSION_MANAGER, (now) => removeNamedEntry(now, "/spec/themes", name));
  },
};

// THEMES_IN_INSTALL_CONFIG names the theme to a 3.x install, whose
// configuration names its Secret in websiteStyling.themeDataRefs for the
// install's SecretCopier. Only a new deploy of the install changes that, so
// the run refuses an install that doesn't name the theme, names nothing
// itself, and leaves the install naming the theme for the next run.
export const THEMES_IN_INSTALL_CONFIG = {
  namedIn: "the install configuration's websiteStyling.themeDataRefs",
  checkInstall(cluster, name) {
    if (cluster.install.themeDataRefs.some((r) => r.name === name && r.namespace === name)) return;
    throw new Error(
      `the 3.x install configuration names no website theme ${name} in websiteStyling.themeDataRefs: ` +
        `deploy the install with 'themeDataRefs: [{name: ${name}, namespace: ${name}}]' under websiteStyling, as the harness README describes`,
    );
  },
  copyNamespace: async () => V3_NAMESPACE,
};

export class WebsiteTheme {
  constructor({ cluster, portal, log }) {
    this.cluster = cluster;
    this.log = log;
    // The namespace, the Secret, and the SessionManager's theme entry all
    // take this name; the copies keep it in the session-manager's namespace
    // and the portal's, and are named workshop-theme in an environment's.
    this.name = `${portal}-theme`;
    // Unique to the run, so that a copy an earlier run left can't pass.
    this.marker = `${portal}-${randomUUID()}`;
    this.copyNamespace = null;
  }

  // naming is how the cluster's platform names the theme to its install.
  get naming() {
    return this.cluster.platform.themeNaming;
  }

  describe() {
    return `Secret ${this.name}/${this.name}, named in ${this.naming.namedIn} and copied into ${this.copyNamespace ?? "the session-manager's namespace"}`;
  }

  // checkInstall refuses an install the theme can't be named to.
  checkInstall() {
    this.naming.checkInstall?.(this.cluster, this.name);
  }

  // install creates the theme's Secret, names it to the install, and waits
  // for the SecretCopier of the session-manager chart, or of the 3.x
  // install, to copy it, with this run's marker, into the session-manager's
  // namespace.
  async install() {
    this.copyNamespace = await this.naming.copyNamespace(this.cluster);
    this.log(`Creating the website theme ${this.name} in namespace ${this.name}`);
    const manifest = {
      apiVersion: "v1",
      kind: "List",
      items: [
        {
          apiVersion: "v1",
          kind: "Namespace",
          metadata: { name: this.name, labels: { "training.educates.dev/harness": "session-acceptance" } },
        },
        {
          apiVersion: "v1",
          kind: "Secret",
          metadata: { name: this.name, namespace: this.name },
          stringData: themeFiles(this.marker),
        },
      ],
    };
    const apply = await this.cluster.kubectl(["apply", "-f", "-"], { input: JSON.stringify(manifest) });
    if (apply.code !== 0) throw new Error(`creating the website theme ${this.name} failed: ${apply.stderr.trim()}`);

    await this.naming.name?.(this.cluster, this.name, this.log);

    this.log(`Waiting for the website theme to be copied into ${this.copyNamespace}`);
    const deadline = Date.now() + 5 * 60_000;
    while (Date.now() < deadline) {
      if ((await this.copiedCss()).includes(this.marker)) return;
      await sleep(5000);
    }
    throw new Error(`the website theme ${this.name} was not copied into ${this.copyNamespace} with this run's marker within 5 minutes`);
  }

  async copiedCss() {
    const r = await this.cluster.kubectl(["-n", this.copyNamespace, "get", "secret", this.name, "-o", "json"]);
    if (r.code !== 0) return "";
    const data = JSON.parse(r.stdout).data ?? {};
    return Buffer.from(data["training-portal.css"] ?? "", "base64").toString("utf8");
  }

  // remove takes the theme out of the install where the run named it, which
  // on version 4 removes the chart's SecretCopier and so its copy, and
  // deletes the theme's namespace.
  async remove() {
    await this.naming.unname?.(this.cluster, this.name, this.log);
    const ns = await this.cluster.kubectl(["get", "namespace", this.name, "--ignore-not-found", "-o", "name"]);
    if (ns.stdout.trim()) {
      this.log(`Deleting the website theme's namespace ${this.name}`);
      const r = await this.cluster.kubectl(["delete", "namespace", this.name, "--wait=true", "--timeout=300s"], { timeout: 310_000 });
      if (r.code !== 0) throw new Error(`deleting namespace ${this.name} failed: ${r.stderr.trim()}`);
    }
  }
}

// themeOutcome describes a checkTheme result in a phrase.
export function themeOutcome(t) {
  if (!t) return "not checked";
  if (t.error) return `could not be checked: ${t.error}`;
  if (!t.served) return `did not serve the theme's ${t.url} (HTTP ${t.status}${t.status === 200 ? ", without this run's marker" : ""})`;
  if (!t.applied) return "served the theme but its page did not apply it";
  return "served and applied the theme";
}

// checkTheme reports whether the page's origin serves the style sheet at
// path with the run's marker, and whether the page shows it applied, by
// THEME_PROPERTY on its root element.
export async function checkTheme(page, path, marker) {
  return page
    .evaluate(
      async ({ path, marker, property }) => {
        const r = await fetch(path, { cache: "no-store" });
        const text = await r.text();
        const applied = getComputedStyle(document.documentElement).getPropertyValue(property);
        return { url: path, status: r.status, served: r.ok && text.includes(marker), applied: applied.includes(marker) };
      },
      { path, marker, property: THEME_PROPERTY },
    )
    .catch((e) => ({ url: path, error: String(e).slice(0, 200), served: false, applied: false }));
}

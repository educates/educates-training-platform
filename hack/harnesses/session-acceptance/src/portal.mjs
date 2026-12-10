// The run's own test training portal: its fixture workshops, the robot
// credentials sessions are requested with, and its removal.

import fs from "node:fs";
import path from "node:path";
import { readExpectedActionResults } from "./actions.mjs";
import { versionAtLeast } from "./install.mjs";
import { readProbeDefinitions } from "./probes.mjs";
import { readExpectedLines } from "./terminal.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sessions stay alive this long without the portal's page open, since the
// harness holds sessions outside it, and the portal reports activity only
// from its own page.
const SESSION_LIFETIME = "120m";

// loadFixtures reads every fixture under fixturesDir, refusing, with an
// error naming the fixture, a fixture.json it can't read or whose keys are
// malformed.
export function loadFixtures(fixturesDir) {
  return fs
    .readdirSync(fixturesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      try {
        return readFixture(e.name, path.join(fixturesDir, e.name));
      } catch (error) {
        throw new Error(`fixture ${e.name}: ${error.message}`);
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function readFixture(name, dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, "fixture.json"), "utf8");
  } catch (e) {
    throw new Error(`can't read fixture.json: ${e.message}`);
  }
  let meta;
  try {
    meta = JSON.parse(text);
  } catch (e) {
    throw new Error(`fixture.json is not valid JSON: ${e.message}`);
  }
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw new Error("fixture.json must hold an object");
  return {
    name,
    dir,
    sample: meta.sample ?? null,
    summary: meta.summary ?? "",
    // Terminal lines the workshop prints as expected output, which the
    // walk would otherwise report as errors.
    ignoreTerminalLines: regularExpressions(meta.ignoreTerminalLines, "ignoreTerminalLines"),
    // Terminal lines the walk has to show, each matching at least one, or
    // one shown after a named page, which the walk waits for.
    expectTerminalLines: readExpectedLines(meta.expectTerminalLines),
    // HTTP probes sent after a named instruction page or the walk.
    probes: readProbeDefinitions(meta.probes),
    // The result each named action has to show when the walk leaves its
    // page.
    expectActionResults: readExpectedActionResults(meta.expectActionResults),
    // The platform version the fixture needs, such as "4.0".
    since: platformVersion(meta.since),
    // Directories of the fixture's workshop files holding the source of an
    // extension package, each published before the fixture is deployed.
    packages: packageDirectories(meta.packages),
    // Whether the session's terminal copy and paste shortcuts are
    // pressed under each platform.
    terminalCopyPaste: meta.terminalCopyPaste === true,
    // Whether websockets are checked through the session's ingresses,
    // with and without the session's login.
    websockets: meta.websockets === true,
    // The fixture's own workshop files, copied over the sample's.
    files: fs.existsSync(path.join(dir, "files")) ? path.join(dir, "files") : null,
    // Workshop definitions naming further images of the fixture's workshop
    // files, published after its own image.
    publish: furtherDefinitions(path.join(dir, "publish")),
  };
}

function furtherDefinitions(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => path.join(dir, f));
}

function regularExpressions(value, key) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${key} must be a list of regular expressions`);
  return value.map((r, i) => {
    if (typeof r !== "string") throw new Error(`${key}[${i}] is not a regular expression: ${JSON.stringify(r)}`);
    try {
      return new RegExp(r);
    } catch (e) {
      throw new Error(`${key}[${i}] is not a regular expression: ${e.message}`);
    }
  });
}

function platformVersion(value) {
  if (value === undefined) return null;
  if (typeof value !== "string" || !/^\d+\.\d+(\.\d+)?$/.test(value)) {
    throw new Error(`since must be a platform version such as "4.0", not ${JSON.stringify(value)}`);
  }
  return value;
}

function packageDirectories(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("packages must be a list of directories of the workshop files");
  return value.map((p, i) => {
    const inside = typeof p === "string" && p !== "" && !path.isAbsolute(p) && !path.normalize(p).startsWith("..");
    if (!inside) throw new Error(`packages[${i}] must be a directory of the workshop files, not ${JSON.stringify(p)}`);
    return p;
  });
}

// applicableFixtures splits fixtures into those the install of version
// installVersion can run and those it can't, as a fixture whose since names
// a later version, each with the reason it is not applicable.
export function applicableFixtures(fixtures, installVersion) {
  const applicable = [];
  const notApplicable = [];
  for (const f of fixtures) {
    if (!f.since || versionAtLeast(installVersion, f.since)) {
      applicable.push(f);
    } else {
      notApplicable.push({ fixture: f.name, summary: f.summary, since: f.since, reason: `needs ${f.since}, and the install runs ${installVersion}` });
    }
  }
  return { applicable, notApplicable };
}

// portalManifest returns the test portal, with the website theme whose
// Secret is named theme.
export function portalManifest(name, theme) {
  return {
    apiVersion: "training.educates.dev/v1beta1",
    kind: "TrainingPortal",
    metadata: { name, labels: { "training.educates.dev/harness": "session-acceptance" } },
    spec: {
      portal: {
        theme: { name: theme },
        registration: { type: "anonymous" },
        updates: { workshop: true },
        sessions: { maximum: 20 },
        workshop: { defaults: { reserved: 0, initial: 0 } },
      },
      workshops: [],
    },
  };
}

async function portalExists(cluster, name) {
  const result = await cluster.kubectl(["get", "trainingportals.training.educates.dev", name, "--ignore-not-found", "-o", "name"]);
  return result.code === 0 && result.stdout.trim() !== "";
}

export function workshopName(portal, fixture) {
  return `${portal}-${fixture.name}`;
}

// deployPortal creates the test portal with the website theme whose Secret
// is named theme, and deploys each fixture to it with the CLI, publishing
// first what publishFixture publishes for it. It returns the portal and, for
// each fixture left undeployed because something failed to publish, the
// problem that fails the fixture. A portal an earlier run left must be
// removed first, with removePortal.
export async function deployPortal({ cluster, portal, theme, fixtures, samplesDir, buildDir, workshopVersion, log }) {
  log(`Creating the test portal ${portal}`);
  const apply = await cluster.kubectl(["apply", "-f", "-"], { input: JSON.stringify(portalManifest(portal, theme)) });
  if (apply.code !== 0) throw new Error(`creating the test portal ${portal} failed: ${apply.stderr.trim()}`);

  const undeployed = new Map();
  for (const fixture of fixtures) {
    const dir = path.join(buildDir, fixture.name);
    fs.rmSync(dir, { recursive: true, force: true });
    if (fixture.sample) {
      fs.cpSync(path.join(samplesDir, fixture.sample), dir, {
        recursive: true,
        // Leave out what rendering the sample locally leaves behind.
        filter: (src) => !/[\\/]workshop[\\/](public|\.hugo_build\.lock)$/.test(src),
      });
    }
    if (fixture.files) fs.cpSync(fixture.files, dir, { recursive: true });
    fs.mkdirSync(path.join(dir, "resources"), { recursive: true });
    fs.copyFileSync(path.join(fixture.dir, "workshop.yaml"), path.join(dir, "resources", "workshop.yaml"));

    const problem = await publishFixture({ cluster, fixture, dir, workshopVersion, log });
    if (problem) {
      undeployed.set(fixture.name, problem);
      log(`Not deploying ${fixture.name}: ${problem}`);
      continue;
    }

    log(`Deploying ${fixture.name} to ${portal}`);
    await cluster.educates([
      "cluster", "workshop", "deploy",
      "--file", dir,
      "--portal", portal,
      "--name", workshopName(portal, fixture),
      "--workshop-version", workshopVersion,
      "--reserved", "0",
      "--initial", "0",
      "--orphaned", SESSION_LIFETIME,
      "--expires", SESSION_LIFETIME,
    ]);
  }

  return { trainingPortal: await waitForPortal({ cluster, portal, log }), undeployed };
}

// publishFixture publishes, from the fixture's workshop files assembled in
// dir, first the extension packages the fixture lists, then the files of a
// fixture built from a workshop sample, with the fixture's own files over the
// sample's, or from its own files alone, and then each further image the
// definitions in the fixture's publish directory name. It stops at the first
// publish that fails, and returns the problem that fails the fixture, with
// the CLI's message, or null when everything published.
async function publishFixture({ cluster, fixture, dir, workshopVersion, log }) {
  const publishes = [];
  // A package is published under the package's own name, tagged like the
  // workshop files, where the fixture's definition names it.
  for (const p of fixture.packages) {
    publishes.push({
      what: "package",
      message: `Publishing the extension package ${p} of ${fixture.name}`,
      args: ["package", "publish", path.join(dir, p), "--image-tag", workshopVersion],
    });
  }
  if (fixture.sample || fixture.files) {
    publishes.push({
      what: "files",
      message: `Publishing the files of ${fixture.name}${fixture.sample ? ` (from workshop-samples/${fixture.sample})` : ""}`,
      args: ["workshop", "publish", dir, "--workshop-version", workshopVersion],
    });
  }
  for (const definition of fixture.publish) {
    publishes.push({
      what: "files",
      message: `Publishing the files image of ${fixture.name} that publish/${path.basename(definition)} names`,
      args: ["workshop", "publish", dir, "--workshop-file", definition, "--workshop-version", workshopVersion],
    });
  }
  for (const { what, message, args } of publishes) {
    log(message);
    try {
      await cluster.runCli(args);
    } catch (e) {
      return `${what}: ${e.message}`;
    }
  }
  return null;
}

async function waitForPortal({ cluster, portal, log }) {
  log(`Waiting for the test portal ${portal} to run`);
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    const tp = await cluster.kubectlJson(["get", "trainingportals.training.educates.dev", portal]);
    const status = tp.status?.educates;
    // The phase turns Running before the portal's own Deployment is up.
    if (status?.phase === "Running" && status.url && status.namespace) {
      const rollout = await cluster.kubectl(
        ["-n", status.namespace, "rollout", "status", "deployment/training-portal", `--timeout=${Math.max(1, Math.round((deadline - Date.now()) / 1000))}s`],
        { timeout: 11 * 60_000 },
      );
      if (rollout.code === 0) return cluster.kubectlJson(["get", "trainingportals.training.educates.dev", portal]);
    }
    await sleep(5000);
  }
  throw new Error(`the test portal ${portal} was not running and available within 10 minutes`);
}

// robotCredentials reads the portal's robot credentials from the Secret its
// status names under status.educates.credentialSecrets.robot, as version 4
// publishes them, or, when it names none, from its status itself, under
// status.educates.credentials.robot and status.educates.clients.robot, as
// 3.x publishes them.
export async function robotCredentials(cluster, trainingPortal) {
  const status = trainingPortal.status?.educates ?? {};
  const ref = status.credentialSecrets?.robot;
  let creds;
  if (ref) {
    const name = typeof ref === "string" ? ref : ref.name;
    const namespace = (typeof ref === "object" && ref.namespace) || status.namespace;
    const secret = await cluster.kubectlJson(["-n", namespace, "get", "secret", name]);
    const value = (key) => Buffer.from(secret.data?.[key] ?? "", "base64").toString("utf8");
    creds = {
      source: `Secret ${namespace}/${name}, named by status.educates.credentialSecrets.robot`,
      username: value("username"),
      password: value("password"),
      clientId: value("client-id"),
      clientSecret: value("client-secret"),
    };
  } else if (status.credentials?.robot) {
    creds = {
      source: "the TrainingPortal's status, under status.educates.credentials.robot and status.educates.clients.robot",
      username: status.credentials.robot.username,
      password: status.credentials.robot.password,
      clientId: status.clients?.robot?.id,
      clientSecret: status.clients?.robot?.secret,
    };
  } else {
    throw new Error(
      `the TrainingPortal ${trainingPortal.metadata?.name} names no robot credentials Secret under status.educates.credentialSecrets.robot, ` +
        "nor holds them under status.educates.credentials.robot",
    );
  }
  const missing = ["username", "password", "clientId", "clientSecret"].filter((k) => !creds[k]);
  if (missing.length) throw new Error(`robot credentials from ${creds.source} lack ${missing.join(", ")}`);
  return creds;
}

// removePortal deletes the test portal, which deletes its environments and
// sessions, deletes the fixture workshops, and waits for the namespaces of
// the portal, its environments and its sessions to go, so that the next
// run can create the portal again.
export async function removePortal({ cluster, portal, fixtures, log }) {
  if (await portalExists(cluster, portal)) {
    log(`Deleting the test portal ${portal}`);
    await cluster.educates(["cluster", "portal", "delete", "--portal", portal]);
  }
  const names = fixtures.map((f) => workshopName(portal, f));
  if (names.length) {
    await cluster.kubectl(["delete", "workshops.training.educates.dev", ...names, "--ignore-not-found"]);
  }
  const owned = new RegExp(`^namespace/${portal}-(ui|w\\d+)(-|$)`);
  const deadline = Date.now() + 15 * 60_000;
  for (let first = true; ; first = false) {
    const list = await cluster.kubectl(["get", "namespaces", "-o", "name"]);
    const left = list.stdout.split("\n").filter((n) => owned.test(n));
    if (list.code === 0 && left.length === 0 && !(await portalExists(cluster, portal))) return;
    if (first) log(`Waiting for the namespaces of the test portal ${portal} to go`);
    if (Date.now() > deadline) {
      throw new Error(`the test portal ${portal} or its namespaces were still there after 15 minutes: ${left.join(", ")}`);
    }
    await sleep(5000);
  }
}

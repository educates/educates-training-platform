import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { applicableFixtures, deployPortal, loadFixtures, robotCredentials } from "./portal.mjs";

// fixturesDir writes a fixtures directory holding a directory per fixture,
// with its fixture.json as given, an object or raw text, or none when null.
function fixturesDir(fixtures) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-fixtures-"));
  for (const [name, meta] of Object.entries(fixtures)) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, "workshop.yaml"), "kind: Workshop\n");
    if (meta !== null) fs.writeFileSync(path.join(dir, name, "fixture.json"), typeof meta === "string" ? meta : JSON.stringify(meta));
  }
  return dir;
}

function loaded(fixtures) {
  const dir = fixturesDir(fixtures);
  try {
    return loadFixtures(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("a fixture without the new keys has no probes, expects no lines and needs no version", () => {
  const [f] = loaded({ "terminal-view": { summary: "terminal actions", sample: "lab-terminal-actions" } });
  assert.equal(f.name, "terminal-view");
  assert.deepEqual(f.probes, []);
  assert.deepEqual(f.expectTerminalLines, []);
  assert.equal(f.since, null);
});

test("probes, expected terminal lines and the version a fixture needs are read", () => {
  const [f] = loaded({
    "lab-session-namespace": {
      probes: [
        { url: "http://blog-$(session_namespace).$(ingress_domain)/", status: 200, marker: "Educates Blog" },
        { url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/healthz", from: "host", after: "03-cluster-ingress", status: 401 },
      ],
      expectTerminalLines: ["^<title>Educates Blog</title>$"],
      since: "4.0",
    },
  });
  assert.deepEqual(f.probes, [
    { url: "http://blog-$(session_namespace).$(ingress_domain)/", from: "host", after: null, status: 200, marker: "Educates Blog" },
    { url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/healthz", from: "host", after: "03-cluster-ingress", status: 401, marker: null },
  ]);
  assert.equal(f.expectTerminalLines.length, 1);
  assert.ok(f.expectTerminalLines[0].pattern.test("<title>Educates Blog</title>"));
  assert.equal(f.expectTerminalLines[0].after, null);
  assert.equal(f.since, "4.0");
});

test("an expected line naming a page is read with the page and how long the walk waits for it after the page", () => {
  const [f] = loaded({
    "lab-container-basics": {
      expectTerminalLines: [
        { line: "^latest: digest: sha256:[0-9a-f]{64} size: \\d+$", after: "02-creating-images/08-sharing-images" },
        { line: "^Status: Image is up to date for ", after: "02-creating-images/08-sharing-images", timeoutSeconds: 600 },
      ],
    },
  });
  const [push, pull] = f.expectTerminalLines;
  assert.ok(push.pattern.test(`latest: digest: sha256:${"0".repeat(64)} size: 855`));
  assert.equal(push.after, "02-creating-images/08-sharing-images");
  assert.equal(push.timeoutMs, 300_000);
  assert.equal(pull.after, "02-creating-images/08-sharing-images");
  assert.equal(pull.timeoutMs, 600_000);
});

test("a probe sent from a page of the session is read", () => {
  const [f] = loaded({
    "dashboard-slides": {
      probes: [{ url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/slides/", from: "session", status: 200, marker: "<title>Slides</title>" }],
    },
  });
  assert.deepEqual(f.probes, [
    { url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/slides/", from: "session", after: null, status: 200, marker: "<title>Slides</title>" },
  ]);
});

test("a fixture declares no extension packages unless it lists them", () => {
  const [f] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.deepEqual(f.packages, []);
});

test("the extension packages a fixture lists are read as directories of its workshop files", () => {
  const [f] = loaded({ "lab-extension-packages": { sample: "lab-extension-packages", packages: ["packages/greeter"] } });
  assert.deepEqual(f.packages, ["packages/greeter"]);
});

test("a fixture expects no action results unless it lists them", () => {
  const [f] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.deepEqual(f.expectActionResults, []);
});

test("the results a fixture expects of actions are read per page and title", () => {
  const [f] = loaded({
    "lab-examiner-actions": {
      expectActionResults: {
        "01-basic-test": { "Examiner: Verify test passes": "success", "Examiner: Verify test fails": "failure" },
        "06-inputs-form": { "Task: Submit your name": "success" },
      },
    },
  });
  assert.deepEqual(f.expectActionResults, [
    { page: "01-basic-test", title: "Examiner: Verify test passes", result: "success" },
    { page: "01-basic-test", title: "Examiner: Verify test fails", result: "failure" },
    { page: "06-inputs-form", title: "Task: Submit your name", result: "success" },
  ]);
});

test("a fixture.json that is missing or not JSON is refused, naming the fixture", () => {
  assert.throws(() => loaded({ "no-meta": null }), /fixture no-meta: can't read fixture\.json/);
  assert.throws(() => loaded({ broken: "{ summary: " }), /fixture broken: fixture\.json is not valid JSON/);
  assert.throws(() => loaded({ "a-list": "[]" }), /fixture a-list: fixture\.json must hold an object/);
});

for (const [why, meta, message] of [
  ["probes that are not a list", { probes: { url: "http://x/" } }, /probes must be a list/],
  ["a probe that is not an object", { probes: ["http://x/"] }, /probes\[0\] must be an object/],
  ["a probe with no URL", { probes: [{ status: 200 }] }, /probes\[0\]\.url must be a URL template/],
  ["a URL naming a variable the harness does not expand", { probes: [{ url: "http://$(session_hostname)/", status: 200 }] }, /probes\[0\]\.url names \$\(session_hostname\)/],
  ["a URL that is not HTTP", { probes: [{ url: "ftp://$(ingress_domain)/", status: 200 }] }, /probes\[0\]\.url must be an http or https URL/],
  ["a probe from nowhere the harness sends from", { probes: [{ url: "http://x/", from: "pod", status: 200 }] }, /probes\[0\]\.from must be host or session/],
  [
    "a probe from the session to a host outside the ingress domain",
    { probes: [{ url: "https://example.com/", from: "session", status: 200 }] },
    /probes\[0\]\.url must name a host under \$\(ingress_domain\) for a probe from the session/,
  ],
  ["a probe with no expected status", { probes: [{ url: "http://x/" }] }, /probes\[0\]\.status must be an HTTP status/],
  ["a status given as text", { probes: [{ url: "http://x/", status: "200" }] }, /probes\[0\]\.status must be an HTTP status/],
  ["an empty page slug", { probes: [{ url: "http://x/", status: 200, after: "" }] }, /probes\[0\]\.after must be the slug of an instruction page/],
  ["an empty marker", { probes: [{ url: "http://x/", status: 200, marker: "" }] }, /probes\[0\]\.marker must be text/],
  ["expected lines that are not a list", { expectTerminalLines: "^ok$" }, /expectTerminalLines must be a list of regular expressions/],
  ["an expected line that is not a regular expression", { expectTerminalLines: ["(unclosed"] }, /expectTerminalLines\[0\] is not a regular expression/],
  ["an expected line that is neither text nor an object", { expectTerminalLines: [7] }, /expectTerminalLines\[0\] must be a regular expression, or an object naming one as line/],
  ["an expected line naming a page but no line", { expectTerminalLines: [{ after: "08-push" }] }, /expectTerminalLines\[0\]\.line must be a regular expression/],
  [
    "an expected line naming a page whose line is not a regular expression",
    { expectTerminalLines: [{ line: "(unclosed", after: "08-push" }] },
    /expectTerminalLines\[0\]\.line is not a regular expression/,
  ],
  ["an expected line given as an object naming no page", { expectTerminalLines: [{ line: "^ok$" }] }, /expectTerminalLines\[0\]\.after must be the slug of an instruction page/],
  ["an expected line naming an empty page slug", { expectTerminalLines: [{ line: "^ok$", after: "" }] }, /expectTerminalLines\[0\]\.after must be the slug of an instruction page/],
  [
    "an expected line whose wait is not a whole number of seconds",
    { expectTerminalLines: [{ line: "^ok$", after: "08-push", timeoutSeconds: "300" }] },
    /expectTerminalLines\[0\]\.timeoutSeconds must be a whole number of seconds/,
  ],
  [
    "an expected line whose wait is no time at all",
    { expectTerminalLines: [{ line: "^ok$", after: "08-push", timeoutSeconds: 0 }] },
    /expectTerminalLines\[0\]\.timeoutSeconds must be a whole number of seconds/,
  ],
  ["an ignored line that is not a regular expression", { ignoreTerminalLines: ["[a-"] }, /ignoreTerminalLines\[0\] is not a regular expression/],
  ["a version given as a number", { since: 4.0 }, /since must be a platform version such as "4\.0"/],
  ["a version that is not one", { since: "latest" }, /since must be a platform version such as "4\.0"/],
  ["packages that are not a list", { packages: "packages/greeter" }, /packages must be a list of directories of the workshop files/],
  ["a package that is not a path", { packages: [7] }, /packages\[0\] must be a directory of the workshop files/],
  ["a package outside the workshop files", { packages: ["../greeter"] }, /packages\[0\] must be a directory of the workshop files/],
  ["a package given as an absolute path", { packages: ["/tmp/greeter"] }, /packages\[0\] must be a directory of the workshop files/],
  ["action results that are not keyed by page", { expectActionResults: ["success"] }, /expectActionResults must map page slugs to the results of their actions/],
  ["a page whose results are not keyed by title", { expectActionResults: { "01-basic-test": "success" } }, /expectActionResults\["01-basic-test"\] must map action titles to results/],
  [
    "an action result the walk can't observe",
    { expectActionResults: { "01-basic-test": { "Examiner: Verify test passes": "passed" } } },
    /expectActionResults\["01-basic-test"\]\["Examiner: Verify test passes"\] must be success or failure/,
  ],
]) {
  test(`a fixture.json with ${why} is refused, naming the fixture`, () => {
    assert.throws(
      () => loaded({ good: {}, bad: meta }),
      (e) => e.message.startsWith("fixture bad: ") && message.test(e.message),
    );
  });
}

// deployment writes fixtures over samples, each sample a list of files, and
// returns a deploy of them to a fake cluster that records the CLI commands
// run, in order. The CLI fails a command for which failing returns a
// message, with that message.
function deployment({ fixtures, samples, failing = () => null }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-deploy-"));
  const samplesDir = path.join(root, "samples");
  for (const [sample, files] of Object.entries(samples)) {
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(samplesDir, sample, file)), { recursive: true });
      fs.writeFileSync(path.join(samplesDir, sample, file), "");
    }
  }
  const fixturesDir = path.join(root, "fixtures");
  for (const [name, meta] of Object.entries(fixtures)) {
    fs.mkdirSync(path.join(fixturesDir, name), { recursive: true });
    fs.writeFileSync(path.join(fixturesDir, name, "workshop.yaml"), "kind: Workshop\n");
    fs.writeFileSync(path.join(fixturesDir, name, "fixture.json"), JSON.stringify(meta));
  }
  const commands = [];
  const cli = async (args) => {
    commands.push(args);
    const message = failing(args);
    if (message) throw new Error(message);
    return { code: 0, stdout: "", stderr: "" };
  };
  const trainingPortal = { status: { educates: { phase: "Running", url: "https://portal", namespace: "session-acceptance-ui" } } };
  const cluster = {
    kubectl: async () => ({ code: 0, stdout: "", stderr: "" }),
    kubectlJson: async () => trainingPortal,
    runCli: cli,
    educates: cli,
  };
  return {
    root,
    commands,
    deploy: () =>
      deployPortal({
        cluster,
        portal: "session-acceptance",
        theme: "session-acceptance-theme",
        fixtures: loadFixtures(fixturesDir),
        samplesDir,
        buildDir: path.join(root, "build"),
        workshopVersion: "labs-dev",
        log: () => {},
      }),
  };
}

const verb = (args) => args.slice(0, args[0] === "cluster" ? 3 : 2).join(" ");

test("a fixture's extension packages are published from its workshop files, tagged with the run's workshop version, before its files and its deploy", async () => {
  const d = deployment({
    fixtures: { "lab-extension-packages": { sample: "lab-extension-packages", packages: ["packages/greeter"] } },
    samples: { "lab-extension-packages": ["packages/greeter/package.yaml", "workshop/content/00-workshop-overview.md"] },
  });
  try {
    const { undeployed } = await d.deploy();
    const build = path.join(d.root, "build", "lab-extension-packages");
    assert.deepEqual(d.commands[0], ["package", "publish", path.join(build, "packages", "greeter"), "--image-tag", "labs-dev"]);
    assert.deepEqual(d.commands.map(verb), ["package publish", "workshop publish", "cluster workshop deploy"]);
    assert.equal(undeployed.size, 0);
  } finally {
    fs.rmSync(d.root, { recursive: true, force: true });
  }
});

test("a fixture without extension packages publishes none", async () => {
  const d = deployment({
    fixtures: { "terminal-view": { sample: "lab-terminal-actions" } },
    samples: { "lab-terminal-actions": ["workshop/content/00-workshop-overview.md"] },
  });
  try {
    await d.deploy();
    assert.deepEqual(d.commands.map(verb), ["workshop publish", "cluster workshop deploy"]);
  } finally {
    fs.rmSync(d.root, { recursive: true, force: true });
  }
});

test("a package that fails to publish leaves its fixture undeployed with the CLI's message, and the other fixtures deployed", async () => {
  const d = deployment({
    fixtures: {
      "lab-extension-packages": { sample: "lab-extension-packages", packages: ["packages/greeter"] },
      "terminal-view": { sample: "lab-terminal-actions" },
    },
    samples: {
      "lab-extension-packages": ["packages/greeter/package.yaml"],
      "lab-terminal-actions": ["workshop/content/00-workshop-overview.md"],
    },
    failing: (args) =>
      args[0] === "package" ? "educates package publish failed (exit 1): Error: unable to push localhost:5001/greeter:labs-dev: connection refused" : null,
  });
  try {
    const { undeployed } = await d.deploy();
    assert.deepEqual(d.commands.map(verb), ["package publish", "workshop publish", "cluster workshop deploy"]);
    assert.ok(d.commands.find((c) => c[0] === "cluster").includes("session-acceptance-terminal-view"));
    assert.deepEqual([...undeployed.keys()], ["lab-extension-packages"]);
    assert.match(undeployed.get("lab-extension-packages"), /^package: .*Error: unable to push localhost:5001\/greeter:labs-dev: connection refused$/);
  } finally {
    fs.rmSync(d.root, { recursive: true, force: true });
  }
});

test("a fixture's extension packages are published before its workshop files, its further images and its deploy", async () => {
  const d = deployment({
    fixtures: { "packages-and-images": { sample: "lab-extension-packages", packages: ["packages/greeter"] } },
    samples: { "lab-extension-packages": ["packages/greeter/package.yaml"] },
  });
  try {
    const definition = path.join(d.root, "fixtures", "packages-and-images", "publish", "exercises-files.yaml");
    fs.mkdirSync(path.dirname(definition));
    fs.writeFileSync(definition, "kind: Workshop\n");
    const { undeployed } = await d.deploy();
    assert.deepEqual(d.commands.map(verb), ["package publish", "workshop publish", "workshop publish", "cluster workshop deploy"]);
    assert.ok(d.commands[2].includes(definition));
    assert.equal(undeployed.size, 0);
  } finally {
    fs.rmSync(d.root, { recursive: true, force: true });
  }
});

for (const [what, failing, published] of [
  [
    "a fixture's workshop files",
    (args) => (args[0] === "workshop" && !args.includes("--workshop-file") ? "educates workshop publish failed (exit 1): Error: unable to push" : null),
    ["workshop publish"],
  ],
  [
    "a further image of a fixture's workshop files",
    (args) => (args.includes("--workshop-file") ? "educates workshop publish failed (exit 1): Error: unable to push" : null),
    ["workshop publish", "workshop publish"],
  ],
]) {
  test(`${what} failing to publish leaves the fixture undeployed with the CLI's message, and the other fixtures deployed`, async () => {
    const d = deployment({
      fixtures: {
        "jdk21-environment": { sample: "lab-terminal-actions" },
        "terminal-view": { sample: "lab-terminal-actions" },
      },
      samples: { "lab-terminal-actions": ["workshop/content/00-workshop-overview.md"] },
      failing: (args) => (args.some((a) => a.includes("jdk21-environment")) ? failing(args) : null),
    });
    try {
      const definition = path.join(d.root, "fixtures", "jdk21-environment", "publish", "exercises-files.yaml");
      fs.mkdirSync(path.dirname(definition));
      fs.writeFileSync(definition, "kind: Workshop\n");
      const { undeployed } = await d.deploy();
      assert.deepEqual(d.commands.map(verb), [...published, "workshop publish", "cluster workshop deploy"]);
      assert.ok(d.commands.find((c) => c[0] === "cluster").includes("session-acceptance-terminal-view"));
      assert.deepEqual([...undeployed.keys()], ["jdk21-environment"]);
      assert.match(undeployed.get("jdk21-environment"), /^files: educates workshop publish failed \(exit 1\): Error: unable to push$/);
    } finally {
      fs.rmSync(d.root, { recursive: true, force: true });
    }
  });
}

// fakeCluster records the CLI commands deployPortal runs, and answers its
// kubectl calls as a portal that is running.
function fakeCluster() {
  const commands = [];
  return {
    commands,
    kubectl: async () => ({ code: 0, stdout: "", stderr: "" }),
    kubectlJson: async () => ({ status: { educates: { phase: "Running", url: "https://portal", namespace: "portal-ui" } } }),
    runCli: async (args) => commands.push(args),
    educates: async (args) => commands.push(args),
  };
}

test("a fixture's further workshop files images are published from its build directory before it is deployed", async () => {
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-fixtures-"));
  const build = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-build-"));
  try {
    const dir = path.join(fixtures, "jdk21-environment");
    fs.mkdirSync(path.join(dir, "files", "exercises"), { recursive: true });
    fs.mkdirSync(path.join(dir, "publish"));
    fs.writeFileSync(path.join(dir, "fixture.json"), "{}");
    fs.writeFileSync(path.join(dir, "workshop.yaml"), "kind: Workshop\n");
    fs.writeFileSync(path.join(dir, "files", "exercises", "note.txt"), "note\n");
    fs.writeFileSync(path.join(dir, "publish", "exercises-files.yaml"), "kind: Workshop\n");
    fs.writeFileSync(path.join(dir, "publish", "a-files.yaml"), "kind: Workshop\n");
    fs.writeFileSync(path.join(dir, "publish", "notes.txt"), "not a definition\n");

    const cluster = fakeCluster();
    await deployPortal({ cluster, portal: "p", theme: "t", fixtures: loadFixtures(fixtures), samplesDir: fixtures, buildDir: build, workshopVersion: "v1", log: () => {} });

    const workshopDir = path.join(build, "jdk21-environment");
    assert.deepEqual(cluster.commands.map((c) => c.slice(0, 3)), [
      ["workshop", "publish", workshopDir],
      ["workshop", "publish", workshopDir],
      ["workshop", "publish", workshopDir],
      ["cluster", "workshop", "deploy"],
    ]);
    assert.deepEqual(cluster.commands[0].slice(3), ["--workshop-version", "v1"]);
    assert.deepEqual(cluster.commands[1].slice(3), ["--workshop-file", path.join(dir, "publish", "a-files.yaml"), "--workshop-version", "v1"]);
    assert.deepEqual(cluster.commands[2].slice(3), ["--workshop-file", path.join(dir, "publish", "exercises-files.yaml"), "--workshop-version", "v1"]);
  } finally {
    fs.rmSync(fixtures, { recursive: true, force: true });
    fs.rmSync(build, { recursive: true, force: true });
  }
});

// fixtureSince returns a fixture as loadFixtures reads it, needing since.
function fixtureSince(name, since) {
  return { name, summary: `${name} summary`, since };
}

const MIXED = [fixtureSince("terminal-view", null), fixtureSince("lab-extension-packages", "4.0"), fixtureSince("lab-new-in-3-8", "3.8")];

test("a fixture needing a version above the install's is not applicable", () => {
  const { applicable, notApplicable } = applicableFixtures(MIXED, "3.8.0");
  assert.deepEqual(
    applicable.map((f) => f.name),
    ["terminal-view", "lab-new-in-3-8"],
  );
  assert.deepEqual(notApplicable, [
    { fixture: "lab-extension-packages", summary: "lab-extension-packages summary", since: "4.0", reason: "needs 4.0, and the install runs 3.8.0" },
  ]);
});

test("a pre-release of a version counts as that version", () => {
  const { applicable, notApplicable } = applicableFixtures(MIXED, "4.0.0-alpha.1");
  assert.equal(applicable.length, 3);
  assert.deepEqual(notApplicable, []);
});

test("since compares minor and patch versions as numbers", () => {
  const names = (version, since) => applicableFixtures([fixtureSince("f", since)], version).applicable.map((f) => f.name);
  assert.deepEqual(names("4.0.0", "4.1"), []);
  assert.deepEqual(names("4.10.0", "4.9"), ["f"]);
  assert.deepEqual(names("3.8.0", "3.8.1"), []);
  assert.deepEqual(names("3.8.2", "3.8.1"), ["f"]);
});

// secretCluster returns a cluster holding only the Secret namespace/name
// with data, each value base64-encoded as the API returns it.
function secretCluster(namespace, name, data) {
  const encoded = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Buffer.from(v).toString("base64")]));
  return {
    kubectlJson: async (args) => {
      assert.deepEqual(args, ["-n", namespace, "get", "secret", name]);
      return { data: encoded };
    },
  };
}

const ROBOT_SECRET = { username: "robot@educates", password: "p4ss", "client-id": "id-1", "client-secret": "s3cret" };
const ROBOT = { username: "robot@educates", password: "p4ss", clientId: "id-1", clientSecret: "s3cret" };

test("a version 4 portal's robot credentials come from the Secret its status names", async () => {
  const portal = {
    metadata: { name: "session-acceptance" },
    status: { educates: { namespace: "session-acceptance-ui", credentialSecrets: { robot: "session-acceptance-robot" } } },
  };
  const credentials = await robotCredentials(secretCluster("session-acceptance-ui", "session-acceptance-robot", ROBOT_SECRET), portal);
  assert.deepEqual(credentials, {
    ...ROBOT,
    source: "Secret session-acceptance-ui/session-acceptance-robot, named by status.educates.credentialSecrets.robot",
  });
});

test("a 3.x portal's robot credentials come from its status, which names no Secret", async () => {
  const portal = {
    metadata: { name: "session-acceptance" },
    status: {
      educates: {
        namespace: "session-acceptance-ui",
        credentials: { admin: { username: "educates", password: "admin" }, robot: { username: "robot@educates", password: "p4ss" } },
        clients: { robot: { id: "id-1", secret: "s3cret" } },
      },
    },
  };
  const cluster = { kubectlJson: async () => assert.fail("no Secret is read") };
  assert.deepEqual(await robotCredentials(cluster, portal), {
    ...ROBOT,
    source: "the TrainingPortal's status, under status.educates.credentials.robot and status.educates.clients.robot",
  });
});

test("robot credentials that lack a value are refused, naming where they came from", async () => {
  const fromSecret = {
    metadata: { name: "session-acceptance" },
    status: { educates: { namespace: "session-acceptance-ui", credentialSecrets: { robot: { name: "robot", namespace: "elsewhere" } } } },
  };
  await assert.rejects(
    robotCredentials(secretCluster("elsewhere", "robot", { ...ROBOT_SECRET, "client-secret": "" }), fromSecret),
    /robot credentials from Secret elsewhere\/robot, .* lack clientSecret/,
  );
  const inline = {
    metadata: { name: "session-acceptance" },
    status: { educates: { credentials: { robot: { username: "robot@educates", password: "p4ss" } } } },
  };
  await assert.rejects(robotCredentials({}, inline), /robot credentials from the TrainingPortal's status, .* lack clientId, clientSecret/);
});

test("a portal whose status holds no robot credentials is refused", async () => {
  const portal = { metadata: { name: "session-acceptance" }, status: { educates: { namespace: "session-acceptance-ui" } } };
  await assert.rejects(
    robotCredentials({}, portal),
    /the TrainingPortal session-acceptance names no robot credentials Secret under status\.educates\.credentialSecrets\.robot, nor holds them under status\.educates\.credentials\.robot/,
  );
});

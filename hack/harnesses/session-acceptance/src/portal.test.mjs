import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadFixtures } from "./fixture-catalog.mjs";
import { deployPortal, robotCredentials } from "./portal.mjs";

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
    workshopVersion: "labs-dev",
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
// kubectl calls as a portal that is running. Its fixture images are tagged
// with workshopVersion.
function fakeCluster(workshopVersion) {
  const commands = [];
  return {
    commands,
    workshopVersion,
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

    const cluster = fakeCluster("v1");
    await deployPortal({ cluster, portal: "p", theme: "t", fixtures: loadFixtures(fixtures), samplesDir: fixtures, buildDir: build, log: () => {} });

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

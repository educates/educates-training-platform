import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { applicableFixtures, loadFixtures } from "./fixture-catalog.mjs";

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

test("the version a fixture needs is a release, of a major and a minor version and maybe a patch", () => {
  const fixtures = loaded({ "needs-minor": { since: "4.0" }, "needs-patch": { since: "4.0.1" } });
  assert.deepEqual(
    fixtures.map((f) => f.since),
    ["4.0", "4.0.1"],
  );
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

test("a fixture checks the icons of actions only on the pages it names", () => {
  const [plain] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.deepEqual(plain.actionIcons, []);
  const [f] = loaded({
    "dashboard-styling": {
      actionIcons: { "01-action-icons": { copy: { "Terminal: Execute command in terminal 1": "echo one" } } },
    },
  });
  assert.deepEqual(f.actionIcons, [{ page: "01-action-icons", copy: [{ title: "Terminal: Execute command in terminal 1", command: "echo one" }], run: [], tooltips: [], sections: [] }]);
  assert.throws(() => loaded({ broken: { actionIcons: [] } }), /fixture broken: actionIcons must map page slugs/);
});

test("a fixture checks the titles in the instructions' bar only on the pages it names", () => {
  const [plain] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.deepEqual(plain.headerTitles, []);
  const [f] = loaded({
    "dashboard-styling": {
      headerTitles: { "03-long-page": { workshop: "Dashboard Styling Test", page: "Reading a Long Page" } },
    },
  });
  assert.deepEqual(f.headerTitles, [{ page: "03-long-page", expected: { workshop: "Dashboard Styling Test", page: "Reading a Long Page" } }]);
  assert.throws(() => loaded({ broken: { headerTitles: [] } }), /fixture broken: headerTitles must map page slugs/);
});

test("a fixture checks the colour modes only when it names the page to read them on", () => {
  const [plain] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.equal(plain.colorModes, null);
  const [f] = loaded({ "dashboard-styling": { colorModes: "01-action-icons" } });
  assert.equal(f.colorModes, "01-action-icons");
  assert.throws(() => loaded({ broken: { colorModes: true } }), /fixture broken: colorModes must be the slug of an instruction page/);
});

test("a fixture checks the menu of actions in the dashboard's bar only when it asks for it", () => {
  const [plain] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.equal(plain.actionsMenu, false);
  const [f] = loaded({ "dashboard-styling": { actionsMenu: true } });
  assert.equal(f.actionsMenu, true);
});

test("a fixture checks the tooltips of the dashboard's bar only when it asks for it", () => {
  const [plain] = loaded({ "terminal-view": { sample: "lab-terminal-actions" } });
  assert.equal(plain.barTooltips, false);
  const [f] = loaded({ "dashboard-styling": { barTooltips: true } });
  assert.equal(f.barTooltips, true);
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
  ["a version with a v before it", { since: "v4.0" }, /since must be a platform version such as "4\.0", not "v4\.0"/],
  ["a version naming a pre-release", { since: "4.1-rc.2" }, /since must be a platform version such as "4\.0", not "4\.1-rc\.2"/],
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

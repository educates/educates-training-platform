import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runFixture } from "./fixture.mjs";

const FIXTURE = {
  name: "session-services",
  summary: "A session ingress to a Service in the environment's namespace",
  terminalCopyPaste: false,
  websockets: false,
  probes: [
    { url: "$(ingress_protocol)://$(session_name)-echo.$(ingress_domain)/", from: "host", after: null, status: 200, marker: "echo" },
    { url: "http://blog-$(session_namespace).$(ingress_domain)/", from: "host", after: "03-blog", status: 200, marker: null },
  ],
  ignoreTerminalLines: [],
  expectTerminalLines: [],
  expectActionResults: [],
  actionIcons: [],
  headerTitles: [],
  colorModes: null,
  actionsMenu: false,
  barTooltips: false,
};

const NOT_SENT = "not sent: the fixture failed before the probe was due";
const UNSENT_PROBES = [
  `probe: GET https://$(session_name)-echo.labs-dev.educates.test/ from this host: expected HTTP 200 with "echo" in the body, observed ${NOT_SENT}`,
  `probe: GET http://blog-$(session_namespace).labs-dev.educates.test/ from this host after 03-blog: expected HTTP 200, observed ${NOT_SENT}`,
];

// harness returns what a run gives each of its fixtures, on a cluster
// served over HTTPS, writing its results under a directory removed when
// the test ends.
function harness(t, more) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-fixture-"));
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
  return { outDir, say: () => {}, workshops: {}, cluster: { domain: "labs-dev.educates.test", protocol: "https" }, mirror: null, ...more };
}

test("a fixture the run could not deploy records each of its probes as not sent, and failed", async (t) => {
  const h = harness(t, { undeployed: new Map([[FIXTURE.name, "files: educates workshop publish failed"]]) });
  const result = await runFixture(h, FIXTURE);
  assert.equal(result.passed, false);
  assert.deepEqual(result.problems, ["files: educates workshop publish failed", ...UNSENT_PROBES]);
  assert.deepEqual(
    result.probes.map((p) => [p.passed, p.attempts, p.observed.error]),
    [
      [false, 0, NOT_SENT],
      [false, 0, NOT_SENT],
    ],
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h.outDir, FIXTURE.name, "result.json"), "utf8")).probes, result.probes);
});

test("a fixture that fails before its session is requested records each of its probes as not sent, and failed", async (t) => {
  const context = {
    on() {},
    newPage: async () => {
      throw new Error("Chrome is gone");
    },
    close: async () => {},
  };
  const h = harness(t, { browser: { createBrowserContext: async () => context } });
  const result = await runFixture(h, FIXTURE);
  assert.equal(result.passed, false);
  assert.deepEqual(result.problems, ["harness: Chrome is gone", ...UNSENT_PROBES]);
  assert.equal(result.probes.length, 2);
});

test("a fixture with no probes records none, deployed or not", async (t) => {
  const h = harness(t, { undeployed: new Map([[FIXTURE.name, "files: educates workshop publish failed"]]) });
  const result = await runFixture(h, { ...FIXTURE, probes: [] });
  assert.deepEqual(result.problems, ["files: educates workshop publish failed"]);
  assert.equal(result.probes, undefined);
});

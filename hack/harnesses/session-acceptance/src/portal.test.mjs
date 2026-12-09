import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadFixtures } from "./portal.mjs";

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
  assert.ok(f.expectTerminalLines[0].test("<title>Educates Blog</title>"));
  assert.equal(f.since, "4.0");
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
  ["an ignored line that is not a regular expression", { ignoreTerminalLines: ["[a-"] }, /ignoreTerminalLines\[0\] is not a regular expression/],
  ["a version given as a number", { since: 4.0 }, /since must be a platform version such as "4\.0"/],
  ["a version that is not one", { since: "latest" }, /since must be a platform version such as "4\.0"/],
]) {
  test(`a fixture.json with ${why} is refused, naming the fixture`, () => {
    assert.throws(
      () => loaded({ good: {}, bad: meta }),
      (e) => e.message.startsWith("fixture bad: ") && message.test(e.message),
    );
  });
}

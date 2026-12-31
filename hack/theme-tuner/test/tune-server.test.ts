import assert from "node:assert/strict";
import { networkInterfaces } from "node:os";
import { test } from "node:test";
import { temporaryDirectory, themeTuner } from "./command-line.ts";
import { ask, openTuner } from "./tuner.ts";

test("it prints its address, serves its page there, and exits 0 when it is interrupted", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  assert.match(tuner.address, /^http:\/\/127\.0\.0\.1:\d+$/);
  const page = await tuner.ask("/");
  assert.equal(page.status, 200);
  assert.match(page.headers["content-type"]!, /^text\/html/);
  const run = await tuner.stop("SIGINT");
  assert.equal(run.code, 0);
  assert.equal(run.stderr, "");
});

test("it listens on the loopback address alone", async (t) => {
  const outside = Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .find(({ family, internal }) => family === "IPv4" && !internal);
  if (!outside) return t.skip("this machine has no other address");
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  const { port } = new URL(tuner.address);
  await assert.rejects(ask(`http://${outside.address}:${port}`, "/"), { code: "ECONNREFUSED" });
});

test("a request for another host is refused, whatever it asks for", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, { "workshop-dashboard.css": "" }));
  const { port } = new URL(tuner.address);
  for (const host of ["tuner.example.com", `tuner.example.com:${port}`, "127.0.0.1", `localhost:${port}`]) {
    for (const path of ["/", "/static/theme/workshop-dashboard.css", "/nowhere"]) {
      const answer = await tuner.ask(path, { headers: { host } });
      assert.equal(answer.status, 403, `${path} for ${host}`);
      assert.ok(answer.text.includes(tuner.address), answer.text);
    }
  }
});

test("a request from another origin is refused, and one from its own is answered", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  for (const origin of ["https://www.example.com", "http://127.0.0.1:1", "null"]) {
    assert.equal((await tuner.ask("/", { headers: { origin } })).status, 403, origin);
  }
  assert.equal((await tuner.ask("/", { headers: { origin: tuner.address } })).status, 200);
});

test("a page of another site can link to it, and can't load or frame anything of it", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  const from = (site: string, mode: string, dest: string) => ({
    headers: { "sec-fetch-site": site, "sec-fetch-mode": mode, "sec-fetch-dest": dest },
  });
  for (const site of ["cross-site", "same-site"]) {
    assert.equal((await tuner.ask("/", from(site, "navigate", "document"))).status, 200);
    assert.equal((await tuner.ask("/", from(site, "navigate", "iframe"))).status, 403);
    assert.equal((await tuner.ask("/", from(site, "no-cors", "image"))).status, 403);
  }
  assert.equal((await tuner.ask("/", from("same-origin", "navigate", "iframe"))).status, 200);
  assert.equal((await tuner.ask("/", from("none", "navigate", "document"))).status, 200);
});

test("it answers only requests to read, and names what it doesn't have", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  for (const method of ["POST", "PUT", "DELETE"]) {
    assert.equal((await tuner.ask("/", { method })).status, 405, method);
  }
  const missing = await tuner.ask("/nowhere");
  assert.equal(missing.status, 404);
  assert.match(missing.text, /\/nowhere/);
});

test("misuse prints the usage and exits 2", async (t) => {
  const directory = await temporaryDirectory(t, { "file.css": "" });
  for (const args of [[], [directory, directory], [`${directory}/file.css`], ["--port", "tuner", directory]]) {
    const run = await themeTuner("tune", ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.match(run.stderr, /^Usage: theme-tuner\.ts tune/m);
  }
});

test("a port which is in use is named, with what to do, and exits 1", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const { port } = new URL((await openTuner(t, directory)).address);
  const run = await themeTuner("tune", "--preview", "dashboard", "--port", port, directory);
  assert.equal(run.code, 1);
  assert.match(run.stderr, new RegExp(`${port}.*--port`));
});

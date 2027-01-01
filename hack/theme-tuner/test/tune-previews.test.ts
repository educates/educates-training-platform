import assert from "node:assert/strict";
import { createServer } from "node:net";
import { test } from "node:test";
import { temporaryDirectory, themeTuner } from "./command-line.ts";
import { openTuner, openWholeTuner, skipsWithoutTools, type Tuner } from "./tuner.ts";

async function openPreviews(tuner: Tuner): Promise<string[]> {
  const { previews } = JSON.parse((await tuner.ask("/api/previews")).text);
  return previews.map(({ name }: { name: string }) => name);
}

// The names the usage lists for --preview.
async function listedPreviews(): Promise<string[]> {
  const { code, stdout } = await themeTuner("tune", "--help");
  assert.equal(code, 0);
  const [, names] = /--preview <name>[^]*?one of\s+([\w,\s]+)\./.exec(stdout) ?? [];
  assert.ok(names, stdout);
  return names.split(/,|\band\b/).map((name) => name.trim());
}

test("--preview opens the previews it names alone, each once", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const tuner = await openTuner(t, "--preview", "dashboard", "--preview", "dashboard", directory);
  assert.deepEqual(await openPreviews(tuner), ["dashboard"]);
  assert.equal((await tuner.ask("/preview/light/dashboard/")).status, 200);
  for (const name of (await listedPreviews()).filter((name) => name !== "dashboard")) {
    assert.equal((await tuner.ask(`/preview/light/${name}/`)).status, 404, name);
  }
});

test("without --preview every preview is open, in the order the usage lists them", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const tuner = await openWholeTuner(t, directory).catch((error) => {
    if (!skipsWithoutTools || !/this is missing/.test(error.message)) throw error;
  });
  if (!tuner) return t.skip("a tool which a preview needs is missing here");
  assert.deepEqual(await openPreviews(tuner), await listedPreviews());
});

test("a preview there isn't is misuse, which names those there are", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const run = await themeTuner("tune", "--preview", "dashboard", "--preview", "editor", directory);
  assert.equal(run.code, 2);
  assert.equal(run.stdout, "");
  const [reason] = run.stderr.split("\n");
  assert.match(reason, /editor/);
  for (const name of await listedPreviews()) assert.ok(reason.includes(name), reason);
  assert.match(run.stderr, /^Usage: theme-tuner\.ts tune/m);
});

test("the dashboard's instructions are blank while they aren't open", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  const { text } = await tuner.ask("/preview/light/dashboard/");
  assert.match(text, /<iframe[^>]* id="workshop-iframe"[^>]*>/);
  assert.match(/<iframe[^>]* id="workshop-iframe"[^>]*>/.exec(text)![0], / src="about:blank"/);
});

test("the port is the same each time by default, and the tuner says so when it is taken", async (t) => {
  // Whether this test holds the port or something else does is all the same.
  const holder = createServer();
  t.after(() => holder.close());
  await new Promise<void>((resolve) => holder.once("error", () => resolve()).listen(8766, "127.0.0.1", resolve));
  const run = await themeTuner("tune", "--preview", "dashboard", await temporaryDirectory(t, {}));
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /port 8766 is in use/);
  assert.match(run.stderr, /--port/);
});

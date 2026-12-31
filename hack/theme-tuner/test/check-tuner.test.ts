import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { checkout, temporaryDirectory, themeTuner } from "./command-line.ts";

const tool = "hack/theme-tuner";

test("the check of the tuner starts nothing without Chrome, and names it", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const chrome = join(directory, "chrome");
  const run = await themeTuner("check-tuner", "--chrome", chrome);
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /nothing was started, since this is missing:/);
  assert.ok(run.stderr.includes(`  Google Chrome at ${chrome}: to get it, `), run.stderr);
});

test("the check of the tuner names the package it drives Chrome with, where the harness hasn't installed it", async (t) => {
  // The tool alone, in a checkout where nothing is installed.
  const directory = await temporaryDirectory(t, {});
  const isNotTest = (path: string) => !path.startsWith(join(checkout, tool, "test"));
  await cp(join(checkout, tool), join(directory, tool), { recursive: true, filter: isNotTest });
  const { code, stdout, stderr } = await new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, [join(directory, tool, "theme-tuner.ts"), "check-tuner"], (error, stdout, stderr) =>
      resolve({ code: error?.code ?? 0, stdout, stderr }),
    );
  });
  assert.equal(code, 1);
  assert.equal(stdout, "");
  assert.match(stderr, /^ {2}Puppeteer: to get it, run "npm ci" in hack\/harnesses\/session-acceptance of the checkout$/m);
});

test("the check of the tuner takes no Theme, since it makes one of its own", async (t) => {
  const run = await themeTuner("check-tuner", await temporaryDirectory(t, {}));
  assert.equal(run.code, 2);
  assert.match(run.stderr, /^Usage: theme-tuner\.ts check-tuner \[options\]$/m);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { themeTuner } from "./command-line.ts";

const usage = /^Usage: theme-tuner\.ts <command>/m;

test("without a command, it prints the usage, which lists the commands, and exits 2", async () => {
  const run = await themeTuner();
  assert.equal(run.code, 2);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, usage);
  assert.match(run.stderr, /^ +check +\S/m);
});

test("a command that doesn't exist is named, with the usage, and exits 2", async () => {
  const run = await themeTuner("chekc");
  assert.equal(run.code, 2);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /chekc/);
  assert.match(run.stderr, usage);
});

for (const option of ["--help", "-h"]) {
  test(`${option} prints the usage and exits 0`, async () => {
    const run = await themeTuner(option);
    assert.equal(run.code, 0);
    assert.equal(run.stderr, "");
    assert.match(run.stdout, usage);
  });
}

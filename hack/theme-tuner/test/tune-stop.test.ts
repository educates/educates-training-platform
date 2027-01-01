import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmod } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as after } from "node:timers/promises";
import { test, type TestContext } from "node:test";
import { checkout, temporaryDirectory } from "./command-line.ts";
import { ask } from "./tuner.ts";

// Runs `make theme-tuner` on an empty Theme, and returns what it runs as and
// the address of the tuner. The `node` it finds is a version manager's, which
// runs the real one as a program of its own and passes no signal on to it.
async function makeTuner(t: TestContext) {
  const shims = await temporaryDirectory(t, { node: `#!/bin/sh\n"${process.execPath}" "$@"\nexit $?\n` });
  await chmod(join(shims, "node"), 0o755);
  const theme = await temporaryDirectory(t, {});
  // What a make that runs the tests gives to those below it is left out.
  const { MAKEFLAGS, MFLAGS, MAKELEVEL, ...env } = process.env;
  const child = spawn("make", ["-C", checkout, "theme-tuner", `THEME=${theme}`, "PREVIEWS=dashboard", "PORT=0"], {
    env: { ...env, PATH: `${shims}:${env.PATH}` },
    detached: true,
  });
  const group = -child.pid!;
  t.after(() => {
    try {
      process.kill(group, "SIGKILL");
    } catch {
      // Nothing of it is left.
    }
  });
  let printed = "";
  const address = await new Promise<string>((resolve, reject) => {
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (text) => {
        printed += text;
        const found = /http:\/\/\S+(?=\/\n)/.exec(printed);
        if (found) resolve(found[0]);
      });
    }
    child.on("error", reject).on("exit", (code) => reject(new Error(`make exited ${code}: ${printed}`)));
  });
  return { make: child.pid!, group, address };
}

async function stopsAnswering(address: string): Promise<boolean> {
  for (let tries = 0; tries < 100; tries++) {
    if (await ask(address, "/api/previews").then(() => false, () => true)) return true;
    await after(50);
  }
  return false;
}

for (const [how, signal, target] of [
  ["Ctrl+C in a terminal, which every program there gets", "SIGINT", "group"],
  ["a signal to make alone", "SIGTERM", "make"],
  ["make being killed", "SIGKILL", "make"],
] as const) {
  test(`${how} stops the tuner which make runs, and frees its port`, async (t) => {
    const running = await makeTuner(t);
    assert.equal((await ask(running.address, "/api/previews")).status, 200);
    process.kill(running[target], signal);
    assert.ok(await stopsAnswering(running.address), "the tuner still answers");
  });
}

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { gateway, linkGatewayPackages, temporaryCheckout, temporaryDirectory, themeTuner } from "./command-line.ts";
import { openTuner } from "./tuner.ts";

const modes = ["light", "dark"];

test("the dashboard is served in each mode, from the gateway's own template", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  for (const mode of modes) {
    const page = await tuner.ask(`/preview/${mode}/dashboard/`);
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"]!, /^text\/html/);
    assert.match(page.text, new RegExp(`<html[^>]* data-bs-theme="${mode}"`));
    for (const id of ["workshop-panel", "workarea-nav", "terminal-1", "terminal-2", "color-mode-menu", "countdown-button"]) {
      assert.ok(page.text.includes(`id="${id}"`), id);
    }
    assert.match(page.text, /You have finished the workshop/);
    assert.doesNotMatch(page.text, /Workshop Started/);
  }
  assert.equal((await tuner.ask("/preview/sepia/dashboard/")).status, 404);
  assert.equal((await tuner.ask("/preview/light/dashboard/elsewhere/")).status, 404);
  assert.equal((await tuner.ask("/preview/light/nothing/")).status, 404);
});

test("the Theme's HTML is rendered into the dashboard as a session renders it, as it is now", async (t) => {
  const directory = await temporaryDirectory(t, {
    "workshop-dashboard.html": `<meta name="theme" content="before">\n`,
    "workshop-started.html": "<p>Welcome to <b>Example</b>.</p>\n",
    "workshop-finished.html": "<p>Thank you, from <b>Example</b>.</p>\n",
  });
  const tuner = await openTuner(t, directory);
  for (const mode of modes) {
    const { text } = await tuner.ask(`/preview/${mode}/dashboard/`);
    assert.match(text, /<meta name="theme" content="before">[^]*<\/head>/);
    assert.match(text, /Workshop Started[^]*<p>Welcome to <b>Example<\/b>\.<\/p>/);
    assert.match(text, /Finish Workshop[^]*<p>Thank you, from <b>Example<\/b>\.<\/p>/);
    assert.doesNotMatch(text, /You have finished the workshop/);
  }
  await writeFile(join(directory, "workshop-dashboard.html"), `<meta name="theme" content="after">\n`);
  assert.match((await tuner.ask("/preview/dark/dashboard/")).text, /<meta name="theme" content="after">/);
});

test("each file the dashboard loads is served, with the type it needs", async (t) => {
  const theme = { "workshop-dashboard.css": "", "workshop-dashboard.js": "" };
  const tuner = await openTuner(t, await temporaryDirectory(t, theme));
  const { text } = await tuner.ask("/preview/light/dashboard/");
  const addresses = [...text.matchAll(/<(?:link|script)[^>]* (?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  // The product's page loads as many, and the tuner's one script comes on top.
  assert.ok(addresses.length >= 9, addresses.join(" "));
  const types: Record<string, RegExp> = { css: /^text\/css/, js: /^text\/javascript/, ico: /^image\/x-icon/ };
  for (const address of addresses) {
    const answer = await tuner.ask(address);
    assert.equal(answer.status, 200, address);
    assert.match(answer.headers["content-type"]!, types[address.split(".").at(-1)!], address);
    if (!address.endsWith(".css")) continue;
    for (const [, url] of answer.text.matchAll(/url\(["']?(?!data:|["']?#)([^"')]+)/g)) {
      const { pathname } = new URL(url, tuner.address + address);
      assert.equal((await tuner.ask(pathname)).status, 200, `${pathname}, from ${address}`);
    }
  }
});

test("the checkout's other files aren't served", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  for (const path of [
    "/static/styles/..%2f..%2f..%2fpackage.json",
    "/static/styles/%2e%2e%2fscripts/educates.ts",
    "/static/images",
    "/static/images/",
    "/static/scripts/educates.ts",
    "/tuner/index.html",
    "/package.json",
    "/Makefile",
  ]) {
    assert.equal((await tuner.ask(path)).status, 404, path);
  }
});

test("a checkout without the gateway's packages is told how to install them, and nothing starts", async (t) => {
  const checkout = await temporaryCheckout(t, {});
  const run = await themeTuner("tune", "--checkout", checkout, "--port", "0", await temporaryDirectory(t, {}));
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /workshop gateway's packages/);
  assert.match(run.stderr, /npm ci --ignore-scripts/);
});

test("a checkout with other versions of the gateway's packages than its lock file has is told so", async (t) => {
  const copy = await temporaryCheckout(t, {});
  await linkGatewayPackages(copy);
  const lockFile = join(copy, gateway, "package-lock.json");
  const lock = JSON.parse(await readFile(lockFile, "utf8"));
  lock.packages["node_modules/@xterm/xterm"].version = "5.4.0";
  await writeFile(lockFile, JSON.stringify(lock));
  const run = await themeTuner("tune", "--checkout", copy, "--port", "0", await temporaryDirectory(t, {}));
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /^ *the workshop gateway's packages, at the versions of its lock file: .*npm ci --ignore-scripts/m);
});

test("the tuner's page and what it loads are served", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  const { text } = await tuner.ask("/");
  const addresses = [...text.matchAll(/ (?:href|src)="(\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(addresses.length >= 2, addresses.join(" "));
  for (const address of addresses) assert.equal((await tuner.ask(address)).status, 200, address);
});

test("the previews are listed, with their pages and what each can show on request", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const tuner = await openTuner(t, directory);
  const dashboard = async () => {
    const { previews } = JSON.parse((await tuner.ask("/api/previews")).text);
    return previews.find((preview: { name: string }) => preview.name === "dashboard");
  };
  const dialogs = ["Terminate Session dialog", "Finish Workshop dialog"];
  const labels = ({ parts }: { parts: { label: string }[] }) => parts.map(({ label }) => label);
  assert.equal((await dashboard()).page, "dashboard");
  assert.equal((await dashboard()).views.length, 1);
  assert.deepEqual(labels(await dashboard()), ["Menu", ...dialogs, "Startup cover"]);
  // A session opens the dialog only for a Theme which gives its content.
  await writeFile(join(directory, "workshop-started.html"), "<p>Welcome</p>");
  assert.deepEqual(labels(await dashboard()), ["Menu", "Workshop Started dialog", ...dialogs, "Startup cover"]);
});

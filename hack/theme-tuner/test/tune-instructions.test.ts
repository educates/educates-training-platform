import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFile, cp, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkout, temporaryCheckout, temporaryDirectory, themeTuner } from "./command-line.ts";
import { openTuner, type Tuner } from "./tuner.ts";

const modes = ["light", "dark"];

// The preview's pages are rendered with these, which the CI job doesn't have.
const missing = ["hugo", "ytt"].filter((command) => spawnSync(command, ["version"]).status !== 0);
const skip = missing.length > 0 && `${missing.join(" and ")} missing here, which the instructions are rendered with`;

// Asks for the page which the preview shows, in a mode.
async function askForShown(tuner: Tuner, mode: string) {
  const { previews } = JSON.parse((await tuner.ask("/api/previews")).text);
  const { views } = previews.find(({ name }: { name: string }) => name === "instructions");
  assert.equal(views.length, 1);
  return tuner.ask(`/preview/${mode}/instructions/${views[0].path}`);
}

// An empty directory, for a Theme, which is where commands are looked for too
// until the test ends, so that none is found.
async function directoryWithoutTools(t: TestContext): Promise<string> {
  const directory = await temporaryDirectory(t, {});
  const { PATH } = process.env;
  t.after(() => void (process.env.PATH = PATH));
  process.env.PATH = directory;
  return directory;
}

test("the instructions show each element which the tokens colour, in each mode", { skip }, async (t) => {
  const tuner = await openTuner(t, "--preview", "instructions", await temporaryDirectory(t, {}));
  for (const mode of modes) {
    const page = await askForShown(tuner, mode);
    assert.equal(page.status, 200, page.text);
    assert.match(page.headers["content-type"]!, /^text\/html/);
    assert.match(page.text, new RegExp(`<html[^>]* data-bs-theme="${mode}"`));
    const [, content] = /<section class=page-content[^>]*>([^]*)<\/section>/.exec(page.text) ?? [];
    assert.ok(content, page.text);
    for (const element of [
      /class=clickable-action__header/,
      /class=clickable-action__copy/,
      /class=clickable-action__label/,
      /class="clickable-action__required/,
      /data-handler=examiner:execute-test/,
      /data-handler=section:begin/,
      /class="admonition note"/,
      /class="admonition warning"/,
      /class="admonition danger"/,
      /<p>[^<]*<code>/,
      /<pre[^>]*><code/,
      /<h1\b/,
      /<h2\b/,
      /<h3\b/,
      /<h4\b/,
      /<a href=/,
      /<img [^>]*src=/,
      /<blockquote>/,
      /<table>/,
    ]) {
      assert.match(content, element);
    }
  }
});

test("the pages which the instructions lead to are there, and stay in the mode", { skip }, async (t) => {
  const tuner = await openTuner(t, "--preview", "instructions", await temporaryDirectory(t, {}));
  for (const mode of modes) {
    const shown = await askForShown(tuner, mode);
    // The home button, the links and the table of contents have them all.
    const addresses = [...shown.text.matchAll(/ (?:href|action)="?(\/preview\/[^"\s>]+)/g)].map((match) => match[1]);
    for (const address of new Set(addresses)) {
      assert.ok(address.startsWith(`/preview/${mode}/instructions/`), address);
      const page = await tuner.ask(address);
      assert.equal(page.status, 200, address);
      assert.match(page.text, new RegExp(`<html[^>]* data-bs-theme="${mode}"`), address);
    }
    const pages = await Promise.all([...new Set(addresses)].map((address) => tuner.ask(address)));
    const titles = pages.map(({ text }) => /<h1\b[^>]*><span[^>]*>\d+<\/span>([^<]*)/.exec(text)?.[1]);
    // Those of the session acceptance harness's workshop, as its pathway names them.
    for (const title of [
      "Copy and Run Icons",
      "Legacy Fences",
      "Reading Deep into a Long Page, Well Past the Heading at Its Top",
    ]) {
      assert.ok(titles.includes(title), `${title}, not among ${titles}`);
    }
  }
  assert.equal((await tuner.ask("/preview/light/instructions/nothing/")).status, 404);
});

test("the Theme's HTML is rendered into the head of the instructions, as it is now", { skip }, async (t) => {
  const directory = await temporaryDirectory(t, {
    "workshop-instructions.html": `<meta name="theme" content="before">\n`,
  });
  const tuner = await openTuner(t, "--preview", "instructions", directory);
  // Both modes are asked for at once, as the tuner's page does.
  const heads = async () => {
    const pages = await Promise.all(modes.map((mode) => askForShown(tuner, mode)));
    return pages.map(({ text }) => /<head\b[^]*<\/head>/.exec(text)?.[0] ?? "");
  };
  for (const head of await heads()) assert.match(head, /<meta name=theme content="before">/);
  // A page asked for as the file changes doesn't have the next one show it as it was.
  const meanwhile = askForShown(tuner, "light");
  await writeFile(join(directory, "workshop-instructions.html"), `<meta name="theme" content="after">\n`);
  for (const head of await heads()) assert.match(head, /<meta name=theme content="after">/);
  assert.equal((await meanwhile).status, 200);
  await rm(join(directory, "workshop-instructions.html"));
  for (const head of await heads()) assert.doesNotMatch(head, /<meta name=theme/);
});

test("each file the instructions load is served, with the type it needs", { skip }, async (t) => {
  const theme = { "workshop-instructions.css": "", "workshop-instructions.js": "" };
  const tuner = await openTuner(t, "--preview", "instructions", await temporaryDirectory(t, theme));
  const { text } = await askForShown(tuner, "light");
  const loaded = [...text.matchAll(/<(?:link|script|img)\b[^>]* (?:href|src)="?([^"\s>]+)/g)].map((match) => match[1]);
  // The product's page loads as many, and the tuner's scripts come on top.
  assert.ok(loaded.length >= 16, loaded.join(" "));
  const types: Record<string, RegExp> = {
    css: /^text\/css/,
    js: /^text\/javascript/,
    ico: /^image\/x-icon/,
    png: /^image\/png/,
  };
  for (const address of loaded) {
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

test("the dashboard has the instructions in its panel, in its own mode, while both are open", { skip }, async (t) => {
  const directory = await temporaryDirectory(t, {});
  const tuner = await openTuner(t, "--preview", "instructions", "--preview", "dashboard", directory);
  for (const mode of modes) {
    const { text } = await tuner.ask(`/preview/${mode}/dashboard/`);
    const [panel] = /<iframe[^>]* id="workshop-iframe"[^>]*>/.exec(text)!;
    const [, address] = / src="([^"]*)"/.exec(panel)!;
    const page = await tuner.ask(address);
    assert.equal(page.status, 200, address);
    assert.equal(page.text, (await askForShown(tuner, mode)).text);
  }
});

test("Hugo and ytt are named where they are missing, with how to get them, before anything starts", async (t) => {
  const directory = await directoryWithoutTools(t);
  const run = await themeTuner("tune", "--preview", "instructions", "--port", "0", directory);
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /nothing was started/);
  assert.match(run.stderr, /^ *Hugo: .*https:\/\/gohugo\.io\//m);
  assert.match(run.stderr, /^ *ytt: .*https:\/\/carvel\.dev\/ytt\//m);
});

test("the dashboard opens where Hugo and ytt are missing", async (t) => {
  const tuner = await openTuner(t, "--preview", "dashboard", await directoryWithoutTools(t));
  assert.equal((await tuner.ask("/preview/light/dashboard/")).status, 200);
});

test("the instructions are rendered with the configuration and the Hugo theme of the checkout", { skip }, async (t) => {
  const other = await temporaryCheckout(t, {});
  const renderer = "workshop-images/base-environment/opt/eduk8s/etc";
  const gateway = "workshop-images/base-environment/opt/gateway";
  await cp(join(checkout, renderer), join(other, renderer), { recursive: true });
  await cp(join(checkout, gateway, "src"), join(other, gateway, "src"), { recursive: true });
  await symlink(join(checkout, gateway, "node_modules"), join(other, gateway, "node_modules"));
  await appendFile(join(other, renderer, "templates/hugo-configuration.yaml"), "\ncopyright: From the template\n");
  await appendFile(
    join(other, renderer, "themes/educates/layouts/partials/page-head.html"),
    '<meta name="copyright" content="{{ .Site.Copyright }}">\n',
  );
  const directory = await temporaryDirectory(t, {});
  const tuner = await openTuner(t, "--preview", "instructions", "--checkout", other, directory);
  assert.match((await askForShown(tuner, "light")).text, /<meta name=copyright content="From the template">/);
});

test("the instructions can show their table of contents and their page's title on request", { skip }, async (t) => {
  const tuner = await openTuner(t, "--preview", "instructions", await temporaryDirectory(t, {}));
  const { previews } = JSON.parse((await tuner.ask("/api/previews")).text);
  const [{ page, parts }] = previews;
  assert.equal(page, "instructions");
  assert.deepEqual(
    parts.map(({ label }: { label: string }) => label),
    ["Table of contents", "Page's title in the bar"],
  );
});

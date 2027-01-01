import assert from "node:assert/strict";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { checkout, temporaryDirectory } from "./command-line.ts";
import { openTuner } from "./tuner.ts";

test("each file of the Theme is served, with its type, where a session and the portal have it", async (t) => {
  const files: Record<string, [string | Buffer, RegExp]> = {
    "workshop-dashboard.css": [":root { --educates-color-accent: #a0522d; }\n", /^text\/css/],
    "workshop-dashboard.js": ["console.log('é');\n", /^text\/javascript/],
    "logo.svg": ["<svg xmlns='http://www.w3.org/2000/svg'/>\n", /^image\/svg\+xml/],
    "Open Sans.woff2": [Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0xff]), /^font\/woff2/],
  };
  const contents = Object.fromEntries(Object.entries(files).map(([name, [content]]) => [name, content]));
  const tuner = await openTuner(t, await temporaryDirectory(t, contents));
  for (const [name, [content, type]] of Object.entries(files)) {
    for (const at of ["/static/theme/", "/workshop/content/static/theme/", "/static/workshops/theme/"]) {
      const answer = await tuner.ask(at + encodeURIComponent(name));
      assert.equal(answer.status, 200, name);
      assert.match(answer.headers["content-type"]!, type);
      assert.deepEqual(answer.bytes, Buffer.from(content));
    }
  }
});

test("a file changed on disk is served as it is now", async (t) => {
  const directory = await temporaryDirectory(t, { "workshop-dashboard.css": "/* before */" });
  const tuner = await openTuner(t, directory);
  assert.equal((await tuner.ask("/static/theme/workshop-dashboard.css")).text, "/* before */");
  await writeFile(join(directory, "workshop-dashboard.css"), "/* after */");
  const answer = await tuner.ask("/static/theme/workshop-dashboard.css");
  assert.equal(answer.text, "/* after */");
  assert.equal(answer.headers["cache-control"], "no-store");
});

test("a file the Theme leaves out isn't there, as in a session", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  assert.equal((await tuner.ask("/static/theme/workshop-dashboard.css")).status, 404);
});

test("nothing outside the Theme's directory is served, nor what its Secret leaves out", async (t) => {
  const parent = await temporaryDirectory(t, {
    "secret.css": "outside",
    "theme-of-another/style.css": "outside",
    "theme/workshop-dashboard.css": "",
    "theme/fonts/open-sans.css": "a Secret holds no directory",
  });
  const directory = join(parent, "theme");
  await symlink(join(parent, "secret.css"), join(directory, "link.css"));
  await symlink("workshop-dashboard.css", join(directory, "inner-link.css"));
  await symlink(parent, join(directory, "up"));
  await mkdir(join(directory, "directory.css"));
  const tuner = await openTuner(t, directory);
  for (const path of [
    "../secret.css",
    "%2e%2e/secret.css",
    "..%2fsecret.css",
    "%2e%2e%2fsecret.css",
    "..%5csecret.css",
    "../theme-of-another/style.css",
    "..%2ftheme-of-another%2fstyle.css",
    `/${join(parent, "secret.css")}`,
    encodeURIComponent(join(parent, "secret.css")),
    "link.css",
    "inner-link.css",
    "up/secret.css",
    "up%2fsecret.css",
    "directory.css",
    "directory.css/",
    "fonts/open-sans.css",
    "fonts%2fopen-sans.css",
    ".",
    "%2e",
    "",
    "workshop-dashboard.css%00.png",
    "%ff",
    "%",
  ]) {
    const answer = await tuner.ask(`/static/theme/${path}`);
    assert.equal(answer.status, 404, path);
    assert.ok(!answer.text.includes("outside"), path);
  }
});

test("a Theme given by a symbolic link to its directory is served", async (t) => {
  const parent = await temporaryDirectory(t, { "theme/workshop-dashboard.css": "/* here */" });
  await symlink("theme", join(parent, "link"));
  const tuner = await openTuner(t, join(parent, "link"));
  assert.equal((await tuner.ask("/static/theme/workshop-dashboard.css")).text, "/* here */");
});

test("a request it can't read is answered, and leaves it running", async (t) => {
  const tuner = await openTuner(t, await temporaryDirectory(t, {}));
  assert.equal((await tuner.ask("//")).status, 404);
  assert.equal((await tuner.ask("/")).status, 200);
});

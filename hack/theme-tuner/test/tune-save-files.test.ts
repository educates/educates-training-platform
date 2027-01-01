import assert from "node:assert/strict";
import { chmod, link, lstat, mkdir, readFile, readlink, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { temporaryDirectory } from "./command-line.ts";
import { askForDiff, confirm, diffOf, filesIn, post, save, saveTo } from "./saving.ts";
import { openTuner } from "./tuner.ts";

const accent = "--educates-color-accent";
const dashboard = "workshop-dashboard.css";
const instructions = "workshop-instructions.css";
const portal = "training-portal.css";
const sheet = `:root {\n  ${accent}: #a0522d;\n}\n`;
const files = { [dashboard]: sheet, [instructions]: sheet, [portal]: sheet, "workshop-dashboard.html": "<p>Hello</p>\n" };
const saved = `:root {\n  ${accent}: #2f4f4f;\n  --bs-primary-rgb: 47, 79, 79;\n}\n`;
const changes = { tokens: { [accent]: { light: "#2f4f4f" } } };

async function open(t: TestContext, contents: Record<string, string> = files) {
  const directory = await temporaryDirectory(t, contents);
  return { directory, tuner: await openTuner(t, directory) };
}

const isRoot = process.getuid?.() === 0 && "an administrator can write to every file";

test("a save is refused when a file changed since its diff, and a new diff has both changes", async (t) => {
  const { directory, tuner } = await open(t);
  const diff = await diffOf(tuner, changes);
  // The last file to be written, so that nothing was written before it.
  const edited = `/* Mine. */\n${sheet}`;
  await writeFile(join(directory, portal), edited);
  const answer = await confirm(tuner, diff);
  assert.equal(answer.status, 409);
  assert.match(answer.text, /training-portal\.css has changed.*Nothing was written/);
  assert.deepEqual(await filesIn(directory), { ...files, [portal]: edited });
  const { after } = await saveTo(tuner, directory, changes);
  assert.equal(after[portal], `/* Mine. */\n${saved}`);
  assert.equal(after[dashboard], saved);
});

test("a save is refused when a file it would write is gone since its diff, or is there since", async (t) => {
  const { directory, tuner } = await open(t);
  const diff = await diffOf(tuner, changes);
  await rm(join(directory, portal));
  assert.equal((await confirm(tuner, diff)).status, 409);
  const { [portal]: _, ...rest } = files;
  assert.deepEqual(await filesIn(directory), rest);

  const another = await diffOf(tuner, changes);
  await writeFile(join(directory, portal), "/* Here now. */\n");
  assert.equal((await confirm(tuner, another)).status, 409);
  assert.deepEqual(await filesIn(directory), { ...rest, [portal]: "/* Here now. */\n" });
});

test("a save is refused when a stylesheet which the Theme's own import changed since its diff", async (t) => {
  const { directory, tuner } = await open(t, {
    ...files,
    [dashboard]: `@import url("tokens.css");\n${sheet}`,
    "tokens.css": ":root { --mine: 1px; }\n",
  });
  const diff = await diffOf(tuner, changes);
  await writeFile(join(directory, "tokens.css"), `[data-bs-theme="dark"] { ${accent}: teal; }\n`);
  const answer = await confirm(tuner, diff);
  assert.equal(answer.status, 409);
  assert.match(answer.text, /tokens\.css/);
  assert.equal(await readFile(join(directory, instructions), "utf8"), sheet);
});

test("a diff can be saved once, and only the last one that was shown", async (t) => {
  const { directory, tuner } = await open(t);
  const first = await diffOf(tuner, changes);
  const last = await diffOf(tuner, { tokens: { [accent]: { light: "#112233" } } });
  assert.equal((await confirm(tuner, first)).status, 409);
  assert.equal((await post(tuner, "/api/save", { id: "another" })).status, 409);
  assert.deepEqual(await filesIn(directory), files);
  const [one, two] = await Promise.all([confirm(tuner, last), confirm(tuner, last)]);
  assert.deepEqual([one.status, two.status].sort(), [200, 409]);
  assert.match(await readFile(join(directory, portal), "utf8"), /#112233/);
});

test("it says which files it wrote, and writes those alone", async (t) => {
  const { directory, tuner } = await open(t);
  const times = async () => (await stat(join(directory, portal))).mtimeMs;
  const before = await times();
  const diff = await diffOf(tuner, { tokens: { "--educates-code-background": { light: "#fffbe6" } } });
  assert.deepEqual(diff.files.map(({ file }) => file), [dashboard, instructions]);
  const answer = await confirm(tuner, diff);
  assert.deepEqual(JSON.parse(answer.text), { written: [dashboard, instructions], followUps: [] });
  assert.equal(await times(), before);
  assert.deepEqual(Object.keys(await filesIn(directory)), Object.keys(files).sort());
});

test("a file keeps its permissions", async (t) => {
  const { directory, tuner } = await open(t);
  await chmod(join(directory, dashboard), 0o640);
  await chmod(join(directory, instructions), 0o604);
  await saveTo(tuner, directory, changes);
  assert.equal((await stat(join(directory, dashboard))).mode & 0o7777, 0o640);
  assert.equal((await stat(join(directory, instructions))).mode & 0o7777, 0o604);
});

test("a file is replaced, so that who has it open or linked keeps the one before", async (t) => {
  const { directory, tuner } = await open(t);
  const elsewhere = await temporaryDirectory(t, {});
  await link(join(directory, dashboard), join(elsewhere, "copy.css"));
  await saveTo(tuner, directory, changes);
  assert.equal(await readFile(join(elsewhere, "copy.css"), "utf8"), sheet);
});

test("a read-only file is left as it is, and so are the others", { skip: isRoot }, async (t) => {
  const { directory, tuner } = await open(t);
  await chmod(join(directory, portal), 0o444);
  const answer = await confirm(tuner, await diffOf(tuner, changes));
  assert.equal(answer.status, 409);
  assert.match(answer.text, /training-portal\.css is read-only\. Nothing was written/);
  assert.deepEqual(await filesIn(directory), files);
});

test("a directory which can't be written to is left as it is", { skip: isRoot }, async (t) => {
  const { directory, tuner } = await open(t);
  const diff = await diffOf(tuner, changes);
  await chmod(directory, 0o555);
  const answer = await confirm(tuner, diff).finally(() => chmod(directory, 0o755));
  assert.equal(answer.status, 409);
  assert.match(answer.text, /Nothing was written/);
  assert.deepEqual(await filesIn(directory), files);
});

test("a stylesheet which is a symbolic link is named, and what it leads to is left alone", async (t) => {
  const elsewhere = await temporaryDirectory(t, { "shared.css": sheet });
  const { [portal]: _, ...rest } = files;
  const { directory, tuner } = await open(t, rest);
  for (const target of [join(elsewhere, "shared.css"), dashboard, "nowhere.css"]) {
    await symlink(target, join(directory, portal));
    const answer = await askForDiff(tuner, changes);
    assert.equal(answer.status, 409, answer.text);
    assert.match(answer.text, /training-portal\.css isn't a regular file/);
    assert.equal(await readlink(join(directory, portal)), target);
    await rm(join(directory, portal));
  }
  assert.equal(await readFile(join(elsewhere, "shared.css"), "utf8"), sheet);
  assert.deepEqual(await filesIn(directory), rest);
});

test("a stylesheet which became a symbolic link since the diff isn't written through", async (t) => {
  const { directory, tuner } = await open(t);
  const elsewhere = await temporaryDirectory(t, {});
  const diff = await diffOf(tuner, changes);
  await rename(join(directory, portal), join(elsewhere, portal));
  await symlink(join(elsewhere, portal), join(directory, portal));
  assert.equal((await confirm(tuner, diff)).status, 409);
  assert.equal(await readFile(join(elsewhere, portal), "utf8"), sheet);
  assert.ok((await lstat(join(directory, portal))).isSymbolicLink());
  assert.equal(await readFile(join(directory, dashboard), "utf8"), sheet);
});

test("a Theme's directory which became a symbolic link since the diff isn't written through", async (t) => {
  // What it leads to can hold the same stylesheets, or none where none are read.
  for (const contents of [files, {}]) {
    const { directory: around, tuner } = await openWithin(t, contents);
    const diff = await diffOf(tuner, changes);
    await rename(join(around, "theme"), join(around, "moved"));
    await symlink(join(around, "copy"), join(around, "theme"));
    const answer = await confirm(tuner, diff);
    assert.equal(answer.status, 409, answer.text);
    assert.match(answer.text, /directory.*Nothing was written/);
    for (const name of ["copy", "moved"]) assert.deepEqual(await filesIn(join(around, name)), contents, name);
  }
});

// Opens a Theme which is in a directory with a copy of it.
async function openWithin(t: TestContext, contents: Record<string, string>) {
  const directory = await temporaryDirectory(t, {});
  for (const name of ["theme", "copy"]) {
    await mkdir(join(directory, name));
    for (const [file, css] of Object.entries(contents)) await writeFile(join(directory, name, file), css);
  }
  return { directory, tuner: await openTuner(t, join(directory, "theme")) };
}

test("a directory in the place of a stylesheet is named", async (t) => {
  const { [portal]: _, ...rest } = files;
  const { directory, tuner } = await open(t, rest);
  await mkdir(join(directory, portal));
  const answer = await askForDiff(tuner, changes);
  assert.equal(answer.status, 409);
  assert.match(answer.text, /training-portal\.css isn't a regular file/);
});

test("a stylesheet whose name differs in case alone isn't written over", async (t) => {
  const { [portal]: _, ...rest } = files;
  const { directory, tuner } = await open(t, { ...rest, "Training-Portal.css": "/* Mine. */\n" });
  const answer = await askForDiff(tuner, changes);
  assert.equal(answer.status, 409);
  assert.match(answer.text, /Training-Portal\.css/);
  assert.equal(await readFile(join(directory, "Training-Portal.css"), "utf8"), "/* Mine. */\n");
});

test("changes which the files have already need no write", async (t) => {
  const { diff, before, after } = await save(t, { ...files, [dashboard]: saved, [instructions]: saved, [portal]: saved }, changes);
  assert.deepEqual(diff.files, []);
  assert.deepEqual(after, before);
});

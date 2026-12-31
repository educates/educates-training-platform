import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { temporaryDirectory } from "./command-line.ts";
import { askForDiff, confirm, diffOf, filesIn, post } from "./saving.ts";
import { openTuner } from "./tuner.ts";

const accent = "--educates-color-accent";
const files = {
  "workshop-dashboard.css": `:root {\n  ${accent}: #a0522d;\n}\n`,
  "workshop-instructions.css": `:root {\n  ${accent}: #a0522d;\n}\n`,
  "training-portal.css": `:root {\n  ${accent}: #a0522d;\n}\n`,
};
const changes = { tokens: { [accent]: { light: "#2f4f4f" } } };

async function open(t: TestContext) {
  const directory = await temporaryDirectory(t, files);
  return { directory, tuner: await openTuner(t, directory) };
}

for (const [what, value] of [
  ["a semicolon", "#0a7a5a;"],
  ["a declaration after it", "red; --educates-color-header: red"],
  ["the end of its rule", "red } .card { color: red"],
  ["a brace alone", "}"],
  ["a comment", "red /* mine */"],
  ["a comment without its end", "red /*"],
  ["a string without its end", '"Open Sans'],
  ["a string whose end is escaped", '"Open Sans\\"'],
  ["a bracket without its end", "rgb(1, 2, 3"],
  ["an address without its end", "url(a.png"],
  ["a bracket which closes none", "rgb(1, 2, 3))"],
  ["brackets which cross", "rgb([1, 2, 3)]"],
  ["a new line", "red\nblue"],
  ["a carriage return", "red\rblue"],
  ["an escape of what follows it", "red\\"],
  ["!important", "red !important"],
  ["half a comment after a string", '"a" /* b'],
  ["nothing", ""],
  ["white space alone", "  "],
  ["a null character", "red\0"],
  ["half a character", "\ud83d"],
]) {
  test(`a value with ${what} is refused before there is a diff`, async (t) => {
    const { directory, tuner } = await open(t);
    for (const mode of ["light", "dark"]) {
      const answer = await askForDiff(tuner, { tokens: { [accent]: { [mode]: value } } });
      assert.equal(answer.status, 400, answer.text);
      assert.ok(answer.text.includes(accent), answer.text);
    }
    assert.deepEqual(await filesIn(directory), files);
  });
}

test("a value which holds such characters in a string, or matched brackets, is taken", async (t) => {
  const { tuner } = await open(t);
  for (const value of ['"A; } /* font */", sans-serif', "'It\\'s', serif", "Ünica, serif"]) {
    const { files } = await diffOf(tuner, { tokens: { "--educates-font-sans": { light: value } } });
    assert.ok(files[0].diff.includes(`+  --educates-font-sans: ${value};`), files[0].diff);
  }
  const mix = "color-mix(in srgb, var(--educates-color-header) 20%, rgb(0 0 0 / 0.5))";
  assert.ok((await diffOf(tuner, { tokens: { [accent]: { light: mix } } })).files[0].diff.includes(mix));
});

test("a colour token is only given a value which can be a colour", async (t) => {
  const { directory, tuner } = await open(t);
  const ask = (name: string, value: string) => askForDiff(tuner, { tokens: { [name]: { dark: value } } });
  for (const value of [
    "#4985ff#9dbcff", "#4985ff #9dbcff", "red, blue", "#12345", "#ggg", "4985ff", "blurple", "none", "14px", '"red"', "(red)",
    "url(a.png)", "linear-gradient(red, blue)", "calc(1px + 2px)", "rgb(1 2)", "rgb(1, 2, 3%)", "rgb(1 2 3, 0.5)", "rgb()",
    "hsl(120, 50, 40)", "hwb(120, 10%, 20%)", "lab(40deg 1 2)", "color(srgb 1 0)", "color(1 0 0)", "color(mine 1 0 0)",
    "color-mix(in srgb red, blue)", "color-mix(in srgb, red 120%, blue)", "color-mix(in mine, red, blue)",
    "color-mix(in srgb, red, blurple)", "light-dark(red)", "rgb(from blurple r g b)",
  ]) {
    for (const name of [accent, "--educates-terminal-red"]) {
      const answer = await ask(name, value);
      assert.equal(answer.status, 400, `${value}: ${answer.text}`);
      assert.match(answer.text, new RegExp(`the value of ${name}, since it (isn't a colour|is more than one value)`));
    }
  }
  assert.deepEqual(await filesIn(directory), files);

  // Those the tool can't read itself are colours all the same.
  for (const value of [
    "#abc", "#ABCD", "#a0522d", "#a0522d80", "RebeccaPurple", "transparent", "currentColor", "CanvasText", "initial",
    "rgb(1 2 3)", "rgb(1, 2, 3, 50%)", "rgba(1 2 3 / none)", "RGB(+1 -2.5 1e2)", "hsl(0.5turn 50% 40%)", "hsl(120, 50%, 40%)",
    "hwb(120 10% 20%)", "lab(40% 56.6 39)", "lch(40 50 120deg)", "oklab(0.4 0.1 0.1 / 0.5)", "oklch(40% none 120)",
    "color(display-p3 100% 0 0 / 0.5)", "color(xyz-d50 1 0 0)", "rgb(calc(1 + 2) max(1, 2) 3)", "light-dark(red, #fff)",
    "color-mix(in srgb, red, blue)", "color-mix(in oklch longer hue, red 20%, 30% blue)", "contrast-color(red)",
    "color-mix(in lab, color-mix(in srgb, red, blue) calc(10% + 2%), oklch(40% 0.1 120))", "rgb(from red r calc(g + 1) b / alpha)",
    "color(from red srgb r g b)", "var(--mine)", "var(--mine, red)", "rgb(var(--bs-primary-rgb))", "env(mine, red)",
    "color-mix(in srgb, var(--educates-color-accent) 20%, black)", "r\\65 d",
  ]) {
    const answer = await ask(accent, value);
    assert.equal(answer.status, 200, `${value}: ${answer.text}`);
  }
  // A token which holds something else is given anything.
  assert.equal((await ask("--educates-radius-card", "4px 8px")).status, 200);
});

test("a request to save which isn't of the form the page sends is refused", async (t) => {
  const { directory, tuner } = await open(t);
  for (const body of [
    null,
    [],
    "changes",
    {},
    { tokens: [] },
    { tokens: { [accent]: "red" } },
    { tokens: { [accent]: { light: 1 } } },
    { tokens: { [accent]: { print: "red" } } },
    { tokens: {}, modes: "light" },
    { tokens: {}, modes: [] },
    { tokens: {}, modes: ["light", "sepia"] },
    { tokens: {}, modes: ["light", "light"] },
    { tokens: {}, file: "../workshop-dashboard.css" },
  ]) {
    const answer = await post(tuner, "/api/diff", body);
    assert.equal(answer.status, 400, JSON.stringify(body));
  }
  for (const body of [null, {}, { id: 1 }, { id: ["1"] }]) {
    assert.equal((await post(tuner, "/api/save", body)).status, 400, JSON.stringify(body));
  }
  const headers = { "content-type": "application/json" };
  assert.equal((await tuner.ask("/api/diff", { method: "POST", headers, body: "{" })).status, 400);
  assert.equal((await tuner.ask("/api/diff", { method: "POST", headers })).status, 400);
  const tooLong = JSON.stringify({ tokens: { [accent]: { light: " ".repeat(2 ** 21) } } });
  assert.equal((await tuner.ask("/api/diff", { method: "POST", headers, body: tooLong })).status, 413);
  assert.deepEqual(await filesIn(directory), files);
});

test("a property which isn't a theme token is named, and not saved", async (t) => {
  const { tuner } = await open(t);
  for (const name of ["--educates-color-acent", "--bs-primary-rgb", "--educates-color-modes", "__proto__"]) {
    const body = `{"tokens": {${JSON.stringify(name)}: {"light": "red"}}}`;
    const headers = { "content-type": "application/json" };
    const answer = await tuner.ask("/api/diff", { method: "POST", headers, body });
    assert.equal(answer.status, 409, answer.text);
    assert.ok(answer.text.includes(name), answer.text);
  }
});

test("nothing but the tuner's own page can have it save", async (t) => {
  const { directory, tuner } = await open(t);
  const { id } = await diffOf(tuner, changes);
  const json = { "content-type": "application/json" };
  const { port } = new URL(tuner.address);
  for (const headers of [
    { ...json, origin: "https://www.example.com" },
    { ...json, origin: "null" },
    { ...json, host: `tuner.example.com:${port}` },
    { ...json, "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" },
  ]) {
    for (const [path, body] of [["/api/diff", { tokens: {} }], ["/api/save", { id }]] as const) {
      const answer = await tuner.ask(path, { method: "POST", headers, body: JSON.stringify(body) });
      assert.equal(answer.status, 403, JSON.stringify(headers));
    }
  }
  // A form of another web site can send these, and no JSON.
  for (const type of ["text/plain", "application/x-www-form-urlencoded", undefined]) {
    const headers: Record<string, string> = {
      ...(type && { "content-type": type }),
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    };
    const answer = await tuner.ask("/api/save", { method: "POST", headers, body: JSON.stringify({ id }) });
    assert.equal(answer.status, 415, type);
  }
  assert.deepEqual(await filesIn(directory), files);
  assert.equal((await confirm(tuner, { id, files: [], notes: [] })).status, 200);
});

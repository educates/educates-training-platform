import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { temporaryDirectory } from "./command-line.ts";
import { askForDiff, confirm, diffOf, save, type Changes } from "./saving.ts";
import { openTuner } from "./tuner.ts";

const dashboard = "workshop-dashboard.css";
const red = "--educates-terminal-red";
// Educates' own dark value of it. There is no light one.
const ownDark = "#e66b62";
const light = (value: string | null): Changes => ({ tokens: { [red]: { light: value } } });
const dark = (value: string | null): Changes => ({ tokens: { [red]: { dark: value } } });

// What a save makes of a dashboard's stylesheet, which is the only one with
// terminals.
async function saved(t: TestContext, before: string, changes: Changes): Promise<string> {
  const { after } = await save(t, { [dashboard]: before }, changes);
  assert.deepEqual(Object.keys(after), [dashboard]);
  return after[dashboard];
}

// A stylesheet before a save of `changes` and after it.
const cases: Record<string, { before: string; changes: Changes; after: string }> = {
  "a value alone is changed, whatever is around it and in its declaration": {
    before: `/* ${red}: teal; */\n:root{ ${red} /* the */ : /* brand */ teal /* was navy */ ; }\n.a::after { content: "${red}: teal;"; }\n`,
    changes: light("#dc322f"),
    after: `/* ${red}: teal; */\n:root{ ${red} /* the */ : /* brand */ #dc322f /* was navy */ ; }\n.a::after { content: "${red}: teal;"; }\n`,
  },
  "a value with a comment in it is replaced whole": {
    before: `:root { ${red}: rgb(1, /* green */ 2, 3); }\n`,
    changes: light("#dc322f"),
    after: `:root { ${red}: #dc322f; }\n`,
  },
  "line ends of CRLF are kept, and added": {
    before: `:root {\r\n  --educates-color-modes: light dark;\r\n}\r\n.card { color: red; }\r\n`,
    changes: light("#dc322f"),
    after: `:root {\r\n  --educates-color-modes: light dark;\r\n  ${red}: #dc322f;\r\n}\r\n\r\n[data-bs-theme="dark"] {\r\n  ${red}: ${ownDark};\r\n}\r\n\r\n.card { color: red; }\r\n`,
  },
  "a file without a new line at its end is written as it was": {
    before: `:root {\n  ${red}: teal\n}`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f\n}`,
  },
  "a last declaration without its semicolon is given one when another follows": {
    before: `:root {\n  --mine: 1px /* one */\n}`,
    changes: light("#dc322f"),
    after: `:root {\n  --mine: 1px; /* one */\n  ${red}: #dc322f\n}`,
  },
  "a byte order mark stays first": {
    before: `\ufeff.card { color: red; }\n`,
    changes: light("#dc322f"),
    after: `\ufeff:root {\n  ${red}: #dc322f;\n}\n\n.card { color: red; }\n`,
  },
  "a value in a minified file is changed in place": {
    before: `:root{--a:1px;${red}:teal;--b:2px}.card{color:red}`,
    changes: light("#dc322f"),
    after: `:root{--a:1px;${red}:#dc322f;--b:2px}.card{color:red}`,
  },
  "a value is added to a minified file as those beside it are": {
    before: `:root{--a:1px;--b:2px}.card{color:red}`,
    changes: light("#dc322f"),
    after: `:root{--a:1px;--b:2px;${red}:#dc322f}.card{color:red}`,
  },
  "a value is taken out of a minified file alone": {
    before: `:root{--a:1px;${red}:teal;--b:2px}.card{color:red}`,
    changes: light(null),
    after: `:root{--a:1px;--b:2px}.card{color:red}`,
  },
  "a rule for a mode is added to a minified file": {
    before: `:root{--educates-color-modes:light dark;${red}:teal}.card{color:red}`,
    changes: dark("#dc322f"),
    after: `:root{--educates-color-modes:light dark;${red}:teal}\n\n[data-bs-theme="dark"] {\n  ${red}: #dc322f;\n}\n\n.card{color:red}`,
  },
  "an important value stays important": {
    before: `:root {\n  ${red}: teal ! important;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f ! important;\n}\n`,
  },
  "a dark value is made important beside a light one which is": {
    before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal !important;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n`,
    changes: dark("#dc322f"),
    after: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal !important;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: #dc322f !important;\n}\n`,
  },
  "Educates' own dark value is made important beside such a light one": {
    before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal !important;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  --educates-color-modes: light dark;\n  ${red}: #dc322f !important;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: ${ownDark} !important;\n}\n`,
  },
  "of a token given twice in a rule, the one that counts is changed": {
    before: `:root {\n  ${red}: teal;\n  ${red}: navy;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: teal;\n  ${red}: #dc322f;\n}\n`,
  },
  "of a token given twice, an important one counts": {
    before: `:root {\n  ${red}: teal !important;\n  ${red}: navy;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f !important;\n  ${red}: navy;\n}\n`,
  },
  "of a token given in two rules, the one that counts is changed": {
    before: `:root {\n  ${red}: teal;\n}\n\n:root {\n  ${red}: navy;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: teal;\n}\n\n:root {\n  ${red}: #dc322f;\n}\n`,
  },
  "a token given twice is taken out of both places": {
    before: `:root {\n  ${red}: teal; ${red}: olive;\n  --mine: 1px;\n}\n\n:root { ${red}: navy; }\n`,
    changes: light(null),
    after: `:root {\n  --mine: 1px;\n}\n\n:root { }\n`,
  },
  "a comment beside a value which is taken out stays": {
    before: `:root {\n  /* Errors. */\n  ${red}: teal; /* Not #f00. */\n  --mine: 1px;\n}\n`,
    changes: light(null),
    after: `:root {\n  /* Errors. */\n  /* Not #f00. */\n  --mine: 1px;\n}\n`,
  },
  "a rule for :root and another selector is changed where it has the token": {
    before: `:root, .preview {\n  ${red}: teal;\n}\n`,
    changes: light("#dc322f"),
    after: `:root, .preview {\n  ${red}: #dc322f;\n}\n`,
  },
  "a new value isn't added to a rule for :root and another selector": {
    before: `:root, .preview {\n  --mine: 1px;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f;\n}\n\n:root, .preview {\n  --mine: 1px;\n}\n`,
  },
  "a rule for :root and light mode is one for light mode": {
    before: `:root,\n[data-bs-theme=light] {\n    --mine: 1px;\n}\n`,
    changes: light("#dc322f"),
    after: `:root,\n[data-bs-theme=light] {\n    --mine: 1px;\n    ${red}: #dc322f;\n}\n`,
  },
  "a rule for both modes is split when dark mode is given another value": {
    before: `:root, [data-bs-theme="dark"] {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n`,
    changes: { tokens: { [red]: { light: "#dc322f", dark: "#ff8080" } } },
    after: `:root, [data-bs-theme="dark"] {\n  --educates-color-modes: light dark;\n  ${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: #ff8080;\n}\n`,
  },
  "a dark value is written after a later light one": {
    before: `[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n\n:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n`,
    changes: dark("#dc322f"),
    after: `[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n\n:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: #dc322f;\n}\n`,
  },
  "a light value doesn't take the place of an earlier dark one": {
    before: `[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n\n:root {\n  --educates-color-modes: light dark;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n\n:root {\n  --educates-color-modes: light dark;\n}\n`,
  },
  "a dark value nested in the rule for :root is changed there": {
    before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n\n  &[data-bs-theme="dark"] {\n    ${red}: navy;\n  }\n}\n`,
    changes: { tokens: { [red]: { light: "#dc322f", dark: "#ff8080" } } },
    after: `:root {\n  --educates-color-modes: light dark;\n  ${red}: #dc322f;\n\n  &[data-bs-theme="dark"] {\n    ${red}: #ff8080;\n  }\n}\n`,
  },
  "a dark value outweighs that of a rule for light mode which names dark mode too": {
    before: `:root, :root[data-bs-theme="dark"] {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n`,
    changes: dark("#dc322f"),
    after: `:root, :root[data-bs-theme="dark"] {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n\n:root[data-bs-theme="dark"] {\n  ${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n`,
  },
  "a value set at some times alone is left as it is": {
    before: `:root {\n  --mine: 1px;\n}\n\n@media print {\n  :root {\n    ${red}: black;\n  }\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  --mine: 1px;\n  ${red}: #dc322f;\n}\n\n@media print {\n  :root {\n    ${red}: black;\n  }\n}\n`,
  },
  "a new rule goes after the imports, and before what they can't follow": {
    before: `@charset "utf-8";\n@import url("https://fonts.example.com/a.css"); /* Ours. */\n@import url("https://fonts.example.com/b.css") print;\n\n/* Cards. */\n.card { color: red; }\n`,
    changes: light("#dc322f"),
    after: `@charset "utf-8";\n@import url("https://fonts.example.com/a.css"); /* Ours. */\n@import url("https://fonts.example.com/b.css") print;\n\n:root {\n  ${red}: #dc322f;\n}\n\n/* Cards. */\n.card { color: red; }\n`,
  },
  "a new rule goes after an import which ends the file without its semicolon": {
    before: `@import url("https://fonts.example.com/a.css")`,
    changes: light("#dc322f"),
    after: `@import url("https://fonts.example.com/a.css");\n\n:root {\n  ${red}: #dc322f;\n}\n`,
  },
  "a new rule goes after a namespace, which has to come before every rule": {
    before: `@namespace svg url(http://www.w3.org/2000/svg);\nsvg|a { color: red; }\n`,
    changes: light("#dc322f"),
    after: `@namespace svg url(http://www.w3.org/2000/svg);\n\n:root {\n  ${red}: #dc322f;\n}\n\nsvg|a { color: red; }\n`,
  },
  "a new rule goes after the comment on the file as a whole": {
    before: `/* The theme of our\n   dashboard. */\n\n.card { color: red; }\n`,
    changes: light("#dc322f"),
    after: `/* The theme of our\n   dashboard. */\n\n:root {\n  ${red}: #dc322f;\n}\n\n.card { color: red; }\n`,
  },
  "an empty rule is filled": {
    before: `:root {\n}\n\n[data-bs-theme="dark"] {}\n`,
    changes: { tokens: { [red]: { light: "#dc322f", dark: "#ff8080" } } },
    after: `:root {\n  ${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] { ${red}: #ff8080; }\n`,
  },
  "an empty file is given the rules": {
    before: "",
    changes: { tokens: { [red]: { light: "#dc322f", dark: "#ff8080" } } },
    after: `:root {\n  ${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: #ff8080;\n}\n`,
  },
  "a comment ends where it first does, whatever comes later": {
    before: `:root { --educates-color-modes: light dark; } /* Page. */ .a { color: blue; }\n.card, /* Cards. */\n.panel { color: red; }\n`,
    changes: light("#dc322f"),
    after: `:root { --educates-color-modes: light dark; ${red}: #dc322f; }\n\n[data-bs-theme="dark"] {\n  ${red}: ${ownDark};\n}\n\n /* Page. */ .a { color: blue; }\n.card, /* Cards. */\n.panel { color: red; }\n`,
  },
  "a string can go on over a line end of CRLF": {
    before: `:root {\r\n  --educates-color-modes: light dark;\r\n  --mine: "a \\\r\n} c";\r\n}\r\n`,
    changes: light("#dc322f"),
    after: `:root {\r\n  --educates-color-modes: light dark;\r\n  --mine: "a \\\r\n} c";\r\n  ${red}: #dc322f;\r\n}\r\n\r\n[data-bs-theme="dark"] {\r\n  ${red}: ${ownDark};\r\n}\r\n`,
  },
  "tabs are kept, and added": {
    before: `:root {\n\t--educates-color-modes: light dark;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n\t--educates-color-modes: light dark;\n\t${red}: #dc322f;\n}\n\n[data-bs-theme="dark"] {\n\t${red}: ${ownDark};\n}\n`,
  },
  "a dark value which web browsers ignore is replaced, since the light one would show": {
    before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n[data-bs-theme="dark"] {\n  ${red}: navy !import;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  --educates-color-modes: light dark;\n  ${red}: #dc322f;\n}\n[data-bs-theme="dark"] {\n  ${red}: ${ownDark};\n}\n`,
  },
  "a value isn't saved in a rule which web browsers ignore for a stray brace": {
    before: `}.card, :root {\n  ${red}: teal;\n}\n`,
    changes: light("#dc322f"),
    after: `:root {\n  ${red}: #dc322f;\n}\n\n}.card, :root {\n  ${red}: teal;\n}\n`,
  },
  "a stylesheet whose last rule has no end is changed where the value stands": {
    before: `:root { ${red}: teal`,
    changes: light("#dc322f"),
    after: `:root { ${red}: #dc322f`,
  },
};

for (const [name, { before, changes, after }] of Object.entries(cases)) {
  test(name, async (t) => assert.equal(await saved(t, before, changes), after));
}

test("bytes which aren't UTF-8 are kept", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const file = join(directory, dashboard);
  const around = [Buffer.from([0x2f, 0x2a, 0xe9, 0xff, 0x2a, 0x2f, 0x0a]), Buffer.from([0x2f, 0x2a, 0xc3, 0x2a, 0x2f])];
  const sheet = (value: string) => Buffer.concat([around[0], Buffer.from(`:root { ${red}: ${value}; }`), around[1]]);
  await writeFile(file, sheet("teal"));
  const tuner = await openTuner(t, directory);
  assert.equal((await confirm(tuner, await diffOf(tuner, light("#dc322f")))).status, 200);
  assert.deepEqual(await readFile(file), sheet("#dc322f"));
});

// Stylesheets which end in the middle of something, where a dark value could be
// written but wouldn't show.
const unclosed: Record<string, { before: string; changes: Changes }> = {
  "after a rule": { before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n`, changes: light("#dc322f") },
  "with the rule for dark mode before it": {
    before: `[data-bs-theme="dark"] {\n  --mine: 1px;\n}\n:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n`,
    changes: dark("#dc322f"),
  },
  "with that very value in the rule for dark mode before it": {
    before: `[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n`,
    changes: dark("navy"),
  },
  "in the middle of a name": {
    before: `[data-bs-theme="dark"] {\n  --mine: 1px;\n}\n:root {\n  --educates-color-modes: light dark;\n  --educates-terminal-backgrou`,
    changes: { tokens: { [red]: { light: "teal", dark: "#dc322f" } } },
  },
  "in the middle of the dark value itself, beside an important light one": {
    before: `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal !important;\n}\n[data-bs-theme="dark"] {\n  ${red}: rgb(10, 20, 30`,
    changes: light("#dc322f"),
  },
};

for (const [name, { before, changes }] of Object.entries(unclosed)) {
  test(`a dark value which can't show, as the stylesheet has no end, is refused: ${name}`, async (t) => {
    const directory = await temporaryDirectory(t, { [dashboard]: before });
    const answer = await askForDiff(await openTuner(t, directory), changes);
    assert.equal(answer.status, 409, answer.text);
    assert.match(answer.text, /workshop-dashboard\.css.*has no end/);
    assert.equal(await readFile(join(directory, dashboard), "utf8"), before);
  });
}

test("a stylesheet in UTF-16 is refused", async (t) => {
  const directory = await temporaryDirectory(t, { [dashboard]: Buffer.from(`\ufeff:root { ${red}: teal; }\n`, "utf16le") });
  const answer = await askForDiff(await openTuner(t, directory), light("#dc322f"));
  assert.equal(answer.status, 409);
  assert.match(answer.text, /UTF-16/);
});

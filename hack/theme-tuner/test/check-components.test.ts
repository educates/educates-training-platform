import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { temporaryCheckout, temporaryDirectory, themeTuner } from "./command-line.ts";

test("the component map agrees with the theme tokens of the repository", async () => {
  const run = await themeTuner("check-components");
  assert.equal(run.stderr, "");
  assert.equal(run.stdout, "The component map agrees with the theme tokens.\n");
  assert.equal(run.code, 0);
});

test("a token no component has is named, with each place a stylesheet declares it", async (t) => {
  const checkout = await temporaryCheckout(t, {
    dashboard: (css) => `:root { --educates-tab-ink: #123; }\n${css}`,
    portal: (css) => `\n[data-bs-theme="dark"] { --educates-tab-ink: #fff; }\n${css}`,
  });
  const run = await themeTuner("check-components", "--checkout", checkout);
  assert.equal(run.code, 1);
  const [dashboard, portal, summary, ...rest] = run.stdout.trimEnd().split("\n");
  assert.match(dashboard, /^workshop-images\/\S+\/styles\/educates\.css:1: --educates-tab-ink belongs to no component\b/);
  assert.match(portal, /^training-portal\/\S+\/project\.css:2: --educates-tab-ink belongs to no component\b/);
  assert.equal(summary, "2 mistakes found.");
  assert.deepEqual(rest, []);
});

test("a terminal token which only the dashboard's source names needs a component too", async (t) => {
  const checkout = await temporaryCheckout(t, {
    terminalTokens: (source) =>
      source.replace(
        '["red", "--educates-terminal-red"],',
        '["red", "--educates-terminal-red"],\n    ["selectionForeground", "--educates-terminal-selection-foreground"],',
      ),
  });
  const run = await themeTuner("check-components", "--checkout", checkout);
  assert.equal(run.code, 1);
  assert.match(run.stdout, /^\S+\/terminal-theme\.ts: --educates-terminal-selection-foreground belongs to no component\b/);
  assert.match(run.stdout, /^1 mistake found\.$/m);
});

test("a component with a token which doesn't exist is named", async (t) => {
  const renamed = (css: string) => css.replaceAll("--educates-code-ink", "--educates-code-text");
  const checkout = await temporaryCheckout(t, { instructions: renamed });
  const run = await themeTuner("check-components", "--checkout", checkout);
  assert.equal(run.code, 1);
  assert.match(run.stdout, /--educates-code-text belongs to no component\b/);
  assert.match(run.stdout, /^\S*components\.ts: Inline code has --educates-code-ink, which isn't a theme token$/m);
  assert.match(run.stdout, /^2 mistakes found\.$/m);
});

test("the declaration of the colour modes needs no component", async (t) => {
  const declared = (css: string) => `:root { --educates-color-modes: light dark; }\n${css}`;
  const checkout = await temporaryCheckout(t, { dashboard: declared, instructions: declared, portal: declared });
  const run = await themeTuner("check-components", "--checkout", checkout);
  assert.equal(run.code, 0, run.stdout);
});

test("check-components says how it is used, and refuses what it doesn't know", async (t) => {
  const help = await themeTuner("check-components", "--help");
  assert.equal(help.code, 0);
  assert.match(help.stdout, /^Usage: theme-tuner\.ts check-components /m);
  const elsewhere = await temporaryDirectory(t, {});
  for (const args of [["theme"], ["--jsn"], ["--checkout", join(elsewhere, "missing")]]) {
    const run = await themeTuner("check-components", ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /^Usage: theme-tuner\.ts check-components /m);
  }
});

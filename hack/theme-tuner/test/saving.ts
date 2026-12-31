// Saves changes from the tuner to a temporary Theme, as its page does: the diff
// is asked for, and then confirmed.

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { temporaryDirectory, themeTuner } from "./command-line.ts";
import { openTuner, type Answer, type Tuner } from "./tuner.ts";

export interface Changes {
  modes?: string[];
  tokens?: Record<string, { light?: string | null; dark?: string | null }>;
}

export interface Diff {
  id: string;
  files: { file: string; diff: string }[];
  notes: string[];
}

export type Files = Record<string, string>;

export function post(tuner: Tuner, path: string, body: unknown): Promise<Answer> {
  return tuner.ask(path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: tuner.address },
    body: JSON.stringify(body),
  });
}

export const askForDiff = (tuner: Tuner, { modes, tokens = {} }: Changes) =>
  post(tuner, "/api/diff", { ...(modes && { modes }), tokens });

export async function diffOf(tuner: Tuner, changes: Changes): Promise<Diff> {
  const answer = await askForDiff(tuner, changes);
  assert.equal(answer.status, 200, answer.text);
  return JSON.parse(answer.text);
}

export const confirm = (tuner: Tuner, { id }: Diff) => post(tuner, "/api/save", { id });

// The files of a directory, by their names.
export async function filesIn(directory: string): Promise<Files> {
  const names = (await readdir(directory)).sort();
  return Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, await readFile(join(directory, name), "utf8")] as const)),
  );
}

export interface Saved {
  directory: string;
  tuner: Tuner;
  before: Files;
  after: Files;
  diff: Diff;
}

// Opens the tuner on a Theme of `files`, and saves `changes` to it. It checks
// what holds for every save: the diff writes nothing, what is written is the
// diff, and a Theme which passed the check still does.
export async function save(t: TestContext, files: Files, changes: Changes): Promise<Saved> {
  const directory = await temporaryDirectory(t, files);
  return saveTo(await openTuner(t, directory), directory, changes);
}

export async function saveTo(tuner: Tuner, directory: string, changes: Changes): Promise<Saved> {
  const before = await filesIn(directory);
  const passed = (await themeTuner("check", directory)).code === 0;
  const diff = await diffOf(tuner, changes);
  assert.deepEqual(await filesIn(directory), before, "the diff wrote something");
  const answer = await confirm(tuner, diff);
  assert.equal(answer.status, 200, answer.text);
  const after = await filesIn(directory);
  const shown = { ...before };
  for (const { file, diff: text } of diff.files) shown[file] = applied(before[file] ?? "", text);
  assert.deepEqual(after, shown, "what was written isn't the diff");
  if (passed) {
    const check = await themeTuner("check", directory);
    assert.equal(check.code, 0, check.stdout);
  }
  return { directory, tuner, before, after, diff };
}

// What a unified diff makes of a text. It fails where the diff doesn't fit.
export function applied(before: string, diff: string): string {
  const old = before.split(/(?<=\n)/);
  if (old.at(-1) === "") old.pop();
  const made: string[] = [];
  let at = 0;
  const lines = diff.split(/(?<=\n)/).slice(2);
  lines.forEach((line, index) => {
    const start = /^@@ -(\d+)(?:,(\d+))? /.exec(line);
    if (start) {
      const from = Number(start[1]) - (start[2] === "0" ? 0 : 1);
      made.push(...old.slice(at, from));
      at = from;
      return;
    }
    if (line.startsWith("\\")) return;
    const text = lines[index + 1]?.startsWith("\\") ? line.slice(1).replace(/\n$/, "") : line.slice(1);
    if (line[0] !== "+") assert.equal(old[at++], text, "the diff doesn't fit the file");
    if (line[0] !== "-") made.push(text);
  });
  return [...made, ...old.slice(at)].join("");
}

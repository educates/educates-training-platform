// Saving to the Theme's files.

import type { Given, Step } from "../steps.ts";
import { accent, accentTriplet, readThemeFiles, shared, terminal, terminalRed, writeToTheme } from "../theme.ts";
import { control, type TunerPage } from "../tuner-page.ts";
import { areChanges, previewsHave } from "./editing.ts";

export const saving: Step[] = [
  { name: "A save shows a diff, and writes it once it is confirmed", run: save },
  { name: "A save is refused when a file has changed since its diff", run: refuse },
];

const accentWas = `--educates-color-accent: ${shared.light[accent]};`;
const accentIs = "--educates-color-accent: #0a7a5a;";
const redWas = `--educates-terminal-red: ${terminal.dark[terminalRed]};`;
const redIs = "--educates-terminal-red: #ff5566;";

async function save({ tuner, theme }: Given): Promise<void> {
  const before = await readThemeFiles(theme);
  await tuner.select("Primary buttons");
  await tuner.type(control("Value", accent, "light"), "#0a7a5a", "Enter");
  await tuner.select("Terminal");
  await tuner.type(control("Value", terminalRed, "dark"), "#ff5566", "Enter");
  await areChanges(tuner, `${accent}, light: #0a7a5a`, `${terminalRed}, dark: #ff5566`);

  await tuner.click("#save");
  await diffShows(tuner, "workshop-dashboard.css", [accentWas, redWas], [accentIs, redIs]);
  await diffShows(tuner, "workshop-instructions.css", [accentWas], [accentIs]);
  await diffShows(tuner, "training-portal.css", [accentWas], [accentIs]);
  filesAre(await readThemeFiles(theme), before, "while the diff is shown");

  await tuner.click("#saving-write");
  await isSaved(tuner);
  const after = await readThemeFiles(theme);
  // The triplet of the accent is saved with it.
  const saved = (css: string) =>
    css.replace(accentWas, accentIs).replace(shared.light[accentTriplet], "10, 122, 90").replace(redWas, redIs);
  filesAre(after, mapped(before, (name, text) => (name.endsWith(".css") ? saved(text) : text)), "after the save");
  await areChanges(tuner);
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: shared.dark[accent] });
  await tuner.settled();
}

async function refuse({ tuner, theme }: Given): Promise<void> {
  await tuner.select("Primary buttons");
  await tuner.type(control("Value", accent, "light"), "#0a7a5a", "Enter");
  await tuner.click("#save");
  await diffShows(tuner, "workshop-instructions.css", [accentWas], [accentIs]);

  // Someone edits a file in the meantime.
  await writeToTheme(theme, (css, name) => (name === "workshop-instructions.css" ? `/* By hand. */\n${css}` : css));
  const byHand = await readThemeFiles(theme);
  // The web browser reports the server's answer as a failed request.
  tuner.meantProblem(/^failed request: status 409, at \S+\/api\/save$/);
  await tuner.click("#saving-write");
  await tuner.until(
    () => tuner.texts("#saving-problem"),
    ([problem = ""]) => problem.includes("workshop-instructions.css has changed since the diff was made"),
    ([problem = ""]) => `the tuner doesn't refuse to save over a file which has changed, but says: ${problem || "nothing"}`,
  );
  filesAre(await readThemeFiles(theme), byHand, "after the refused save");
  await areChanges(tuner, `${accent}, light: #0a7a5a`);

  // A new diff is of the file as it is now, and can be saved.
  await tuner.click("#saving-again");
  await diffShows(tuner, "workshop-instructions.css", [accentWas], [accentIs]);
  await tuner.click("#saving-write");
  await isSaved(tuner);
  const { "workshop-instructions.css": css } = await readThemeFiles(theme);
  if (!css.startsWith("/* By hand. */\n") || !css.includes(accentIs)) {
    throw new Error("workshop-instructions.css doesn't have both the edit made by hand and the change after a second save");
  }
  // The page loads the previews again once it says that it has saved, and
  // leaving in the middle of that would count as failed requests.
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: shared.dark[accent] });
  await tuner.settled();
}

// Waits until the dialog shows a diff which takes lines out of a file and puts
// others in.
async function diffShows(tuner: TunerPage, file: string, removed: string[], added: string[]): Promise<void> {
  const lines = [...removed.map((line) => `-    ${line}`), ...added.map((line) => `+    ${line}`)];
  await tuner.until(
    () => tuner.texts(`#saving-diff pre[aria-label="Diff of ${file}"] span`),
    (shown) => lines.every((line) => shown.some((text) => text.trimEnd() === line)),
    (shown) => `the dialog shows no diff of ${file} with "${lines.join('" and "')}", but: ${shown.join("") || "nothing"}`,
  );
}

async function isSaved(tuner: TunerPage): Promise<void> {
  await tuner.until(
    async () => ({ saved: await tuner.texts("#saved"), problem: await tuner.texts("#saving-problem") }),
    ({ saved }) => saved.some((text) => text.startsWith("Saved to ")),
    ({ problem }) => `the tuner doesn't say that it has saved${problem.length > 0 ? `, but: ${problem.join("")}` : ""}`,
  );
}

type Files = Record<string, string>;

const mapped = (files: Files, change: (name: string, text: string) => string): Files =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => [name, change(name, text)]));

function filesAre(files: Files, expected: Files, when: string): void {
  const names = [...new Set([...Object.keys(files), ...Object.keys(expected)])];
  const differing = names.filter((name) => files[name] !== expected[name]);
  if (differing.length === 0) return;
  const [first] = differing;
  throw new Error(`${differing.join(" and ")} of the Theme isn't as it should be ${when}. ${first} has:\n${files[first] ?? "nothing"}`);
}

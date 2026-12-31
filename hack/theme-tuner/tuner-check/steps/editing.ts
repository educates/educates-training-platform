// The editor of the tokens: each way to change a value, and what the previews
// make of it.

import type { Mode } from "../../lib/color-modes.ts";
import type { Given, Step } from "../steps.ts";
import {
  accent,
  accentTriplet,
  header,
  onAccent,
  shared,
  terminal,
  terminalBackground,
  terminalRed,
  writeToTheme,
} from "../theme.ts";
import { control, numberOf, undoOf, type Control, type TunerPage } from "../tuner-page.ts";

export const editing: Step[] = [
  { name: "An edit as text reaches the previews of its mode alone", run: editAsText },
  { name: "The sliders follow the pointer to the end of a drag, and each press of an arrow key", run: moveSliders },
  { name: "The colour picker stays open while the colour moves", run: pickColor },
  { name: "A terminal colour reaches the terminals of its mode alone", run: colorTerminals },
  { name: "A change can be undone, also while another is typed", run: undoChanges },
  { name: "The switch of the modes shows the previews of those the Theme offers", run: switchModes },
  { name: "Unsaved changes stay when the page or the previews are loaded again", run: loadAgain },
];

async function editAsText({ tuner }: Given): Promise<void> {
  await tuner.select("Primary buttons");
  const [light, dark] = [control("Value", accent, "light"), control("Value", accent, "dark")];
  await tuner.type(light, "#0a7a5a", "Enter");
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: shared.dark[accent] });
  await previewsHave(tuner, accentTriplet, { light: "10, 122, 90", dark: shared.dark[accentTriplet] });
  await tuner.until(
    () => tuner.styleIn("Portal login, light", ".btn-primary", "background-color"),
    (color) => color === "rgb(10, 122, 90)",
    (color) => `Portal login, light: the primary button is ${color} once the accent is #0a7a5a`,
  );
  await tuner.type(dark, "rgb(200, 100, 50)", "Tab");
  const changed = { light: "#0a7a5a", dark: "rgb(200, 100, 50)" };
  await previewsHave(tuner, accent, changed);
  // One which can't be a value is refused beside the field, and changes nothing.
  await tuner.type(light, "#123456;", "Enter");
  await tuner.until(
    () => tuner.texts(".value .problem"),
    (problems) => problems.some((problem) => problem.startsWith("Not taken")),
    () => "the tuner doesn't say that #123456; isn't taken",
  );
  await previewsHave(tuner, accent, changed);
  await areChanges(tuner, `${accent}, light: #0a7a5a`, `${accent}, dark: rgb(200, 100, 50)`);
}

async function moveSliders({ tuner }: Given): Promise<void> {
  const light = shared.light[accent];
  await tuner.select("Primary buttons");
  await moveSlider(tuner, "Opacity", accent, 40, (percent) => {
    const value = `rgba(122, 31, 162, ${percent / 100})`;
    return { value, shown: value };
  });
  // The slider of a mix has the share of its first colour.
  await tuner.click(undoOf(accent, "light"));
  await tuner.select("Startup cover");
  await moveSlider(tuner, "Share of the first colour", header, 25, (percent) => {
    const mix = (first: string) => `color-mix(in srgb, ${first} ${percent}%, black)`;
    return { value: mix(`var(${accent})`), shown: mix(light) };
  });
}

// Drags a slider of a token's light value to a percentage, presses an arrow key
// on it twice and then writes a number beside it. `made` gives the value of the
// token for a percentage, and how a page has it.
async function moveSlider(
  tuner: TunerPage,
  what: Control,
  token: string,
  to: number,
  made: (percent: number) => { value: string; shown: string },
): Promise<void> {
  const slider = control(what, token, "light");
  const follows = async (percent: number, when: string) => {
    const { value, shown } = made(percent);
    await tuner.until(
      () => tuner.valueOf(control("Value", token, "light")),
      (has) => has === value,
      (has) => `${token} is ${has} ${when} of its slider to ${percent}%, not ${value}`,
    );
    await previewsHave(tuner, token, { light: shown, dark: darkOf(token) });
  };

  const named = `the slider "${what} of ${token}"`;
  const steps = await tuner.drag(slider, to);
  const end = steps.at(-1)!;
  if (Math.abs(end - to) > 1 || new Set(steps).size < steps.length) {
    throw new Error(`${named} doesn't follow a drag to ${to}%, but goes to ${steps.join(", ")}`);
  }
  await follows(end, "after a drag");
  for (const press of [1, 2]) {
    await tuner.press("ArrowLeft");
    await tuner.until(
      async () => Number(await tuner.valueOf(slider)),
      (percent) => percent === end - press,
      (percent) => `${named} is at ${percent}% after ${press} of 2 presses of an arrow key from ${end}%`,
    );
  }
  if (!(await tuner.hasFocus(slider))) throw new Error(`${named} loses the focus after a press of an arrow key`);
  await follows(end - 2, "after two presses of an arrow key");
  await tuner.type(numberOf(slider), "80", "Tab");
  await follows(80, "after a number is typed instead");
}

// The dark value which the previews have for a token of the Theme.
const darkOf = (token: string) => shared.dark[token].replace(`var(${accent})`, shared.dark[accent]);

async function pickColor({ tuner }: Given): Promise<void> {
  await tuner.select("Primary buttons");
  const field = control("Value", accent, "light");
  await tuner.click(control("Colour", accent, "light"));
  // The picker takes no key until it is open, and a press can move the colour by
  // less than shows, so each move takes as many as it needs.
  let last = await tuner.valueOf(field);
  for (const move of ["first", "second", "third"]) {
    last = await tuner.until(
      async () => {
        await tuner.press("ArrowDown");
        return tuner.valueOf(field);
      },
      (value) => value !== last,
      (value) => `the colour picker doesn't move the colour a ${move} time, from ${value}`,
    );
  }
  await tuner.press("Enter");
  await tuner.until(
    async () => ({ picked: await tuner.valueOf(field), values: await tuner.values(accent) }),
    ({ picked, values }) => {
      const expected = { light: picked, dark: shared.dark[accent] };
      return values.every(({ mode, value }) => value === expected[mode]);
    },
    ({ picked, values }) => {
      const has = values.map(({ title, value }) => `${title}: ${value}`).join("\n");
      return `the previews don't have ${picked}, which the colour picker gave, in light mode alone:\n${has}`;
    },
  );
}

async function colorTerminals({ tuner }: Given): Promise<void> {
  await tuner.select("Terminal");
  const red = (mode: Mode) => tuner.terminalColor(`Workshop dashboard, ${mode}`, 1);
  const background = (mode: Mode) =>
    tuner.styleIn(`Workshop dashboard, ${mode}`, ".xterm-viewport", "background-color");
  const have = async (what: string, read: (mode: Mode) => Promise<string>, colors: Record<Mode, string>) => {
    for (const mode of ["light", "dark"] as const) {
      await tuner.until(
        () => read(mode),
        (color) => color === colors[mode],
        (color) => `Workshop dashboard, ${mode}: ${what} of the terminals is ${color}, not ${colors[mode]}`,
      );
    }
  };
  await have("the red", red, { light: terminal.light[terminalRed], dark: terminal.dark[terminalRed] });
  await tuner.type(control("Value", terminalRed, "light"), "#12a3bc", "Enter");
  await have("the red", red, { light: "#12a3bc", dark: terminal.dark[terminalRed] });
  await have("the background", background, { light: "rgb(253, 246, 227)", dark: "rgb(27, 31, 36)" });
  await tuner.type(control("Value", terminalBackground, "dark"), "#102030", "Enter");
  await have("the background", background, { light: "rgb(253, 246, 227)", dark: "rgb(16, 32, 48)" });
  // The tuner says of a reference what the check does of what it resolves to. In
  // place of one which resolves to nothing, the terminals have their own red.
  const mix = "color-mix(in srgb, #000000, #ffffff)";
  for (const [value, shown, note] of [
    [`var(${accent})`, shared.light[accent], `The terminals take ${shared.light[accent]} from this.`],
    [mix, mix, "The terminals take #808080 from this, but the check fails it."],
    ["var(--unset)", "#cc0000", "The terminals can't read this, so it counts as unset"],
  ]) {
    await tuner.type(control("Value", terminalRed, "light"), value, "Enter");
    await have("the red", red, { light: shown, dark: terminal.dark[terminalRed] });
    await tuner.until(
      () => tuner.texts("#tokens .note li"),
      (notes) => notes.some((text) => text.startsWith(note)),
      () => `the tuner doesn't say of ${terminalRed} as ${value}: ${note}`,
    );
  }
}

async function undoChanges({ tuner }: Given): Promise<void> {
  await tuner.select("Primary buttons");
  await tuner.type(control("Value", accent, "light"), "#111111", "Enter");
  await tuner.type(control("Value", onAccent, "light"), "#eeeeee", "Enter");
  await areChanges(tuner, `${accent}, light: #111111`, `${onAccent}, light: #eeeeee`);
  // The click takes the focus from the field, which changes its token first.
  await tuner.type(control("Value", accent, "light"), "#222222");
  await tuner.click(`#changes [aria-label="Undo ${onAccent}, light: #eeeeee"]`);
  await areChanges(tuner, `${accent}, light: #222222`);
  await previewsHave(tuner, onAccent, { light: shared.light[onAccent], dark: shared.dark[onAccent] });
  await previewsHave(tuner, accent, { light: "#222222", dark: shared.dark[accent] });
  await tuner.click(undoOf(accent, "light"));
  await areChanges(tuner);
  await previewsHave(tuner, accent, { light: shared.light[accent], dark: shared.dark[accent] });
  // Every change at once, which the tuner asks about.
  for (const mode of ["light", "dark"] as const) await tuner.type(control("Value", accent, mode), "#333333", "Enter");
  await areChanges(tuner, `${accent}, light: #333333`, `${accent}, dark: #333333`);
  await tuner.click("#discard");
  await areChanges(tuner);
  await previewsHave(tuner, accent, { light: shared.light[accent], dark: shared.dark[accent] });
}

async function switchModes({ tuner }: Given): Promise<void> {
  const views = (await tuner.shown()).length / 2;
  const choices = { light: [views, 0], dark: [0, views], "light dark": [views, views] };
  for (const [choice, [light, dark]] of Object.entries(choices)) {
    const expected = `${light} light and ${dark} dark previews`;
    await tuner.click(`#modes input[value="${choice}"]`);
    await tuner.until(
      async () => {
        const shown = await tuner.shown();
        const [light, dark] = ["light", "dark"].map((mode) => shown.filter((each) => each.mode === mode).length);
        return `${light} light and ${dark} dark previews`;
      },
      (shown) => shown === expected,
      (shown) => `${shown} are shown for a Theme which offers ${choice}, not ${expected}`,
    );
    await tuner.settled();
    // The files of the Theme offer both, so the last choice is no change.
    await areChanges(tuner, ...(choice === "light dark" ? [] : [`--educates-color-modes: ${choice}`]));
  }
}

async function loadAgain({ tuner, theme }: Given): Promise<void> {
  await tuner.select("Primary buttons");
  await tuner.type(control("Value", accent, "light"), "#0a7a5a", "Enter");
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: shared.dark[accent] });
  await tuner.reload();
  await areChanges(tuner, `${accent}, light: #0a7a5a`);
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: shared.dark[accent] });
  // The previews take what the files have by now, below the changes.
  await writeToTheme(theme, (css) => css.replaceAll(shared.dark[accent], "#c0ffee"));
  await tuner.click("#reload");
  await previewsHave(tuner, accent, { light: "#0a7a5a", dark: "#c0ffee" });
  await areChanges(tuner, `${accent}, light: #0a7a5a`);
  await tuner.settled();
}

// Waits until the previews have these values for a custom property, those of the
// other mode included, so that a change of one mode shows in that one alone.
export async function previewsHave(tuner: TunerPage, name: string, expected: Record<Mode, string>): Promise<void> {
  await tuner.until(
    () => tuner.values(name),
    (values) => values.length > 0 && values.every(({ mode, value }) => value === expected[mode]),
    (values) =>
      values
        .filter(({ mode, value }) => value !== expected[mode])
        .map(({ title, mode, value }) => `${title}: ${name} is ${value}, not ${expected[mode]}`)
        .join("\n"),
  );
}

// Waits until the tuner lists these changes.
export async function areChanges(tuner: TunerPage, ...expected: string[]): Promise<void> {
  await tuner.until(
    () => tuner.texts("#changes code"),
    (changes) => changes.join("\n") === expected.join("\n"),
    (changes) => `the tuner lists as changes: ${changes.join("; ") || "none"}, not: ${expected.join("; ") || "none"}`,
  );
}

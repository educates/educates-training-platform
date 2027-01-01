// The editor of one token: its value in each mode, where it comes from, and
// the ways to change it.

import { hexOf } from "../../brand/color.ts";
import { modes, type Mode } from "../../lib/color-modes.ts";
import { colorText } from "../../lib/colors.ts";
import type { PageKind } from "../../lib/components.ts";
import { isTerminalColor, isTerminalFontSize, terminalDefaults } from "../../lib/terminal-values.ts";
import type { CatalogueToken, Place } from "../catalogue.ts";
import { changeFor, darkFollowsLight, givenValue, leavesTriplet, offeredModes, tokenValueProblem } from "../values.ts";
import type { Colors, Resolved } from "./colors.ts";
import { defaultsDisagreement, defaultsSource, pageNames } from "./defaults-notes.ts";
import { element, setChildren } from "./elements.ts";
import { readMix } from "./mix.ts";
import type { State } from "./state.ts";

export interface Editor {
  element: HTMLElement;
  // Shows the values as they are now.
  update(): void;
}

export function tokenEditor(state: State, colors: Colors, token: CatalogueToken): Editor {
  const back = element("button", { textContent: "Back to Educates' own", title: "Take it out of the Theme" });
  back.onclick = () => {
    for (const mode of modesOf(state, token)) state.change(token, mode, null);
  };
  const name = element("h3", {}, element("code", { textContent: token.name }), " ", back);
  const made = element("section", { className: "token" }, name);
  const editors = new Map<Mode, Editor>();
  const elsewhere = element("div", { className: "note" });
  if (token.elsewhere.length > 0) {
    const places = token.elsewhere.map((place) => item(place.value, ` for ${place.where}, in `, placeText(place)));
    const owner = isDefaults(state) ? "Educates" : "The Theme";
    elsewhere.append(`${owner} also sets it elsewhere, which the tuner leaves alone:`, element("ul", {}, ...places));
  }

  const update = () => {
    const modes = modesOf(state, token);
    for (const mode of modes) {
      if (!editors.has(mode)) editors.set(mode, valueEditor(state, colors, token, mode));
    }
    setChildren(made, [name, ...modes.map((mode) => editors.get(mode)!.element), elsewhere]);
    for (const mode of modes) editors.get(mode)!.update();
    const change = state.changes.tokens[token.name];
    made.classList.toggle("changed", change !== undefined);
    // Only what a Theme gives, or a change to it would, can be taken back.
    const canGoBack = modes.some((mode) => {
      const changed = change?.[mode];
      if (changed !== undefined) return changed !== null;
      return token.pages.some((page) => givenValue(state.catalogue, token, page, mode));
    });
    back.hidden = isDefaults(state) || !canGoBack;
  };
  return { element: made, update };
}

const isDefaults = ({ catalogue }: State) => catalogue.opened === "defaults";

// The modes a token has a value to edit in. One which isn't a colour has the
// same value in both, unless the Theme gives it a dark one, or Educates does
// where its own defaults are edited.
function modesOf({ catalogue, changes }: State, token: CatalogueToken): Mode[] {
  if (token.holds === "color") {
    return modes.filter((mode) => token.pages.some((page) => offeredModes(catalogue, changes, page).includes(mode)));
  }
  const givesDark = token.pages.some((page) => {
    const given = givenValue(catalogue, token, page, "dark");
    return given && !given.fromLight;
  });
  const hasDark = token.places ? token.places.dark.length > 0 : givesDark;
  return hasDark ? [...modes] : ["light"];
}

function valueEditor(state: State, colors: Colors, token: CatalogueToken, mode: Mode): Editor {
  const isColor = token.holds === "color";
  // The triplet which an accent of Educates' own is saved as has no opacity.
  const hasOpacity = isColor && !(isDefaults(state) && token.triplet);
  const isUnset = token.places !== undefined && Object.values(token.places).flat().length === 0;
  const label = isColor || mode === "dark" ? { light: "Light", dark: "Dark" }[mode] : "Value";
  const named = (what: string) => `${what} of ${token.name}${isColor ? ` in ${mode} mode` : ""}`;
  const picker = element("input", { type: "color", ariaLabel: named("Colour"), title: "Pick a colour" });
  const swatch = element("label", { className: "swatch", hidden: !isColor }, picker);
  const text = element("input", { type: "text", spellcheck: false, ariaLabel: named("Value"), disabled: isUnset });
  const undo = element("button", { textContent: "Undo", title: "Undo the change" });
  const opacity = slider("Opacity", named("Opacity"));
  const share = slider("", named("Share of the first colour"));
  const refusal = element("p", { className: "problem", role: "alert" });
  const notes = element("ul", { className: "note" });
  const line = element("div", { className: "line" }, element("span", { textContent: label }), swatch, text, undo);
  const made = element("div", { className: "value" }, line, refusal, opacity.element, share.element, notes);

  // The text in the field while it can't be a value, and the value it didn't
  // replace.
  let refused: { text: string; kept: string } | undefined;
  const change = (value: string | undefined) => {
    refused = undefined;
    state.change(token, mode, value);
  };
  let color: Resolved["color"];
  let mix: ReturnType<typeof readMix>;

  text.onchange = () => {
    const typed = text.value.trim();
    if (typed === "" || tokenValueProblem(typed, token.holds) === undefined) return change(typed || undefined);
    refused = { text: typed, kept: currentValue(state, token, mode).value };
    update();
  };
  undo.onclick = () => change(undefined);
  picker.oninput = () => {
    const { channels } = pickedColor(picker.value);
    change(colorText({ channels, alpha: hasOpacity ? (color?.alpha ?? 1) : 1 }));
  };
  opacity.listen((percent) => color && change(colorText({ ...color, alpha: percent / 100 })));
  share.listen((percent) => mix && change(mix.withShare(percent)));

  const update = () => {
    const current = currentValue(state, token, mode);
    const resolved = colors.resolve(token, current.page, mode);
    ({ color } = resolved);
    mix = isColor ? readMix(current.value) : undefined;
    if (refused?.kept !== current.value) refused = undefined;
    const problem = refused && `Not taken, since ${tokenValueProblem(refused.text, token.holds)}.`;
    refusal.hidden = !problem;
    if (refusal.textContent !== (problem ?? "")) refusal.textContent = problem ?? "";
    text.ariaInvalid = String(refused !== undefined);
    // What is being typed isn't replaced, nor what can't be taken.
    if (!refused && (document.activeElement !== text || text.value.trim() === "")) text.value = current.value;
    text.placeholder = "Unset";
    undo.hidden = state.changes.tokens[token.name]?.[mode] === undefined;
    const shown = color ?? terminalDefault(token);
    swatch.style.setProperty("--color", shown ? colorText(shown) : "transparent");
    if (shown) picker.value = hexOf(shown.channels);
    opacity.show(hasOpacity && !mix && color ? color.alpha * 100 : undefined);
    share.show(mix?.share, mix && `${shortened(mix.first)} in ${shortened(mix.second)}`);
    notes.replaceChildren(...notesOn(state, token, mode, current, resolved).map((note) => item(note)));
  };
  return { element: made, update };
}

interface CurrentValue {
  value: string;
  // The page it is of, the first of the token's which offers the mode.
  page: PageKind;
}

// What a token has now in a mode, on the first of its pages.
function currentValue({ catalogue, changes }: State, token: CatalogueToken, mode: Mode): CurrentValue {
  const page = token.pages.find((page) => offeredModes(catalogue, changes, page).includes(mode)) ?? token.pages[0];
  const change = changeFor(catalogue, changes, token, page, mode);
  const { values, own } = catalogue.pages[page];
  if (change !== undefined) return { value: change ?? own[mode][token.name]?.value ?? "", page };
  return { value: values[mode][token.name]?.value ?? "", page };
}

// What there is to say about a value: where it comes from, what the pages make
// of it, and how the Theme's files differ on it.
function notesOn(state: State, token: CatalogueToken, mode: Mode, current: CurrentValue, resolved: Resolved): string[] {
  const { catalogue, changes } = state;
  if (isDefaults(state)) return defaultsNotesOn(state, token, mode, current, resolved);
  const notes = [sourceOf(state, token, mode, current.page), useOf(token, current.value, resolved)];
  if (resolved.color && leavesTriplet(catalogue, changes, token, current.page, mode)) {
    const kept = catalogue.pages[current.page].values[mode][token.triplet!]?.value;
    notes.push(
      `Bootstrap's ${token.triplet} can't follow a colour written this way, and stays at ${kept}. ` +
        `Write it as ${colorText(resolved.color)} to have both change.`,
    );
  }
  const { [mode]: files } = token.disagreement;
  if (files && changeFor(state.catalogue, state.changes, token, current.page, mode) === undefined) {
    const given = files.map(({ stylesheet, value }) => `${value ?? "unset"} in ${stylesheet}`);
    notes.push(`The Theme's files differ: ${given.join(", ")}. A change gives them all one value.`);
  }
  return notes.filter((note) => note !== "");
}

// The same for a value of Educates' own defaults.
function defaultsNotesOn(state: State, token: CatalogueToken, mode: Mode, current: CurrentValue, resolved: Resolved): string[] {
  const { catalogue, changes } = state;
  const notes = [defaultsSource(state, token, mode), useOf(token, current.value, resolved)];
  if (leavesTriplet(catalogue, changes, token, current.page, mode)) {
    const instead = resolved.color ? ` Write it as ${hexOf(resolved.color.channels)}.` : "";
    notes.push(`It can't be saved, since ${token.triplet} takes an opaque colour which the tuner can read.${instead}`);
  }
  if (changeFor(catalogue, changes, token, current.page, mode) === undefined) {
    notes.push(defaultsDisagreement(catalogue, token, mode));
  }
  return notes.filter((note) => note !== "");
}

function sourceOf({ catalogue, changes }: State, token: CatalogueToken, mode: Mode, page: PageKind): string {
  const { values, own } = catalogue.pages[page];
  const given = token.pages.flatMap((page) => givenValue(catalogue, token, page, mode) ?? []);
  const [first] = given;
  // The files which differ from the first one are in a note of their own.
  const places = given.filter(({ value }) => value === first.value).map(placeText);
  const inFiles = `in ${[...new Set(places)].join(", ")}`;
  const before = first ? `The Theme has ${first.value}, ${inFiles}.` : "The Theme leaves it unset.";
  const change = changeFor(catalogue, changes, token, page, mode);
  const dark = given.find(({ fromLight }) => !fromLight);
  const isEdited = changes.tokens[token.name]?.[mode] !== undefined || darkFollowsLight(catalogue, changes, token, page);
  if (typeof change === "string" && dark && !isEdited) {
    return `The Theme's dark value in ${placeText(dark)}, beside the light value, so that dark mode doesn't keep that one.`;
  }
  if (typeof change === "string") return `Changed. ${before}`;
  if (change === null && changes.tokens[token.name]?.[mode] === null) return `Educates' own again. ${before}`;
  if (change === null) return "Educates' own, beside the light value, so that dark mode doesn't keep that one.";
  const isGiven = givenValue(catalogue, token, page, mode);
  const offersBoth = offeredModes(catalogue, changes, page).length === 2;
  if (isGiven?.fromLight && offersBoth && token.holds === "color") {
    return `The Theme's light value, ${inFiles}, which dark mode keeps since the Theme has no dark one.`;
  }
  if (isGiven) return `The Theme's${values[mode][token.name]?.by === "theme" ? "" : ` ${token.triplet}`}, ${inFiles}.`;
  const { [token.name]: place } = own[mode];
  return place ? `Educates' own, in ${placeText(place)} of the ${pageNames[page]}.` : "";
}

function useOf({ name, kind, holds }: CatalogueToken, value: string, { value: read, color }: Resolved): string {
  if (kind !== "terminal") {
    if (holds !== "color") return "";
    if (!color) return "This isn't a colour, so what follows the token has none.";
    return /var\(|color-mix\(/i.test(value) ? `It shows as ${colorText(color)}.` : "";
  }
  const isColor = holds === "color";
  const kept = `the terminals keep their own ${isColor ? terminalDefaults.get(name) : "size, 15px"}`;
  if (value === "") return `Unset, so ${kept}.`;
  if (isColor ? !color : !isTerminalFontSize(read)) return `The terminals can't read this, so it counts as unset and ${kept}.`;
  const taken = `The terminals take ${isColor ? colorText(color!) : read} from this`;
  // The check judges what the value resolves to too, but takes no mix.
  if (isColor && !isTerminalColor(read)) {
    return `${taken}, but the check fails it. Write it out, as #fdf6e3 or rgba(9, 105, 218, 0.2) is.`;
  }
  return /var\(/i.test(value) ? `${taken}.` : "";
}

const placeText = ({ file, line }: Place) => `${file.split("/").at(-1)}:${line}`;

function terminalDefault({ name }: CatalogueToken) {
  const value = terminalDefaults.get(name);
  return value?.startsWith("#") ? pickedColor(value) : undefined;
}

// The colour of a "#rrggbb" value, as a colour picker gives it.
function pickedColor(hex: string): NonNullable<Resolved["color"]> {
  const [red, green, blue] = hex.match(/[\da-f]{2}/gi)!.map((pair) => parseInt(pair, 16));
  return { channels: [red, green, blue], alpha: 1 };
}

// A reference to a token by the end of its name, such as "accent".
function shortened(color: string): string {
  return color.replace(/^var\(--educates-(?:color-)?([\w-]+)\)$/, "$1");
}

function item(...children: string[]): HTMLLIElement {
  return element("li", {}, ...children);
}

interface Slider {
  element: HTMLElement;
  // Shows a percentage, or hides the slider for undefined.
  show(percent: number | undefined, label?: string): void;
  listen(changed: (percent: number) => void): void;
}

function slider(label: string, name: string): Slider {
  const caption = element("span", { textContent: label });
  const range = element("input", { type: "range", min: "0", max: "100", step: "1", ariaLabel: name });
  const number = element("input", { type: "number", min: "0", max: "100", step: "1", ariaLabel: `${name}, in percent` });
  const made = element("label", { className: "slider" }, caption, range, number, "%");
  return {
    element: made,
    show(percent, label) {
      made.hidden = percent === undefined;
      if (label !== undefined) caption.textContent = caption.title = label;
      for (const input of [range, number]) {
        if (percent !== undefined && document.activeElement !== input) input.value = String(Math.round(percent));
      }
    },
    listen(changed) {
      range.oninput = () => changed(Number(range.value));
      number.onchange = () => changed(Math.min(Math.max(Number(number.value), 0), 100));
    },
  };
}

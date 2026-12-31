// The colours the pages show for the tokens, told by the browser itself, and
// for the terminals by xterm.js itself.

import { css as xterm } from "@xterm/xterm/src/common/Color";
import { colorModesProperty, type Mode } from "../../lib/color-modes.ts";
import { readColor, type Color } from "../../lib/colors.ts";
import type { Page } from "../../lib/components.ts";
import type { Properties } from "../../lib/contrast.ts";
import type { CatalogueToken } from "../catalogue.ts";
import { changedProperties, propertiesOf } from "../values.ts";
import type { State } from "./state.ts";

// What a page has for a token: its value as its scripts read it, with every
// reference in it replaced, and the colour it shows, or undefined when the value
// isn't one, or isn't one the terminals can read.
export interface Resolved {
  value: string;
  color?: Color;
}

export class Colors {
  #state: State;
  // An element for each page and mode, with the page's custom properties, and
  // in it one to show a colour with.
  #probes = new Map<string, { root: HTMLElement; shown: HTMLElement }>();

  constructor(state: State) {
    this.#state = state;
    this.update();
  }

  // Takes the values as they are now.
  update(): void {
    const { catalogue, changes } = this.#state;
    for (const page of Object.keys(catalogue.pages) as Page[]) {
      for (const mode of ["light", "dark"] as const) {
        const { root } = this.#probe(page, mode);
        root.removeAttribute("style");
        const values = Object.entries(catalogue.pages[page].values[mode]).map(([name, { value }]) => [name, value]);
        for (const [name, value] of [...values, ...Object.entries(changedProperties(catalogue, changes, page, mode))]) {
          if (name !== colorModesProperty) root.style.setProperty(propertyFor(name), value || "initial");
        }
      }
    }
  }

  resolve({ name, kind }: Pick<CatalogueToken, "name" | "kind">, page: Page, mode: Mode): Resolved {
    const { root, shown } = this.#probe(page, mode);
    const property = propertyFor(name);
    const value = getComputedStyle(root).getPropertyValue(property).trim();
    if (kind === "terminal") return { value, color: terminalColor(value) };
    if (!CSS.supports("color", value)) return { value };
    shown.style.backgroundColor = `var(${property})`;
    return { value, color: colorOf(getComputedStyle(shown).backgroundColor) };
  }

  // The custom properties of a page, each token's as the page shows it where
  // the tool can't read it itself, and the terminals' as they take them.
  properties(page: Page, mode: Mode): { written: Properties; shown: Properties } {
    const { catalogue, changes } = this.#state;
    const written = propertiesOf(catalogue, changes, page, mode);
    const shown = (name: string) => {
      const token = this.#state.token(name);
      if (token?.holds !== "color") return written(name);
      const { color } = this.resolve(token, page, mode);
      return color && textOf(color);
    };
    return {
      written: (name) => (this.#state.token(name)?.kind === "terminal" ? shown(name) : written(name)),
      shown,
    };
  }

  #probe(page: Page, mode: Mode): { root: HTMLElement; shown: HTMLElement } {
    const key = `${page} ${mode}`;
    let probe = this.#probes.get(key);
    if (!probe) {
      const root = document.createElement("div");
      const shown = document.createElement("div");
      root.hidden = true;
      root.append(shown);
      document.body.append(root);
      probe = { root, shown };
      this.#probes.set(key, probe);
    }
    return probe;
  }
}

// The custom property which holds a value here, which is that of the page but for
// a mix in a rule for part of it, whose name isn't one.
function propertyFor(name: string): string {
  if (name.startsWith("--")) return name;
  return `--theme-tuner-${name.replace(/[^\w-]/g, (character) => `_${character.charCodeAt(0)}_`)}`;
}

// The colour xterm.js takes for a value, or undefined when it keeps its own.
function terminalColor(value: string): Color | undefined {
  if (value === "") return undefined;
  try {
    const { rgba } = xterm.toColor(value);
    return { channels: [rgba >>> 24, (rgba >>> 16) & 255, (rgba >>> 8) & 255], alpha: (rgba & 255) / 255 };
  } catch {
    return undefined;
  }
}

// The colour a computed style gives, drawn where it is written in a way the
// tool doesn't read.
function colorOf(computed: string): Color {
  const read = readColor(computed);
  if (read) return read;
  const context = new OffscreenCanvas(1, 1).getContext("2d")!;
  context.fillStyle = computed;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  return { channels: [red, green, blue], alpha: alpha / 255 };
}

// A colour as the pages and the terminals both read it.
export function textOf({ channels, alpha }: Color): string {
  const [red, green, blue] = channels.map(Math.round);
  if (alpha < 1) return `rgba(${red}, ${green}, ${blue}, ${Number(alpha.toFixed(3))})`;
  return hexOf({ channels, alpha });
}

// A colour without its transparency, as a colour picker takes it.
export function hexOf({ channels }: Color): string {
  return `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

// The list of the components, and the editor of the one which is selected: the
// contrast of its text, and its tokens. With none selected, it has every token.

import { modes, type Mode } from "../../lib/color-modes.ts";
import {
  componentGroups,
  components,
  type Component,
  type PageKind,
  type Pair,
  type PairColor,
} from "../../lib/components.ts";
import { contrastOf, readableContrast, type Contrast } from "../../lib/contrast.ts";
import type { CatalogueToken } from "../catalogue.ts";
import type { Mix } from "../mixes.ts";
import { offeredModes } from "../values.ts";
import type { Colors } from "./colors.ts";
import { pageNames } from "./defaults-notes.ts";
import { byId, element } from "./elements.ts";
import type { State } from "./state.ts";
import { tokenEditor, type Editor } from "./token-values.ts";

const kinds: Record<CatalogueToken["kind"], string> = {
  role: "Role tokens",
  component: "Component tokens",
  terminal: "Terminal tokens",
  mix: "Mixes of the tokens in other rules",
};

// Shows the components, with those which are on none of the pages that are
// open apart from the rest. Their tokens can be edited all the same.
export function showComponents(state: State, colors: Colors, openPages: PageKind[]): void {
  let editors: Editor[] = [];
  const selected = () => components.find(({ label }) => label === state.selected);
  byId("all-tokens").onclick = () => state.show({ selected: undefined });
  const buttons = new Map(components.map((component) => [component, componentButton(component)]));
  listComponents();

  let shown = state.selected;
  state.listen((what) => {
    if (what === "values") return update();
    show();
    if (state.selected !== shown) byId("tokens-title").scrollIntoView({ block: "nearest" });
    shown = state.selected;
  });
  show();

  function show(): void {
    const component = selected();
    for (const [{ label }, button] of buttons) button.ariaPressed = String(label === state.selected);
    byId("tokens-title").textContent = component ? component.label : "All tokens";
    byId("all-tokens").hidden = !component;
    const isClosed = component !== undefined && !isOpen(component);
    byId("closed-note").hidden = !isClosed;
    if (isClosed) byId("closed-note").textContent = `No page which has it is open here. It is on: ${pagesOf(component)}.`;
    editors = [];
    const editorsOf = (tokens: CatalogueToken[]) =>
      tokens.map((token) => {
        const editor = tokenEditor(state, colors, token);
        editors.push(editor);
        return editor.element;
      });
    byId("tokens").replaceChildren(
      ...(component
        ? editorsOf([
            ...component.tokens.map((name) => state.token(name)).filter((token) => token !== undefined),
            ...state.catalogue.tokens.filter(({ mix }) => mix && isMixOf(component, mix)),
          ])
        : Object.entries(kinds).flatMap(([kind, title]) => {
            const tokens = state.catalogue.tokens.filter((token) => token.kind === kind);
            return tokens.length > 0 ? [element("h3", { textContent: title }), ...editorsOf(tokens)] : [];
          })),
    );
    update();
  }

  function update(): void {
    for (const editor of editors) editor.update();
    showContrast();
  }

  function listComponents(): void {
    const groups = componentGroups.map(({ label, components }) => groupElement(label, components.filter(isOpen)));
    byId("components").replaceChildren(...groups.flat());
    const closed = Map.groupBy(components.filter((component) => !isOpen(component)), pagesOf);
    const count = [...closed.values()].flat().length;
    byId("closed").hidden = count === 0;
    byId("closed-title").textContent = `${count} more on pages that aren't open here`;
    byId("closed-components").replaceChildren(
      ...[...closed].flatMap(([pages, components]) => groupElement(`On: ${pages}`, components)),
    );
  }

  function isOpen({ selectors }: Component): boolean {
    return openPages.some((page) => page in selectors);
  }

  // The group, or nothing when it has no components.
  function groupElement(label: string, components: Component[]): HTMLElement[] {
    if (components.length === 0) return [];
    const ofGroup = components.map((component) => buttons.get(component)!);
    return [element("div", { className: "group" }, element("h3", { textContent: label }), ...ofGroup)];
  }

  // A click on the button of the component which is selected lets go of it.
  function componentButton({ label }: Component): HTMLElement {
    const onclick = () => state.show({ selected: state.selected === label ? undefined : label });
    return element("button", { textContent: label, onclick });
  }

  function showContrast(): void {
    const component = selected();
    const rows = (component?.pairs ?? []).flatMap((pair) => contrastRows(pair, component!.selectors));
    const table = byId("contrast");
    table.hidden = rows.length === 0;
    const heads = ["Text on background", "Light", "Dark"].map((textContent) => element("th", { textContent }));
    table.replaceChildren(element("tr", {}, ...heads), ...rows);
  }

  // A row for a pair, or one for each page it is on when they differ.
  function contrastRows(pair: Pair, selectors: Partial<Record<PageKind, string[]>>): HTMLElement[] {
    const onPages = (pair.page ? [pair.page] : (Object.keys(selectors) as PageKind[])).map((page) => ({
      page,
      cells: modes.map((mode) => contrastCell(pair, page, mode)),
    }));
    const distinct = onPages.filter(
      ({ cells }, index) =>
        onPages.findIndex((other) => other.cells.every((cell, at) => cell.isEqualNode(cells[at]))) === index,
    );
    const names = `${shortName(pair.text)} on ${shortName(pair.background[0])}`;
    return distinct.map(({ page, cells }) => {
      const name = distinct.length > 1 ? `${names}, ${page}` : names;
      return element("tr", {}, element("td", { textContent: name }), ...cells);
    });
  }

  function contrastCell(pair: Pair, page: PageKind, mode: Mode): HTMLElement {
    if (!offeredModes(state.catalogue, state.changes, page).includes(mode)) return element("td", { textContent: "-" });
    const { written, shown } = colors.properties(page, mode);
    const told = contrastOf(pair, written);
    const contrast: Contrast = "ratio" in told ? told : contrastOf(pair, shown);
    if ("unknown" in contrast) return element("td", { textContent: "unknown", title: contrast.unknown });
    const { ratio } = contrast;
    const isLow = ratio < readableContrast;
    // A ratio just below the least isn't rounded up to it.
    const text = (isLow ? Math.min(ratio, readableContrast - 0.01) : ratio).toFixed(2);
    return element("td", { className: isLow ? "low" : "", textContent: `${text}:1${isLow ? " low" : ""}` });
  }
}

// Whether a mix is one of a component: it is in the rules for its elements, or,
// where those rules aren't for a component, mixed from its tokens.
function isMixOf(component: Component, { selector, reads }: Mix): boolean {
  const holds = ({ selectors }: Component) => Object.values(selectors).flat().some((own) => own === selector);
  if (components.some(holds)) return holds(component);
  return reads.length > 0 && reads.every((name) => component.tokens.includes(name));
}

const pagesOf = ({ selectors }: Component) =>
  (Object.keys(selectors) as PageKind[]).map((page) => pageNames[page]).join(", ");

// A colour of a pair in few words, such as "on-header at 85%".
function shortName(color: PairColor): string {
  if (typeof color === "string") return shortened(color);
  const rest = color.rest === "transparent" ? "" : ` with ${color.rest}`;
  return `${shortened(color.token)} at ${color.percent}%${rest}`;
}

const shortened = (token: string) => token.replace(/^--educates-(?:color-|terminal-)?/, "");

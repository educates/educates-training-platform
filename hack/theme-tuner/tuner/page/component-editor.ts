// The list of the components, and the editor of the one which is selected: the
// contrast of its text, and its tokens. With none selected, it has every token.

import type { Mode } from "../../lib/color-modes.ts";
import { componentGroups, components, type Page, type Pair } from "../../lib/components.ts";
import { contrastOf, readableContrast, type Contrast } from "../../lib/contrast.ts";
import type { CatalogueToken } from "../catalogue.ts";
import { offeredModes } from "../values.ts";
import type { Colors } from "./colors.ts";
import { byId, element } from "./elements.ts";
import type { State } from "./state.ts";
import { tokenEditor, type Editor } from "./token-values.ts";

const kinds: Record<CatalogueToken["kind"], string> = {
  role: "Role tokens",
  component: "Component tokens",
  terminal: "Terminal tokens",
};

// Shows the components which are on one of `previewed`, the pages there is a
// preview of.
export function showComponents(state: State, colors: Colors, previewed: Page[]): void {
  let editors: Editor[] = [];
  const selected = () => components.find(({ label }) => label === state.selected);
  byId("all-tokens").onclick = () => state.show({ selected: undefined });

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
    byId("components").replaceChildren(...componentGroups.map(groupElement).filter((group) => group !== undefined));
    byId("tokens-title").textContent = component ? component.label : "All tokens";
    byId("all-tokens").hidden = !component;
    editors = [];
    const editorsOf = (tokens: CatalogueToken[]) =>
      tokens.map((token) => {
        const editor = tokenEditor(state, colors, token);
        editors.push(editor);
        return editor.element;
      });
    byId("tokens").replaceChildren(
      ...(component
        ? editorsOf(component.tokens.map((name) => state.token(name)).filter((token) => token !== undefined))
        : Object.entries(kinds).flatMap(([kind, title]) => [
            element("h3", { textContent: title }),
            ...editorsOf(state.catalogue.tokens.filter((token) => token.kind === kind)),
          ])),
    );
    update();
  }

  function update(): void {
    for (const editor of editors) editor.update();
    showContrast();
  }

  function groupElement({ label, components }: (typeof componentGroups)[number]): HTMLElement | undefined {
    const shown = components.filter(({ selectors }) => previewed.some((page) => page in selectors));
    if (shown.length === 0) return undefined;
    const buttons = shown.map((component) => {
      const isSelected = component.label === state.selected;
      const button = element("button", { textContent: component.label, ariaPressed: String(isSelected) });
      button.onclick = () => state.show({ selected: isSelected ? undefined : component.label });
      return button;
    });
    return element("div", { className: "group" }, element("h3", { textContent: label }), ...buttons);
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
  function contrastRows(pair: Pair, selectors: Partial<Record<Page, string[]>>): HTMLElement[] {
    const onPages = (pair.page ? [pair.page] : (Object.keys(selectors) as Page[])).map((page) => ({
      page,
      cells: (["light", "dark"] as const).map((mode) => contrastCell(pair, page, mode)),
    }));
    const distinct = onPages.filter(
      ({ cells }, index) =>
        onPages.findIndex((other) => other.cells.every((cell, at) => cell.isEqualNode(cells[at]))) === index,
    );
    const names = `${shortened(pair.text)} on ${shortened(pair.background[0])}`;
    return distinct.map(({ page, cells }) => {
      const name = distinct.length > 1 ? `${names}, ${page}` : names;
      return element("tr", {}, element("td", { textContent: name }), ...cells);
    });
  }

  function contrastCell(pair: Pair, page: Page, mode: Mode): HTMLElement {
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

const shortened = (token: string) => token.replace(/^--educates-(?:color-|terminal-)?/, "");

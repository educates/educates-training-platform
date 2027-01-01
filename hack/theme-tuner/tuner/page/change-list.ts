// The changes made in the tuner, and the switch of the modes.

import { colorModesProperty, type Mode } from "../../lib/color-modes.ts";
import type { PageKind } from "../../lib/components.ts";
import { offeredModes } from "../values.ts";
import { byId, element, setChildren } from "./elements.ts";
import type { State } from "./state.ts";

export function showChanges(state: State): void {
  byId("theme").textContent = state.catalogue.theme;
  byId("discard").onclick = () => {
    const edited = state.catalogue.opened === "defaults" ? "Educates' own defaults" : "this Theme";
    if (confirm(`Discard every change made to ${edited} in the tuner?`)) state.discard();
  };
  const switches = [...document.querySelectorAll<HTMLInputElement>("#modes input")];
  for (const input of switches) input.onchange = () => state.changeModes(input.value.split(" ") as Mode[]);
  // The items of the list, by what each is a change of.
  const listed = new Map<string, HTMLElement>();
  state.listen(update);
  update();

  function update(): void {
    showModes();
    const { modes, tokens } = state.changes;
    const items = [
      ...(modes
        ? [change(colorModesProperty, `${colorModesProperty}: ${modes.join(" ")}`, () => state.changeModes(undefined))]
        : []),
      ...Object.entries(tokens).flatMap(([name, values]) =>
        (Object.entries(values) as [Mode, string | null][]).map(([mode, value]) => {
          const what = `${name}, ${mode}`;
          return change(what, `${what}: ${value ?? "Educates' own"}`, () => state.undo(name, mode));
        }),
      ),
    ];
    setChildren(byId("changes"), items);
    byId("changes-title").textContent = items.length === 1 ? "1 change" : `${items.length || "No"} changes`;
    for (const id of ["unsaved", "discard"]) byId(id).hidden = items.length === 0;
  }

  function change(what: string, text: string, undone: () => void): HTMLElement {
    let item = listed.get(what);
    if (!item) {
      item = element("li", {}, element("code"), " ", element("button", { textContent: "Undo", onclick: undone }));
      listed.set(what, item);
    }
    item.querySelector("code")!.textContent = text;
    item.querySelector("button")!.ariaLabel = `Undo ${text}`;
    return item;
  }

  // Shows the modes every page of the Theme offers, or how they differ.
  function showModes(): void {
    const { catalogue, changes } = state;
    const pages = Object.keys(catalogue.pages) as PageKind[];
    const offered = new Set(pages.map((page) => offeredModes(catalogue, changes, page).join(" ")));
    for (const input of switches) input.checked = offered.size === 1 && offered.has(input.value);
    const note = byId("modes-note");
    note.hidden = offered.size === 1;
    const files = Object.values(catalogue.pages).map(
      ({ stylesheet, modes, modesPlace }) =>
        `${stylesheet} ${modesPlace ? `declares ${modes.join(" ")}` : "declares none, so light"}`,
    );
    note.textContent = `The Theme's files differ: ${files.join(", ")}. Choosing one gives them all the same.`;
  }
}

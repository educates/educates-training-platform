// The changes made in the tuner, and the switch of the modes.

import { colorModesProperty, type Mode } from "../../lib/color-modes.ts";
import type { Page } from "../../lib/components.ts";
import { offeredModes } from "../values.ts";
import { byId, element } from "./elements.ts";
import type { State } from "./state.ts";

export function showChanges(state: State): void {
  byId("theme").textContent = state.catalogue.theme;
  byId("discard").onclick = () => {
    if (confirm("Discard every change made to this Theme in the tuner?")) state.discard();
  };
  const switches = [...document.querySelectorAll<HTMLInputElement>("#modes input")];
  for (const input of switches) input.onchange = () => state.changeModes(input.value.split(" ") as Mode[]);
  state.listen(update);
  update();

  function update(): void {
    showModes();
    const { modes, tokens } = state.changes;
    const items = [
      ...(modes ? [change(`${colorModesProperty}: ${modes.join(" ")}`, () => state.changeModes(undefined))] : []),
      ...Object.entries(tokens).flatMap(([name, values]) =>
        (Object.entries(values) as [Mode, string | null][]).map(([mode, value]) => {
          const token = state.token(name);
          const text = `${name}, ${mode}: ${value ?? "Educates' own"}`;
          return change(text, () => token && state.change(token, mode, undefined));
        }),
      ),
    ];
    byId("changes").replaceChildren(...items);
    byId("changes-title").textContent = items.length === 1 ? "1 change" : `${items.length || "No"} changes`;
    byId("discard").hidden = items.length === 0;
  }

  function change(text: string, undone: () => void): HTMLElement {
    const undo = element("button", { textContent: "Undo", ariaLabel: `Undo ${text}` });
    undo.onclick = undone;
    return element("li", {}, element("code", { textContent: text }), " ", undo);
  }

  // Shows the modes every page of the Theme offers, or how they differ.
  function showModes(): void {
    const { catalogue, changes } = state;
    const pages = Object.keys(catalogue.pages) as Page[];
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

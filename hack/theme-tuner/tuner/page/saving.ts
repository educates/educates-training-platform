// Saves the changes to the files: shows what that would write, and has
// it written once the person says so.

import type { Diff, Saves } from "../saving/saves.ts";
import type { Changes } from "../values.ts";
import { byId, element } from "./elements.ts";
import type { State } from "./state.ts";

// Ties the page's dialog to its buttons. `reload` shows the files as they are,
// once they are written.
export function showSaving(state: State, reload: () => Promise<void>): void {
  const dialog = byId<HTMLDialogElement>("saving");
  const [write, again] = [byId<HTMLButtonElement>("saving-write"), byId<HTMLButtonElement>("saving-again")];
  // The diff in the dialog, and the changes it is of.
  let shown: { id: string; changes: Changes } | undefined;

  byId("save").onclick = () => {
    dialog.showModal();
    askForDiff();
  };
  again.onclick = askForDiff;
  write.onclick = confirm;
  byId("saving-close").onclick = () => dialog.close();
  state.listen(update);
  update();

  function update(): void {
    byId("save").hidden = !state.changes.modes && Object.keys(state.changes.tokens).length === 0;
    if (!byId("save").hidden) byId("saved").hidden = true;
  }

  async function askForDiff(): Promise<void> {
    const { changes } = state;
    show("Comparing the changes with the files.");
    try {
      const { id, files, notes } = await post<Diff>("/api/diff", changes);
      shown = { id, changes };
      show(
        files.length > 0
          ? "Nothing is written yet. This is what would be:"
          : "There is nothing to write, since the files have these values already. You can discard the changes.",
        { files, notes },
      );
    } catch (error) {
      refuse(error);
    }
  }

  async function confirm(): Promise<void> {
    if (!shown) return;
    const { id, changes } = shown;
    write.disabled = true;
    try {
      const { written, followUps } = await post<Awaited<ReturnType<Saves["confirm"]>>>("/api/save", { id });
      state.dropSaved(changes);
      byId("saved").textContent = `Saved to ${new Intl.ListFormat("en-GB").format(written)}.`;
      byId("saved").hidden = false;
      byId("follow-ups").hidden = followUps.length === 0;
      byId("follow-ups").querySelector("ul")!.replaceChildren(...items(followUps));
      dialog.close();
      await reload();
    } catch (error) {
      refuse(error);
    }
  }

  // Shows why there is no diff, or why it wasn't written. The changes are kept.
  function refuse(error: unknown): void {
    show("");
    byId("saving-problem").textContent = `${(error as Error).message.trim()}\n\nYour changes are kept.`;
    again.hidden = false;
  }

  function show(status: string, { files, notes }: Pick<Diff, "files" | "notes"> = { files: [], notes: [] }): void {
    byId("saving-status").textContent = status;
    byId("saving-problem").textContent = "";
    byId("saving-notes").replaceChildren(...items(notes));
    byId("saving-diff").replaceChildren(...files.flatMap(diffElements));
    write.hidden = files.length === 0;
    write.disabled = false;
    again.hidden = true;
  }
}

function items(texts: string[]): HTMLElement[] {
  return texts.map((textContent) => element("li", { textContent }));
}

function diffElements({ file, diff }: Diff["files"][number]): HTMLElement[] {
  const lines = diff.split(/(?<=\n)/).map((line, index) => {
    const kind = index < 2 || line.startsWith("@@") ? "place" : { "+": "added", "-": "removed" }[line[0]];
    return element("span", { textContent: line, className: kind ?? "" });
  });
  return [element("h3", { textContent: file }), element("pre", { tabIndex: 0, ariaLabel: `Diff of ${file}` }, ...lines)];
}

async function post<Answer>(address: string, body: unknown): Promise<Answer> {
  const headers = { "Content-Type": "application/json" };
  const answer = await fetch(address, { method: "POST", headers, body: JSON.stringify(body) }).catch(() => {
    throw new Error("The tuner can't be reached. Was it stopped?");
  });
  if (!answer.ok) throw new Error(await answer.text());
  return answer.json();
}

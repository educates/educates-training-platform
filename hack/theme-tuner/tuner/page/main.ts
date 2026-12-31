// The script of the tuner's page.

import type { Catalogue } from "../catalogue.ts";
import { showChanges } from "./change-list.ts";
import { Colors } from "./colors.ts";
import { showComponents } from "./component-editor.ts";
import { byId } from "./elements.ts";
import { showPreviews, type ListedPreview } from "./preview-frames.ts";
import { showSaving } from "./saving.ts";
import { State } from "./state.ts";

async function start(): Promise<void> {
  const { catalogue, previews } = await read();
  if (catalogue.opened === "defaults") tellDefaults();
  const state = new State(catalogue);
  const colors = new Colors(state);
  // It listens first, so that what follows has the colours as they are by then.
  state.listen(() => colors.update());
  showChanges(state);
  showComponents(state, colors, [...new Set(previews.map(({ page }) => page))]);
  const showAgain = showPreviews(state, previews);

  byId<HTMLInputElement>("picking").onchange = (event) =>
    state.show({ picking: (event.target as HTMLInputElement).checked });

  // The files can have changed since the page loaded.
  const reload = () =>
    orSayWhy(async () => {
      const { catalogue, previews } = await read();
      state.show({ catalogue });
      showAgain(previews);
    });
  byId("reload").onclick = reload;
  showSaving(state, reload);
}

// Has the page say that it edits Educates' own defaults, where it speaks of a
// Theme.
function tellDefaults(): void {
  for (const element of document.querySelectorAll<HTMLElement>("[data-defaults]")) {
    element.textContent = element.dataset.defaults!;
  }
  byId("defaults").hidden = false;
  byId("modes").hidden = true;
}

async function read(): Promise<{ catalogue: Catalogue; previews: ListedPreview[] }> {
  const [catalogue, { previews }] = await Promise.all(["/api/tokens", "/api/previews"].map(readJson));
  return { catalogue, previews };
}

async function readJson(address: string) {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(await answer.text());
  return answer.json();
}

// Says on the page what went wrong, as when the tuner was stopped.
async function orSayWhy(work: () => Promise<void>): Promise<void> {
  const problem = byId("problem");
  try {
    await work();
    problem.hidden = true;
  } catch (error) {
    problem.textContent = `The tuner couldn't read the files: ${(error as Error).message}`;
    problem.hidden = false;
  }
}

orSayWhy(start);

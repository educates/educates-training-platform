// Saving, in its two steps: the diff of the changes against the files as they
// are now, and then, once the person confirms it, the write of that diff.

import { randomUUID } from "node:crypto";
import { Refused } from "../refused.ts";
import type { Changes } from "../values.ts";
import { replaceFiles } from "./replace-files.ts";
import { unifiedDiff } from "./unified-diff.ts";

// What saving changes would do. Which files that is about is for the mode the
// tuner is open in to say.
export interface Edits {
  // The directory which the names below are in, with no symbolic link in its
  // path.
  directory: string;
  // The content of each file the edits were worked out from, by its name.
  read: Map<string, Buffer>;
  // The new content of each file to write, by its name. One which isn't in
  // `read` isn't there yet.
  written: Map<string, Buffer>;
  // What there is to say about them beside the diff.
  notes: string[];
  // What there is left to change by hand once they are written.
  followUps: string[];
}

// The diff as the page shows it.
export interface Diff {
  // What to confirm it by.
  id: string;
  files: { file: string; diff: string }[];
  notes: string[];
}

export class Saves {
  #editsFor: (changes: Changes) => Promise<Edits>;
  // The edits which were shown last, the only ones that can be confirmed.
  #shown?: { id: string; edits: Edits };

  constructor(editsFor: (changes: Changes) => Promise<Edits>) {
    this.#editsFor = editsFor;
  }

  async show(changes: Changes): Promise<Diff> {
    const edits = await this.#editsFor(changes);
    const id = randomUUID();
    this.#shown = { id, edits };
    const files = [...edits.written].map(([file, after]) => ({
      file,
      diff: unifiedDiff(file, edits.read.get(file), after),
    }));
    return { id, files, notes: edits.notes };
  }

  // Writes the edits of a diff, which can be done once. It gives the names of
  // the files it wrote, and what there is left to do.
  async confirm(id: string): Promise<{ written: string[]; followUps: string[] }> {
    const shown = this.#shown;
    if (shown?.id !== id) throw new Refused("This diff isn't the last one that was shown. Nothing was written.");
    this.#shown = undefined;
    await replaceFiles(shown.edits);
    return { written: [...shown.edits.written.keys()], followUps: shown.edits.followUps };
  }
}

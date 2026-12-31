// The write of a save.

import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, lstat, open, readFile, realpath, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Refused } from "../refused.ts";
import type { Edits } from "./saves.ts";

// Writes the new content of each file, once every file is found to be as it was
// when the edits were worked out. A file is replaced in one step, by a new one
// which was written beside it, so that nobody reads half of it, and a symbolic
// link is never followed: `directory` is given without any in its path. When
// something is in the way nothing is written.
export async function replaceFiles({ directory, read, written }: Edits): Promise<void> {
  const staged: { name: string; path: string; beside: string }[] = [];
  const done: string[] = [];
  try {
    await requireUnchanged(directory, read, written);
    for (const [name, content] of written) {
      const path = join(directory, name);
      const beside = join(dirname(path), `.${basename(path)}.${randomUUID()}.new`);
      staged.push({ name, path, beside });
      await writeBeside(path, beside, content);
    }
    await requireUnchanged(directory, read, written);
    for (const { name, path, beside } of staged) {
      await rename(beside, path);
      done.push(name);
    }
  } catch (error) {
    if (error instanceof Refused) throw error;
    const sofar = done.length > 0 ? `Only ${done.join(" and ")} was written` : "Nothing was written";
    throw new Refused(`The files couldn't be written. ${sofar}. ${(error as Error).message}`);
  } finally {
    for (const { beside } of staged) await rm(beside, { force: true });
  }
}

async function requireUnchanged(directory: string, read: Edits["read"], written: Edits["written"]): Promise<void> {
  for (const name of new Set([...read.keys(), ...written.keys()])) {
    const path = join(directory, name);
    const found = await lstat(path).catch(() => undefined);
    const before = read.get(name);
    const isSame = before ? found?.isFile() && before.equals(await readFile(path)) : found === undefined;
    if (!isSame) throw new Refused(`${name} has changed since the diff was made. Nothing was written.`);
    if (!written.has(name)) continue;
    // Else a directory above the file which became a symbolic link leads the
    // write elsewhere.
    if ((await realpath(dirname(path)).catch(() => undefined)) !== dirname(path)) {
      const reason = "was moved, or is reached through a symbolic link now";
      throw new Refused(`The directory ${dirname(path)} ${reason}. Nothing was written.`);
    }
    if (!before) continue;
    await access(path, constants.W_OK).catch(() => {
      throw new Refused(`${name} is read-only. Nothing was written.`);
    });
  }
}

// Writes a new file, with the permissions of the one it is to replace.
async function writeBeside(path: string, beside: string, content: Buffer): Promise<void> {
  const replaced = await lstat(path).catch(() => undefined);
  const file = await open(beside, "wx");
  try {
    await file.writeFile(content);
    if (replaced) {
      // Only an administrator can give a file to another owner.
      await file.chown(replaced.uid, replaced.gid).catch(() => {});
      await file.chmod(replaced.mode & 0o7777);
    }
    await file.sync();
  } finally {
    await file.close();
  }
}

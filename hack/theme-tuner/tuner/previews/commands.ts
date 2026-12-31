// Whether the commands the previews run are there.

import { execFile } from "node:child_process";

// Whether a command runs, given arguments which only have it say its version.
export function runs(command: string, ...args: string[]): Promise<boolean> {
  return new Promise((resolve) => execFile(command, args, (error) => resolve(!error)));
}

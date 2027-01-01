// Runs the theme tuner's command line in a process of its own, as a person or
// a script runs it, and makes the directories it runs on.

import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

export const commandLine = fileURLToPath(new URL("../theme-tuner.ts", import.meta.url));

// The checkout holding the tool, whose stylesheets it reads the tokens from.
export const checkout = fileURLToPath(new URL("../../..", import.meta.url));

export interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

// Runs the command line with `args`, and returns how it exited and what it
// printed, whether it failed or not. It is started with the Node running the
// tests, since `node` on PATH can be a version manager's shim, which doesn't
// pass signals on.
export function themeTuner(...args: string[]): Promise<Run> {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [commandLine, ...args], (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") reject(error);
      else resolve({ code: error ? Number(error.code) : 0, stdout, stderr });
    });
  });
}

// Writes `files`, each given by its path and content, into a temporary
// directory which is removed when the test ends, and returns its path.
export async function temporaryDirectory(
  t: TestContext,
  files: Record<string, string | Buffer>,
): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "theme-tuner-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(directory, path)), { recursive: true });
    await writeFile(join(directory, path), content);
  }
  return directory;
}

// The files of a checkout the tool reads the theme tokens and their values from,
// and the default Theme's terminal colours.
const tokenFiles = {
  bootstrap:
    "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/libraries/bootstrap/css/bootstrap.min.css",
  dashboard: "workshop-images/base-environment/opt/gateway/src/frontend/styles/educates.css",
  terminalTokens: "workshop-images/base-environment/opt/gateway/src/frontend/scripts/terminal-theme.ts",
  instructions: "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/styles/educates.css",
  portal: "training-portal/src/project/static/styles/project.css",
  defaultTheme:
    "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme/workshop-dashboard.css",
};

// Copies those files into a temporary directory, for --checkout, each changed
// as `changes` says, and returns its path.
export async function temporaryCheckout(
  t: TestContext,
  changes: { [name in keyof typeof tokenFiles]?: (text: string) => string },
): Promise<string> {
  const files: Record<string, string> = {};
  for (const [name, path] of Object.entries(tokenFiles)) {
    const text = await readFile(join(checkout, path), "utf8");
    files[path] = changes[name as keyof typeof tokenFiles]?.(text) ?? text;
  }
  return temporaryDirectory(t, files);
}

// The workshop gateway in a checkout.
export const gateway = "workshop-images/base-environment/opt/gateway";

// Gives a copy of the checkout the packages of the workshop gateway, which are
// linked, since the tuner only reads them, and the lock file they come from.
export async function linkGatewayPackages(copy: string): Promise<void> {
  await cp(join(checkout, gateway, "package-lock.json"), join(copy, gateway, "package-lock.json"));
  await symlink(join(checkout, gateway, "node_modules"), join(copy, gateway, "node_modules"));
}

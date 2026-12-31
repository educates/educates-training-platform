// The tuner and the web browser the check runs, each a process of its own, and
// the Theme between them.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readlink, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser } from "puppeteer-core";
import { ownCheckout } from "../lib/checkout.ts";
import { writeTheme } from "./theme.ts";
import { loadPuppeteer } from "./tools.ts";
import { within } from "./waiting.ts";

export interface Opened {
  browser: Browser;
  // Where the tuner is, such as "http://127.0.0.1:50123".
  address: string;
  // The directory of the Theme it is open on.
  theme: string;
}

const commandLine = fileURLToPath(new URL("../theme-tuner.ts", import.meta.url));

// Opens the tuner on a Theme of its own and a web browser to see it in, and does
// `work` with them. Whatever becomes of it, both are stopped by the end, and what
// they wrote is removed. Chrome is killed as soon as `interruption` is aborted.
export async function withTuner<Result>(
  chrome: string,
  interruption: AbortSignal,
  work: (opened: Opened) => Promise<Result>,
): Promise<Result> {
  const directory = await mkdtemp(join(tmpdir(), "theme-tuner-check-"));
  const [theme, profile, temporary] = ["theme", "profile", "temporary"].map((name) => join(directory, name));
  try {
    for (const each of [theme, profile, temporary]) await mkdir(each);
    await writeTheme(theme);
    const tuner = await openTuner(theme, temporary);
    try {
      const browser = await openChrome(chrome, profile, interruption);
      try {
        return await work({ browser, address: tuner.address, theme });
      } finally {
        const socket = await readlink(join(profile, "SingletonSocket")).catch(() => undefined);
        await within(5, browser.close(), "").catch(() => browser.process()?.kill("SIGKILL"));
        if (socket) await removeSocket(socket);
      }
    } finally {
      await tuner.stop();
    }
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

async function openChrome(chrome: string, profile: string, interruption: AbortSignal): Promise<Browser> {
  // Puppeteer gives up on a Chrome which doesn't answer, but leaves it running
  // until it is told to stop.
  const failed = new AbortController();
  try {
    return await loadPuppeteer(ownCheckout).launch({
      executablePath: chrome,
      userDataDir: profile,
      // Without the last one Chrome starts its updater after 19 seconds, which goes
      // on once Chrome has ended.
      args: ["--no-first-run", "--no-default-browser-check", "--disable-updater-scheduler"],
      defaultViewport: { width: 1900, height: 1200 },
      // Chrome ends by itself once nothing holds the pipe, should this process be
      // killed.
      pipe: true,
      // Its own handlers of signals would end this process before the tuner is
      // stopped.
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      signal: AbortSignal.any([interruption, failed.signal]),
      protocolTimeout: 30_000,
    });
  } catch (error) {
    failed.abort();
    interruption.throwIfAborted();
    throw new Error(`Google Chrome at ${chrome} didn't open: ${(error as Error).message}`);
  }
}

// Chrome has a socket in a directory outside its profile, which it leaves behind
// when it has to be killed. Only what Chrome puts there is removed.
async function removeSocket(socket: string): Promise<void> {
  const directory = dirname(socket);
  for (const name of ["SingletonSocket", "SingletonCookie"]) await rm(join(directory, name), { force: true });
  await rmdir(directory).catch(() => {});
}

interface Tuner {
  address: string;
  stop(): Promise<void>;
}

// Runs `tune` on a free port, as a person does. Its own temporary files go to
// `temporary`.
async function openTuner(theme: string, temporary: string): Promise<Tuner> {
  // Not with `node`, which can be a version manager's shim that doesn't pass
  // signals on.
  const child = spawn(process.execPath, [commandLine, "tune", "--port", "0", theme], {
    env: { ...process.env, TMPDIR: temporary },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "close");
  const stop = async () => {
    child.kill("SIGTERM");
    await within(5, exited, "").catch(() => child.kill("SIGKILL"));
  };
  let printed = "";
  const opened = new Promise<string>((resolve, reject) => {
    for (const output of [child.stdout, child.stderr]) {
      output.setEncoding("utf8").on("data", (text) => {
        printed += text;
        const [address] = /http:\/\/\S+(?=\/\n)/.exec(printed) ?? [];
        if (address) resolve(address);
      });
    }
    exited.then(() => reject(new Error(`the tuner didn't open: ${printed.trim()}`)), reject);
  });
  try {
    return { address: await within(30, opened, "the tuner didn't open within 30 seconds"), stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

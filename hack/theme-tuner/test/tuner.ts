// Opens the tuner on a Theme, in a process of its own as a person does, and
// asks its server for what a web browser would.

import { spawn } from "node:child_process";
import { request, type IncomingHttpHeaders } from "node:http";
import type { TestContext } from "node:test";
import { commandLine, type Run } from "./command-line.ts";

export interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  bytes: Buffer;
  text: string;
}

export interface AskOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface Tuner {
  // The address it printed, such as "http://127.0.0.1:50123".
  address: string;
  // Asks for a path, which is sent as it is given.
  ask(path: string, options?: AskOptions): Promise<Answer>;
  // Sends it a signal, and returns how it exited and what it printed.
  stop(signal?: NodeJS.Signals): Promise<Run>;
}

// Whether a test of a preview is skipped where a tool the preview needs is
// missing. The CI job installs them all, so there the test runs, and fails with
// the tuner naming the tool.
export const skipsWithoutTools = process.env.CI !== "true";

// Runs `tune` with `args` on a free port, and returns once it has printed its
// address. It is stopped when the test ends. It opens the dashboard alone,
// unless `args` name other previews, so that a test needs no other tool.
export function openTuner(t: TestContext, ...args: string[]): Promise<Tuner> {
  return start(t, args.includes("--preview") ? args : ["--preview", "dashboard", ...args]);
}

// Runs `tune` as openTuner does, with every preview unless `args` name some.
export function openWholeTuner(t: TestContext, ...args: string[]): Promise<Tuner> {
  return start(t, args);
}

async function start(t: TestContext, args: string[]): Promise<Tuner> {
  const child = spawn(process.execPath, [commandLine, "tune", "--port", "0", ...args]);
  let stdout = "";
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (text) => (stderr += text));
  const exited = new Promise<Run>((resolve) => {
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }));
  });
  const stop = (signal: NodeJS.Signals = "SIGTERM") => {
    child.kill(signal);
    return exited;
  };
  t.after(() => stop());
  const address = await new Promise<string>((resolve, reject) => {
    child.stdout.setEncoding("utf8").on("data", (text) => {
      stdout += text;
      const printed = /http:\/\/\S+(?=\/\n)/.exec(stdout);
      if (printed) resolve(printed[0]);
    });
    exited.then((run) => reject(new Error(`the tuner exited ${run.code}: ${run.stdout}${run.stderr}`)));
  });
  return { address, ask: (path, options) => ask(address, path, options), stop };
}

export function ask(address: string, path: string, options: AskOptions = {}): Promise<Answer> {
  const { method = "GET", headers = {}, body } = options;
  const { hostname, port } = new URL(address);
  return new Promise((resolve, reject) => {
    request({ hostname, port, path, method, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const bytes = Buffer.concat(chunks);
        resolve({ status: response.statusCode ?? 0, headers: response.headers, bytes, text: bytes.toString("utf8") });
      });
      response.on("error", reject);
    })
      .on("error", reject)
      .end(body);
  });
}

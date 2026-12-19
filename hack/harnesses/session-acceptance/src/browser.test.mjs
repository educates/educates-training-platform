import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { PortalClient } from "./browser.mjs";
import { VERSION_3, VERSION_4 } from "./platforms.mjs";

const BROWSER = new URL("./browser.mjs", import.meta.url).href;
const INTERRUPT = new URL("./interrupt.mjs", import.meta.url).href;

// signalledWhileLaunched starts a process that registers a restore step and
// launches a browser, here an executable that only stays running, sends it
// the signal once the browser's process runs, and resolves with its output
// and how it ended.
function signalledWhileLaunched(signal) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "session-acceptance-browser-"));
  const started = path.join(dir, "started");
  const chrome = path.join(dir, "chrome");
  fs.writeFileSync(chrome, `#!/bin/sh\ntouch ${JSON.stringify(started)}\nexec sleep 20\n`, { mode: 0o755 });
  const script = `
    import fs from "node:fs";
    import { launchBrowser } from ${JSON.stringify(BROWSER)};
    import { onInterrupt } from ${JSON.stringify(INTERRUPT)};
    onInterrupt(async () => {
      await new Promise((r) => setTimeout(r, 50));
      console.log("restored");
    }, { log: () => {} });
    launchBrowser({
      chrome: ${JSON.stringify(chrome)},
      cluster: { domain: "example.test", ingressAddress: "127.0.0.1" },
      profileDir: ${JSON.stringify(path.join(dir, "profile"))},
      headful: false,
    }).catch(() => {});
    const poll = setInterval(() => {
      if (!fs.existsSync(${JSON.stringify(started)})) return;
      clearInterval(poll);
      setInterval(() => {}, 1000);
      console.log("launched");
    }, 20);
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "inherit"] });
    let stdout = "";
    let sent = false;
    child.stdout.on("data", (d) => {
      stdout += d;
      if (!sent && stdout.includes("launched")) {
        sent = true;
        child.kill(signal);
      }
    });
    // A process the signal does not end fails the test instead of holding it.
    const overdue = setTimeout(() => child.kill("SIGKILL"), 10_000);
    child.on("error", reject);
    child.on("close", (code, killedBy) => {
      clearTimeout(overdue);
      fs.rmSync(dir, { recursive: true, force: true });
      resolve({ code, killedBy, stdout });
    });
  });
}

for (const [signal, status] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
  ["SIGHUP", 129],
]) {
  test(`a run sent ${signal} after its browser launched restores what it changed before it ends`, async () => {
    const r = await signalledWhileLaunched(signal);
    assert.match(r.stdout, /restored/);
    assert.equal(r.code, status);
  });
}

// element returns a stand-in for a DOM element, with what an action markup's
// describe and target read of one.
function element({ attributes = {}, dataset = {}, text = "", classes = [], children = {}, next = null } = {}) {
  return {
    getAttribute: (name) => attributes[name] ?? null,
    dataset,
    textContent: text,
    classList: { contains: (c) => classes.includes(c) },
    querySelector: (selector) => children[selector] ?? null,
    nextElementSibling: next,
  };
}

const { ACTION_MARKUPS } = await import(BROWSER);
const V4_ACTIONS = ACTION_MARKUPS[VERSION_4.actionMarkup];
const V3_ACTIONS = ACTION_MARKUPS[VERSION_3.actionMarkup];

test("a version 4 action is a .clickable-action, named by data-handler and clicked on its header", () => {
  assert.equal(V4_ACTIONS.selector, ".clickable-action");
  const header = element();
  const action = element({
    attributes: { "data-handler": "terminal:execute" },
    dataset: { actionResult: "success" },
    children: { ".clickable-action__title": element({ text: " Terminal: Execute command in terminal \"1\" " }), ".clickable-action__header": header },
  });
  assert.deepEqual(V4_ACTIONS.describe(action), { handler: "terminal:execute", title: "Terminal: Execute command in terminal \"1\"", result: "success", form: false });
  assert.equal(V4_ACTIONS.target(action, false), header);
});

test("a version 4 action taking its input from a form is submitted through it", () => {
  const submit = element();
  const action = element({
    attributes: { "data-handler": "examiner:execute-test" },
    dataset: { clickDisabled: "true" },
    children: { ".clickable-action__form [type=submit]": submit },
  });
  assert.equal(V4_ACTIONS.describe(action).form, true);
  assert.equal(V4_ACTIONS.describe(action).result, "not run");
  assert.equal(V4_ACTIONS.target(action, true), submit);
});

test("a 3.x action is the .magic-code-block-title before its code block, named by data-action-name and clicked itself", () => {
  assert.equal(V3_ACTIONS.selector, ".magic-code-block-title");
  const title = element({
    attributes: { "data-action-name": "terminal:execute" },
    dataset: { actionResult: "failure" },
    text: "Terminal: Execute command in terminal \"1\"",
    next: element({ classes: ["magic-code-block-parent"] }),
  });
  assert.deepEqual(V3_ACTIONS.describe(title), { handler: "terminal:execute", title: "Terminal: Execute command in terminal \"1\"", result: "failure", form: false });
  assert.equal(V3_ACTIONS.target(title, false), title);
});

test("a 3.x action whose form follows its title is submitted through the form", () => {
  const submit = element();
  const title = element({
    attributes: { "data-action-name": "examiner:execute-test" },
    text: "Examiner: Submit your name",
    next: element({ classes: ["magic-code-block-form"], children: { "[type=submit]": submit } }),
  });
  assert.equal(V3_ACTIONS.describe(title).form, true);
  assert.equal(V3_ACTIONS.target(title, true), submit);
});

// fetchingPage runs what a page evaluates with fetch replaced, noting each
// request's URL and options.
function fetchingPage(seen) {
  return {
    async evaluate(fn, ...args) {
      const saved = globalThis.fetch;
      globalThis.fetch = async (url, options) => {
        seen.push({ url, options });
        return { status: 200, text: async () => "{}" };
      };
      try {
        return await fn(...args);
      } finally {
        globalThis.fetch = saved;
      }
    },
  };
}

test("the portal's robot client sends its token and no cookies, so that a portal login in the same browser doesn't act in its place", async () => {
  const seen = [];
  const client = new PortalClient(fetchingPage(seen), "https://portal.example.test", {});
  client.token = "robot-token";

  await client.call("/workshops/session/session-1/terminate/");

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "/workshops/session/session-1/terminate/");
  assert.equal(seen[0].options.headers.Authorization, "Bearer robot-token");
  assert.equal(seen[0].options.credentials, "omit");
});

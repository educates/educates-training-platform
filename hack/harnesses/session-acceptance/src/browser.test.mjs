import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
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

// element returns a stand-in for a DOM element, with what describeAction and
// actionTarget read of one.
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

const { ACTION_SELECTORS, actionTarget, describeAction } = await import(BROWSER);

test("a version 4 action is a .clickable-action, named by data-handler and clicked on its header", () => {
  assert.equal(ACTION_SELECTORS[VERSION_4.actionMarkup], ".clickable-action");
  const header = element();
  const action = element({
    attributes: { "data-handler": "terminal:execute" },
    dataset: { actionResult: "success" },
    children: { ".clickable-action__title": element({ text: " Terminal: Execute command in terminal \"1\" " }), ".clickable-action__header": header },
  });
  assert.deepEqual(describeAction(action, VERSION_4.actionMarkup), { handler: "terminal:execute", title: "Terminal: Execute command in terminal \"1\"", result: "success", form: false });
  assert.equal(actionTarget(action, VERSION_4.actionMarkup, false), header);
});

test("a version 4 action taking its input from a form is submitted through it", () => {
  const submit = element();
  const action = element({
    attributes: { "data-handler": "examiner:execute-test" },
    dataset: { clickDisabled: "true" },
    children: { ".clickable-action__form [type=submit]": submit },
  });
  assert.equal(describeAction(action, VERSION_4.actionMarkup).form, true);
  assert.equal(describeAction(action, VERSION_4.actionMarkup).result, "not run");
  assert.equal(actionTarget(action, VERSION_4.actionMarkup, true), submit);
});

test("a 3.x action is the .magic-code-block-title before its code block, named by data-action-name and clicked itself", () => {
  assert.equal(ACTION_SELECTORS[VERSION_3.actionMarkup], ".magic-code-block-title");
  const title = element({
    attributes: { "data-action-name": "terminal:execute" },
    dataset: { actionResult: "failure" },
    text: "Terminal: Execute command in terminal \"1\"",
    next: element({ classes: ["magic-code-block-parent"] }),
  });
  assert.deepEqual(describeAction(title, VERSION_3.actionMarkup), { handler: "terminal:execute", title: "Terminal: Execute command in terminal \"1\"", result: "failure", form: false });
  assert.equal(actionTarget(title, VERSION_3.actionMarkup, false), title);
});

test("a 3.x action whose form follows its title is submitted through the form", () => {
  const submit = element();
  const title = element({
    attributes: { "data-action-name": "examiner:execute-test" },
    text: "Examiner: Submit your name",
    next: element({ classes: ["magic-code-block-form"], children: { "[type=submit]": submit } }),
  });
  assert.equal(describeAction(title, VERSION_3.actionMarkup).form, true);
  assert.equal(actionTarget(title, VERSION_3.actionMarkup, true), submit);
});

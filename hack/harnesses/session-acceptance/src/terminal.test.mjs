import assert from "node:assert/strict";
import { test } from "node:test";
import { TerminalTranscript } from "./terminal.mjs";

test("the transcript keeps every line once, with the page it first showed on", () => {
  const transcript = new TerminalTranscript();
  const first = transcript.add("01-start", [["[~] $ kubectl get pods", "No resources found"], ["hello"]]);
  const second = transcript.add("02-next", [["[~] $ kubectl get pods", "No resources found", "pod/blog created"]]);
  assert.deepEqual(first, [
    { page: "01-start", line: "[~] $ kubectl get pods" },
    { page: "01-start", line: "No resources found" },
    { page: "01-start", line: "hello" },
  ]);
  assert.deepEqual(second, [{ page: "02-next", line: "pod/blog created" }]);
  assert.deepEqual(
    transcript.lines.map((l) => `${l.page}: ${l.line}`),
    ["01-start: [~] $ kubectl get pods", "01-start: No resources found", "01-start: hello", "02-next: pod/blog created"],
  );
});

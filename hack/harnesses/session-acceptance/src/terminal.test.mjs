import assert from "node:assert/strict";
import { test } from "node:test";
import { TerminalTranscript, expectedLineProblems, isTerminalError, matchExpectedLines } from "./terminal.mjs";

const LINES = [
  { page: "03-cluster-ingress", line: "[~] $ curl http://blog-s-1.labs-dev.educates.test/" },
  { page: "03-cluster-ingress", line: "<title>Educates Blog</title>" },
  { page: "04-cleanup", line: "deployment.apps \"blog\" deleted" },
];

test("each expected line is matched by the first output line it matches, with its page", () => {
  const matched = matchExpectedLines([/<title>Educates Blog<\/title>/, /deleted$/], LINES);
  assert.deepEqual(matched, [
    { pattern: "<title>Educates Blog<\\/title>", page: "03-cluster-ingress", line: "<title>Educates Blog</title>" },
    { pattern: "deleted$", page: "04-cleanup", line: "deployment.apps \"blog\" deleted" },
  ]);
});

test("an expected line no output line matches is left unmatched", () => {
  assert.deepEqual(matchExpectedLines([/no healthy upstream/], LINES), [{ pattern: "no healthy upstream", page: null, line: null }]);
});

test("a command an action typed never matches an expected line, only its output does", () => {
  assert.deepEqual(matchExpectedLines([/blog-s-1/], LINES), [{ pattern: "blog-s-1", page: null, line: null }]);
  const continued = [{ page: "p", line: "> http://blog-s-1.labs-dev.educates.test/" }];
  assert.deepEqual(matchExpectedLines([/blog-s-1/], continued), [{ pattern: "blog-s-1", page: null, line: null }]);
});

test("a command typed at the prompt of an activated conda environment is not output either", () => {
  const lines = [
    { page: "13-conda-version", line: "(base) [~] $ conda --version" },
    { page: "13-conda-version", line: "conda 26.10.0" },
  ];
  assert.deepEqual(matchExpectedLines([/conda/], lines), [{ pattern: "conda", page: "13-conda-version", line: "conda 26.10.0" }]);
  assert.equal(isTerminalError("(base) [~] $ echo 'no error here'"), false);
  assert.equal(isTerminalError("(base) [~] $"), false);
  assert.equal(isTerminalError("bash: kubectl: command not found"), true);
});

test("a fixture expecting no lines has nothing to match and no problem from it", () => {
  assert.deepEqual(matchExpectedLines([], LINES), []);
  assert.deepEqual(expectedLineProblems(matchExpectedLines([], LINES)), []);
});

test("an expected line no output line matched is a problem of the fixture, a matched one is not", () => {
  const matched = matchExpectedLines([/<title>Educates Blog<\/title>/, /no healthy upstream/], LINES);
  assert.deepEqual(expectedLineProblems(matched), ["terminal: no line the terminals showed matched the expected line /no healthy upstream/"]);
});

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

import assert from "node:assert/strict";
import { test } from "node:test";
import { TerminalTranscript, describeExpectedLine, describeTerminalSources, expectedLineChecks, expectedLineProblems, isTerminalError, matchExpectedLines, wholeLines } from "./terminal.mjs";

const REFERENCE =
  "image-cache.lab-extension-packages-w01.svc.cluster.local/educates@sha256:57483034b94baa2d57a4656b5ff8aa1de67b39fd758835c68e537040e603bf29";

test("the rows a line wider than the terminal wraps onto are joined into that line", () => {
  const rows = [
    { text: "[~] $ echo $IMAGE", wrapped: false },
    { text: REFERENCE.slice(0, 80), wrapped: false },
    { text: REFERENCE.slice(80), wrapped: true },
    { text: "[~] $", wrapped: false },
  ];
  assert.deepEqual(wholeLines(rows), ["[~] $ echo $IMAGE", REFERENCE, "[~] $"]);
});

test("a row read whole up to the terminal's width keeps the space the line wrapped at, and blank lines are left out", () => {
  const forbidden =
    'Error from server (Forbidden): serviceaccounts is forbidden: User "system:serviceaccount:w01:w01-s001" cannot list resource "serviceaccounts" in API group "" in the namespace "default"';
  const at = forbidden.indexOf(" cannot") + 1;
  const rows = [
    { text: "", wrapped: false },
    { text: forbidden.slice(0, at), wrapped: false },
    { text: `${forbidden.slice(at)}    `, wrapped: true },
    { text: "", wrapped: false },
    { text: "[~] $", wrapped: false },
  ];
  assert.deepEqual(wholeLines(rows), [forbidden, "[~] $"]);
});

test("the rows of a line whose start the buffer dropped from its top are left out, being no longer the whole line", () => {
  const rows = [
    { text: REFERENCE.slice(40, 80), wrapped: true },
    { text: REFERENCE.slice(80), wrapped: true },
    { text: "/opt/packages/educates/bin/educates", wrapped: false },
  ];
  assert.deepEqual(wholeLines(rows), ["/opt/packages/educates/bin/educates"]);
});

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

test("the transcript keeps a line a terminal shows once while the terminal keeps showing it, with the page it first showed on", () => {
  const transcript = new TerminalTranscript();
  const first = transcript.add("01-start", [
    { terminal: "1", lines: ["[~] $ kubectl get pods", "No resources found"] },
    { terminal: "2", lines: ["No resources found"] },
  ]);
  const second = transcript.add("02-next", [
    { terminal: "1", lines: ["[~] $ kubectl get pods", "No resources found", "pod/blog created"] },
    { terminal: "2", lines: ["No resources found"] },
  ]);
  const third = transcript.add("02-next", [{ terminal: "1", lines: ["[~] $ kubectl get pods", "No resources found", "pod/blog created"] }]);
  assert.deepEqual(first, [
    { page: "01-start", line: "[~] $ kubectl get pods" },
    { page: "01-start", line: "No resources found" },
    { page: "01-start", line: "No resources found" },
  ]);
  assert.deepEqual(second, [{ page: "02-next", line: "pod/blog created" }]);
  assert.deepEqual(third, []);
  assert.deepEqual(
    transcript.lines.map((l) => `${l.page}: ${l.line}`),
    ["01-start: [~] $ kubectl get pods", "01-start: No resources found", "01-start: No resources found", "02-next: pod/blog created"],
  );
});

test("a line a terminal shows again, while it still shows it from before, is shown anew on the page it shows again on", () => {
  const transcript = new TerminalTranscript();
  const pushed = "latest: digest: sha256:" + "a".repeat(64) + " size: 855";
  const before = ["[~] $ docker push localhost:5000/greeting", pushed, "[~] $"];
  transcript.add("05-using-a-dockerfile", [{ terminal: "1", lines: before }]);
  const again = transcript.add("08-sharing-images", [
    { terminal: "1", lines: [...before.slice(0, -1), "[~] $ docker push registry-s-1.labs-dev.educates.test/greeting", pushed, "[~] $"] },
  ]);
  assert.deepEqual(again, [
    { page: "08-sharing-images", line: "[~] $ docker push registry-s-1.labs-dev.educates.test/greeting" },
    { page: "08-sharing-images", line: pushed },
  ]);
});

test("a line a full terminal drops from its top as it shows the same line at its bottom is shown anew", () => {
  const transcript = new TerminalTranscript();
  const status = "Status: Image is up to date for busybox:latest";
  transcript.add("02-building-an-image", [{ terminal: "1", lines: [status, "[~] $ ls", "Dockerfile  goodbye  hello", "[~] $"], full: true }]);
  const again = transcript.add("05-using-a-dockerfile", [
    { terminal: "1", lines: ["[~] $ ls", "Dockerfile  goodbye  hello", "[~] $ docker pull busybox:latest", status, "[~] $"], full: true },
  ]);
  assert.deepEqual(again, [
    { page: "05-using-a-dockerfile", line: "[~] $ docker pull busybox:latest" },
    { page: "05-using-a-dockerfile", line: status },
  ]);
});

test("every line a terminal shows after it was cleared is shown anew, a line it showed before the clear included", () => {
  const transcript = new TerminalTranscript();
  const none = "No resources found in w01-s001 namespace.";
  transcript.add("01-pods", [{ terminal: "1", lines: ["Welcome to the workshop", "[~] $ kubectl get pods", none, "[~] $"], full: false }]);
  const cleared = transcript.add("02-pods-again", [{ terminal: "1", lines: ["[~] $ kubectl get pods", none, "[~] $"], full: false }]);
  assert.deepEqual(cleared, [
    { page: "02-pods-again", line: "[~] $ kubectl get pods" },
    { page: "02-pods-again", line: none },
    { page: "02-pods-again", line: "[~] $" },
  ]);
});

test("a line a terminal redraws in place is shown anew, and the lines it kept around it are not", () => {
  const transcript = new TerminalTranscript();
  const denied = "Error response from daemon: pull access denied for greetings, repository does not exist";
  transcript.add("08-sharing-images", [
    { terminal: "1", lines: [denied, "The push refers to repository [registry-s-1.labs-dev.educates.test/greeting]", "d2e4bc8b1021: Pushing 1.2MB/4.3MB", "5f70bf18a086: Pushed"], full: false },
  ]);
  const redrawn = transcript.add("08-sharing-images", [
    { terminal: "1", lines: [denied, "The push refers to repository [registry-s-1.labs-dev.educates.test/greeting]", "d2e4bc8b1021: Pushed", "5f70bf18a086: Pushed"], full: false },
  ]);
  assert.deepEqual(redrawn, [{ page: "08-sharing-images", line: "d2e4bc8b1021: Pushed" }]);
});

// fakeClock is a clock that moves only when the walk sleeps.
function fakeClock() {
  let t = 0;
  return { now: () => t, sleep: async (ms) => void (t += ms) };
}

const DIGEST = (c) => `latest: digest: sha256:${c.repeat(64)} size: 855`;
const PUSHED = { pattern: /^latest: digest: sha256:[0-9a-f]{64} size: \d+$/, after: "08-sharing-images", timeoutMs: 300_000 };

// terminalsShowing returns the lines of a walk and a collect that adds the
// next lines the terminals show, as the walk's own collect does, one list per
// call.
function terminalsShowing(lines, ...later) {
  let calls = 0;
  return {
    lines,
    collect: async () => {
      lines.push(...(later[calls] ?? []));
      calls++;
    },
    calls: () => calls,
  };
}

test("the walk waits after the page an expected line names until a line shown since that page matches, never one of an earlier page", async () => {
  const clock = fakeClock();
  const terminals = terminalsShowing(
    [
      { page: "05-using-a-dockerfile", line: DIGEST("a") },
      { page: "08-sharing-images", line: "The push refers to repository [registry-s-1.labs-dev.educates.test/greeting]" },
    ],
    [],
    [{ page: "08-sharing-images", line: "d2e4bc8b1021: Pushed" }],
    [{ page: "08-sharing-images", line: DIGEST("b") }],
  );
  const checks = expectedLineChecks({ expected: [PUSHED], timing: { intervalMs: 5000, now: clock.now, sleep: clock.sleep } });
  await checks.afterPage("07-system-packages", terminals);
  assert.equal(terminals.calls(), 0);
  await checks.afterPage("08-sharing-images", terminals);
  assert.equal(terminals.calls(), 3);
  assert.deepEqual(checks.results(terminals.lines), [
    { pattern: PUSHED.pattern.source, after: "08-sharing-images", page: "08-sharing-images", line: DIGEST("b"), waitedSeconds: 15, timeoutSeconds: 300, reached: true },
  ]);
});

test("a line that never shows ends the wait at its time limit, and is a problem saying how long the walk waited", async () => {
  const clock = fakeClock();
  const denied = "push access denied, repository does not exist or may require authorization: authorization failed: no basic auth credentials";
  const terminals = terminalsShowing([{ page: "08-sharing-images", line: denied }]);
  const checks = expectedLineChecks({ expected: [{ ...PUSHED, timeoutMs: 60_000 }], timing: { intervalMs: 5000, now: clock.now, sleep: clock.sleep } });
  await checks.afterPage("08-sharing-images", terminals);
  assert.equal(clock.now(), 60_000);
  const results = checks.results(terminals.lines);
  assert.deepEqual(results, [
    { pattern: PUSHED.pattern.source, after: "08-sharing-images", page: null, line: null, waitedSeconds: 60, timeoutSeconds: 60, reached: true },
  ]);
  assert.deepEqual(expectedLineProblems(results), [
    `terminal: no line the terminals showed from the page 08-sharing-images on matched the expected line /${PUSHED.pattern.source}/, after the walk waited 60s`,
  ]);
});

test("lines expected after the same page are waited for together, each up to its own time from the end of the page", async () => {
  const clock = fakeClock();
  const status = "Status: Image is up to date for registry-s-1.labs-dev.educates.test/greeting:latest";
  const pulled = { pattern: /^Status: Image is up to date for registry-\S+\/greeting:latest$/, after: "08-sharing-images", timeoutMs: 60_000 };
  const terminals = terminalsShowing([], [], [], [{ page: "08-sharing-images", line: status }]);
  const checks = expectedLineChecks({ expected: [{ ...PUSHED, timeoutMs: 30_000 }, pulled], timing: { intervalMs: 5000, now: clock.now, sleep: clock.sleep } });
  await checks.afterPage("08-sharing-images", terminals);
  assert.equal(clock.now(), 30_000);
  assert.deepEqual(
    checks.results(terminals.lines).map((r) => [r.line, r.waitedSeconds]),
    [
      [null, 30],
      [status, 15],
    ],
  );
});

test("a line naming a page the walk never finished is not looked for, and one naming no page is matched over the whole walk", () => {
  const checks = expectedLineChecks({
    expected: [
      { pattern: /^Status: Image is up to date for /, after: "09-never", timeoutMs: 300_000 },
      { pattern: /<title>Educates Blog<\/title>/, after: null, timeoutMs: null },
    ],
  });
  const results = checks.results(LINES);
  assert.deepEqual(results, [
    { pattern: "^Status: Image is up to date for ", after: "09-never", page: null, line: null, waitedSeconds: null, timeoutSeconds: 300, reached: false },
    { pattern: "<title>Educates Blog<\\/title>", page: "03-cluster-ingress", line: "<title>Educates Blog</title>" },
  ]);
  assert.deepEqual(expectedLineProblems(results), [
    "terminal: the expected line /^Status: Image is up to date for / was not looked for, since the walk did not finish the page 09-never",
  ]);
});

test("the report says where each expected line showed and, for one naming a page, how long the walk waited after it", () => {
  assert.equal(
    describeExpectedLine({ pattern: "deleted$", page: "04-cleanup", line: 'deployment.apps "blog" deleted' }),
    'Expected terminal line /deleted$/: shown on 04-cleanup as `deployment.apps "blog" deleted`',
  );
  assert.equal(describeExpectedLine({ pattern: "no healthy upstream", page: null, line: null }), "Expected terminal line /no healthy upstream/: NOT shown");
  const pushed = { pattern: "^latest: digest: ", after: "08-sharing-images", timeoutSeconds: 300, reached: true };
  assert.equal(
    describeExpectedLine({ ...pushed, page: "08-sharing-images", line: DIGEST("b"), waitedSeconds: 15 }),
    `Expected terminal line /^latest: digest: / after 08-sharing-images: shown on 08-sharing-images as \`${DIGEST("b")}\`, after the walk waited 15s of 300s`,
  );
  assert.equal(
    describeExpectedLine({ ...pushed, page: null, line: null, waitedSeconds: 300 }),
    "Expected terminal line /^latest: digest: / after 08-sharing-images: NOT shown, after the walk waited 300s of 300s",
  );
  assert.equal(
    describeExpectedLine({ ...pushed, page: null, line: null, waitedSeconds: null, reached: false }),
    "Expected terminal line /^latest: digest: / after 08-sharing-images: NOT looked for, since the walk did not finish the page",
  );
});

test("the report says where the walk read the terminals' lines", () => {
  assert.equal(describeTerminalSources(["buffer"]), "whole lines from each terminal's buffer, scrollback included");
  assert.equal(describeTerminalSources(["rows"]), "the rows each terminal renders in view, as a line each");
  assert.equal(
    describeTerminalSources(["rows", "buffer"]),
    "the rows each terminal renders in view, as a line each, and whole lines from each terminal's buffer, scrollback included",
  );
  assert.equal(describeTerminalSources([]), "nowhere, since the walk found no terminal");
});

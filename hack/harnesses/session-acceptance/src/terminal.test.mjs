import assert from "node:assert/strict";
import { test } from "node:test";
import { TerminalTranscript, describeExpectedLine, expectedLineChecks, expectedLineProblems, isTerminalError, matchExpectedLines } from "./terminal.mjs";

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

import assert from "node:assert/strict";
import { test } from "node:test";
import { actionResultProblems, matchActionResults } from "./actions.mjs";

// What the walk recorded of the actions on two pages of the examiner sample.
const walked = [
  { page: "01-basic-test", handler: "examiner:execute-test", title: "Examiner: Verify test passes", result: "success" },
  { page: "01-basic-test", handler: "examiner:execute-test", title: "Examiner: Verify test fails", result: "failure" },
  { page: "04-retries-and-delay", handler: "examiner:execute-test", title: "Examiner: Verify ~/examiner-test-file exists (using -1)", result: "pending" },
  { page: "06-inputs-form", handler: "examiner:execute-test", title: "Task: Submit your name", result: "not run" },
];

test("an action that ended in the result expected of it matches", () => {
  const matched = matchActionResults(
    [
      { page: "01-basic-test", title: "Examiner: Verify test passes", result: "success" },
      { page: "01-basic-test", title: "Examiner: Verify test fails", result: "failure" },
    ],
    walked,
  );
  assert.deepEqual(matched, [
    { page: "01-basic-test", title: "Examiner: Verify test passes", expected: "success", observed: "success", matches: true },
    { page: "01-basic-test", title: "Examiner: Verify test fails", expected: "failure", observed: "failure", matches: true },
  ]);
  assert.deepEqual(actionResultProblems(matched), []);
});

test("an action still pending, never run or ending otherwise is a problem naming its page and title", () => {
  const matched = matchActionResults(
    [
      { page: "01-basic-test", title: "Examiner: Verify test fails", result: "success" },
      { page: "04-retries-and-delay", title: "Examiner: Verify ~/examiner-test-file exists (using -1)", result: "success" },
      { page: "06-inputs-form", title: "Task: Submit your name", result: "success" },
    ],
    walked,
  );
  assert.deepEqual(
    matched.map((m) => [m.observed, m.matches]),
    [
      ["failure", false],
      ["pending", false],
      ["not run", false],
    ],
  );
  assert.deepEqual(actionResultProblems(matched), [
    "action: Examiner: Verify test fails on 01-basic-test ended in failure, expected success",
    "action: Examiner: Verify ~/examiner-test-file exists (using -1) on 04-retries-and-delay ended pending, expected success",
    "action: Task: Submit your name on 06-inputs-form was not run, expected success",
  ]);
});

test("an action the walk did not see on its page is a problem", () => {
  const matched = matchActionResults(
    [
      { page: "02-test-with-args", title: "Examiner: Verify /etc/hostname exists", result: "success" },
      { page: "06-inputs-form", title: "Examiner: Verify test passes", result: "success" },
    ],
    walked,
  );
  assert.deepEqual(
    matched.map((m) => [m.observed, m.matches]),
    [
      [null, false],
      [null, false],
    ],
  );
  assert.deepEqual(actionResultProblems(matched), [
    "action: the walk saw no action titled Examiner: Verify /etc/hostname exists on 02-test-with-args, expected success",
    "action: the walk saw no action titled Examiner: Verify test passes on 06-inputs-form, expected success",
  ]);
});

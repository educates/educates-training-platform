import assert from "node:assert/strict";
import { test } from "node:test";
import { pageChecks } from "./page-checks.mjs";

test("a check is due after the page it names, or over the whole walk when it names none, until it is settled", () => {
  const first = { after: "01-start" };
  const again = { after: "01-start" };
  const whole = { after: null };
  const never = { after: "09-never" };
  const checks = pageChecks([first, again, whole, never]);
  assert.deepEqual(checks.dueAfter("01-start"), [first, again]);
  assert.deepEqual(checks.dueAfter("02-next"), []);
  assert.deepEqual(checks.dueAfter(null), [whole]);

  assert.equal(checks.settle(first, "found"), "found");
  assert.deepEqual(checks.dueAfter("01-start"), [again]);
  assert.equal(checks.resultOf(first), "found");
  assert.equal(checks.resultOf(again), undefined);
  assert.deepEqual(checks.unsettled(), [again, whole, never]);
});

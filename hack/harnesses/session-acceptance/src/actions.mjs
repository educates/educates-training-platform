// The results of the actions the walk clicked, as each instruction page
// showed them when the walk left it, and the results a fixture expects.

const RESULTS = ["success", "failure"];

// readExpectedActionResults reads a fixture's expectActionResults, which maps
// each page slug to the titles of actions on that page, as the page shows
// them, and the result each has to end in. It returns them as a list.
export function readExpectedActionResults(value) {
  if (value === undefined) return [];
  if (!isObject(value)) throw new Error("expectActionResults must map page slugs to the results of their actions");
  return Object.entries(value).flatMap(([page, actions]) => {
    const where = `expectActionResults[${JSON.stringify(page)}]`;
    if (!isObject(actions)) throw new Error(`${where} must map action titles to results`);
    return Object.entries(actions).map(([title, result]) => {
      if (!RESULTS.includes(result)) throw new Error(`${where}[${JSON.stringify(title)}] must be success or failure, not ${JSON.stringify(result)}`);
      return { page, title, result };
    });
  });
}

// matchActionResults takes the results a fixture expects and the actions the
// walk recorded, each with its page, title and result: success, failure,
// pending or not run. It returns each expected result with what the walk
// observed of the first action of that title on that page, or null when the
// walk saw none.
export function matchActionResults(expected, actions) {
  return expected.map((e) => {
    const observed = actions.find((a) => a.page === e.page && a.title === e.title)?.result ?? null;
    return { page: e.page, title: e.title, expected: e.result, observed, matches: observed === e.result };
  });
}

export function actionResultProblems(matched) {
  return matched
    .filter((m) => !m.matches)
    .map((m) => `action: ${describeActionResult(m)}, expected ${m.expected}`);
}

// describeActionResult says what became of an action, for the report.
export function describeActionResult(m) {
  if (m.observed === null) return `the walk saw no action titled ${m.title} on ${m.page}`;
  const ended = { success: "ended in success", failure: "ended in failure", pending: "ended pending", "not run": "was not run" }[m.observed] ?? `ended ${m.observed}`;
  return `${m.title} on ${m.page} ${ended}`;
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

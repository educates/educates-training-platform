// The checks a fixture asks for over its walk, such as its probes and its
// expected terminal lines. Each names in after the instruction page it is
// due after, or null when it is due over the whole walk, and is settled once,
// with its result.

// pageChecks keeps which of a fixture's checks are settled, and with what:
//
// - dueAfter(slug) returns the checks naming the page that are not settled,
//   or those naming no page when slug is null;
// - unsettled() returns every check that is not settled, such as one naming
//   a page the walk never finished;
// - settle(check, result) settles a check with its result, and returns the
//   result;
// - resultOf(check) returns the result a check was settled with, or
//   undefined when it is not settled.
export function pageChecks(checks) {
  const results = new Map();
  return {
    dueAfter: (slug) => checks.filter((c) => c.after === slug && !results.has(c)),
    unsettled: () => checks.filter((c) => !results.has(c)),
    settle: (check, result) => {
      results.set(check, result);
      return result;
    },
    resultOf: (check) => results.get(check),
  };
}

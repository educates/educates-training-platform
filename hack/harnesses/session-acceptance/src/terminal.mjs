// What the terminals showed during a walk: every line, the lines that count
// as an error in the workshop, and the lines a fixture expects.

// Lines in a terminal that count as an error in the workshop. Commands the
// actions type, shown after the prompt or as continuation lines, are not
// output and never count. The prompt is the base image's, which an activated
// conda environment prefixes with its name, as "(base) [~] $ ".
export const TERMINAL_ERROR = /forbidden|error|cannot|denied|refused|not found/i;
const TERMINAL_INPUT = /^((\([^)]*\) )?\[[^\]]*\] ?\$ |> )/;

export function isTerminalError(line, ignore = []) {
  return TERMINAL_ERROR.test(line) && !TERMINAL_INPUT.test(line) && !ignore.some((r) => r.test(line));
}

// The walk waits after the page an expected line names for up to
// EXPECTED_LINE_TIMEOUT_MS, unless the line gives a time of its own,
// looking at the terminals every EXPECTED_LINE_INTERVAL_MS.
const EXPECTED_LINE_TIMEOUT_MS = 300_000;
const EXPECTED_LINE_INTERVAL_MS = 5000;

// readExpectedLines checks the expectTerminalLines key of a fixture.json
// and returns its expected lines, each a regular expression with the page
// the walk waits after for it and for how long, or with null for both when
// any line of the walk can match it. It throws naming what is wrong.
export function readExpectedLines(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("expectTerminalLines must be a list of regular expressions, or of objects naming one as line");
  return value.map((e, i) => readExpectedLine(e, `expectTerminalLines[${i}]`));
}

function readExpectedLine(e, where) {
  if (typeof e === "string") return { pattern: regularExpression(e, where), after: null, timeoutMs: null };
  if (!e || typeof e !== "object" || Array.isArray(e)) throw new Error(`${where} must be a regular expression, or an object naming one as line`);
  if (typeof e.line !== "string") throw new Error(`${where}.line must be a regular expression, not ${JSON.stringify(e.line)}`);
  const pattern = regularExpression(e.line, `${where}.line`);
  if (typeof e.after !== "string" || !e.after) {
    throw new Error(`${where}.after must be the slug of an instruction page, not ${JSON.stringify(e.after)}`);
  }
  if (e.timeoutSeconds !== undefined && (!Number.isInteger(e.timeoutSeconds) || e.timeoutSeconds < 1)) {
    throw new Error(`${where}.timeoutSeconds must be a whole number of seconds, not ${JSON.stringify(e.timeoutSeconds)}`);
  }
  return { pattern, after: e.after, timeoutMs: e.timeoutSeconds === undefined ? EXPECTED_LINE_TIMEOUT_MS : e.timeoutSeconds * 1000 };
}

function regularExpression(text, where) {
  try {
    return new RegExp(text);
  } catch (e) {
    throw new Error(`${where} is not a regular expression: ${e.message}`);
  }
}

// matchExpectedLines takes the regular expressions a fixture expects the
// terminals to show and the walk's lines, and returns for each the first
// line it matched and that line's page, or nulls when none did. As for the
// error rule, commands the actions typed are not output and never match.
export function matchExpectedLines(expected, lines) {
  const output = lines.filter((l) => !TERMINAL_INPUT.test(l.line));
  return expected.map((r) => {
    const found = output.find((l) => r.test(l.line));
    return { pattern: r.source, page: found?.page ?? null, line: found?.line ?? null };
  });
}

// expectedLineChecks judges a fixture's expected lines over its walk.
// afterPage waits, once the walk has done a page, for the expected lines
// naming the page together, each until a line first shown on that page or
// while the walk waits matches it, or until its time, counted from the end
// of the page, runs out. It adds what the terminals show to the walk's
// lines with collect each time it looks again. results takes the walk's
// lines once it is over and gives each expected line's result: a line
// naming no page matched over the whole walk, a line naming a page as its
// wait found it, and a line naming a page the walk never finished as not
// reached.
export function expectedLineChecks({ expected, log = () => {}, timing = {} }) {
  const { intervalMs = EXPECTED_LINE_INTERVAL_MS, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = timing;
  const waited = new Map();
  return {
    afterPage: async (slug, { lines, collect }) => {
      const started = now();
      const pending = () => expected.filter((e) => e.after === slug && !waited.has(e));
      for (;;) {
        for (const e of pending()) {
          const found = lines.find((l) => l.page === slug && !TERMINAL_INPUT.test(l.line) && e.pattern.test(l.line));
          if (!found && now() < started + e.timeoutMs) continue;
          const result = {
            pattern: e.pattern.source,
            after: slug,
            page: found?.page ?? null,
            line: found?.line ?? null,
            waitedSeconds: Math.round((now() - started) / 1000),
            timeoutSeconds: e.timeoutMs / 1000,
            reached: true,
          };
          log("expected-terminal-line-waited", result);
          waited.set(e, result);
        }
        const left = pending();
        if (!left.length) return;
        await sleep(Math.min(intervalMs, Math.min(...left.map((e) => started + e.timeoutMs)) - now()));
        await collect();
      }
    },
    results: (lines) =>
      expected.map((e) => {
        if (e.after === null) return matchExpectedLines([e.pattern], lines)[0];
        const unreached = { pattern: e.pattern.source, after: e.after, page: null, line: null, waitedSeconds: null, timeoutSeconds: e.timeoutMs / 1000, reached: false };
        return waited.get(e) ?? unreached;
      }),
  };
}

// describeExpectedLine says, for the report, where an expected line showed
// and, for a line naming a page, how long the walk waited after it.
export function describeExpectedLine(m) {
  const head = `Expected terminal line /${m.pattern}/${m.after ? ` after ${m.after}` : ""}`;
  if (m.after && !m.reached) return `${head}: NOT looked for, since the walk did not finish the page`;
  const seen = m.line === null ? "NOT shown" : `shown on ${m.page} as \`${m.line.slice(0, 200)}\``;
  return `${head}: ${seen}${m.after ? `, after the walk waited ${m.waitedSeconds}s of ${m.timeoutSeconds}s` : ""}`;
}

export function expectedLineProblems(matched) {
  return matched
    .filter((m) => m.line === null)
    .map((m) => {
      if (!m.after) return `terminal: no line the terminals showed matched the expected line /${m.pattern}/`;
      if (!m.reached) return `terminal: the expected line /${m.pattern}/ was not looked for, since the walk did not finish the page ${m.after}`;
      return `terminal: no line the terminals showed from the page ${m.after} on matched the expected line /${m.pattern}/, after the walk waited ${m.waitedSeconds}s`;
    });
}

// TerminalTranscript holds every line the terminals showed, each once, with
// the page it first showed on. xterm renders only the visible rows, so the
// walk adds what the terminals show after each action and page.
export class TerminalTranscript {
  constructor() {
    this.lines = [];
    this.seen = new Set();
  }

  // add takes the lines each terminal shows on a page and returns those the
  // transcript had not seen yet.
  add(page, screens) {
    const added = [];
    for (const lines of screens) {
      for (const line of lines) {
        if (this.seen.has(line)) continue;
        this.seen.add(line);
        const entry = { page, line };
        this.lines.push(entry);
        added.push(entry);
      }
    }
    return added;
  }
}

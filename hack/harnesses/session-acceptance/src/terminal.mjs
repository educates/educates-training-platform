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

const TERMINAL_SOURCES = {
  buffer: "whole lines from each terminal's buffer, scrollback included",
  rows: "the rows each terminal renders in view, as a line each",
};

// describeTerminalSources says, for the report, where the walk read the
// lines the terminals showed.
export function describeTerminalSources(sources) {
  if (!sources.length) return "nowhere, since the walk found no terminal";
  return sources.map((s) => TERMINAL_SOURCES[s] ?? s).join(", and ");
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

// wholeLines takes the rows of one terminal's xterm buffer, each with its
// text and whether it continues the row before it, which xterm marks on the
// rows a line wider than the terminal wraps onto, and returns the lines the
// terminal was sent, without their trailing blanks and leaving out blank
// lines. The rows of a line whose start the buffer has dropped from its top
// are left out, being no longer the whole line.
export function wholeLines(rows) {
  const lines = [];
  for (const { text, wrapped } of rows) {
    if (!wrapped) lines.push(text);
    else if (lines.length) lines[lines.length - 1] += text;
  }
  return lines.map((l) => l.replace(/\s+$/, "")).filter((l) => l);
}

// TerminalTranscript holds every line the terminals showed, with the page
// it showed on. The walk adds what the terminals show after each action and
// page, which holds again the lines they showed before, so the transcript
// keeps each line once for as long as its terminal shows it. A line a
// terminal shows again later, such as a second push of the same image, is a
// line of its own.
export class TerminalTranscript {
  constructor() {
    this.lines = [];
    this.shown = new Map();
  }

  // add takes the lines each terminal shows on a page, each terminal under a
  // key of its own and marked full when it drops lines from its top as it
  // adds lines, and returns the lines it shows anew since the transcript last
  // looked at it.
  add(page, terminals) {
    const added = [];
    for (const { terminal, lines, full } of terminals) {
      let before = this.shown.get(terminal) ?? [];
      // A terminal drops lines from its top only once it is full, so one
      // that isn't and no longer starts as it did was cleared.
      if (!full && before.length && lines.length && before[0] !== lines[0]) before = [];
      this.shown.set(terminal, lines);
      for (const line of linesShownAnew(before, lines)) {
        const entry = { page, line };
        this.lines.push(entry);
        added.push(entry);
      }
    }
    return added;
  }
}

// linesShownAnew returns, in order, the lines a terminal shows now that are
// not lines it showed before: those a longest common subsequence of the two
// leaves out of now. Lines the terminal kept stay in that subsequence, in
// order, wherever it dropped lines from its top or redrew lines in place.
function linesShownAnew(before, now) {
  let start = 0;
  while (start < before.length && start < now.length && before[start] === now[start]) start++;
  let endBefore = before.length;
  let endNow = now.length;
  while (endBefore > start && endNow > start && before[endBefore - 1] === now[endNow - 1]) {
    endBefore--;
    endNow--;
  }
  const b = before.slice(start, endBefore);
  const n = now.slice(start, endNow);
  // common[i * width + j] is the length of a longest common subsequence of
  // b from i on and n from j on.
  const width = n.length + 1;
  const common = new Uint32Array((b.length + 1) * width);
  for (let i = b.length - 1; i >= 0; i--) {
    for (let j = n.length - 1; j >= 0; j--) {
      common[i * width + j] = b[i] === n[j] ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
    }
  }
  const anew = [];
  let i = 0;
  let j = 0;
  while (j < n.length) {
    if (i < b.length && b[i] === n[j]) {
      i++;
      j++;
    } else if (i < b.length && common[(i + 1) * width + j] >= common[i * width + j + 1]) {
      i++;
    } else {
      anew.push(n[j++]);
    }
  }
  return anew;
}

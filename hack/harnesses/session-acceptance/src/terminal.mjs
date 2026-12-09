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

export function expectedLineProblems(matched) {
  return matched.filter((m) => m.line === null).map((m) => `terminal: no line the terminals showed matched the expected line /${m.pattern}/`);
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

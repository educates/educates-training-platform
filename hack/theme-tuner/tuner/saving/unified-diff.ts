// The unified diff of a file, line by line.

import { diff } from "node:util";

// How many unchanged lines are shown around a change.
const context = 3;

interface Line {
  mark: " " | "-" | "+";
  // The line with its line end, each byte as one character.
  text: string;
}

export function unifiedDiff(name: string, before: Buffer | undefined, after: Buffer): string {
  // Lines are compared by their bytes, whatever the file's encoding.
  const [old, made] = [before ?? Buffer.alloc(0), after].map((bytes) => bytes.toString("latin1").split(/(?<=\n)/).filter(Boolean));
  const lines = inOrder(
    diff(made, old).map(([side, text]): Line => ({ mark: side === 0 ? " " : side > 0 ? "+" : "-", text })),
  );
  const head = `--- ${before ? `a/${name}` : "/dev/null"}\n+++ b/${name}\n`;
  return head + hunksOf(lines).map(([from, to]) => hunkText(lines, from, to)).join("");
}

// The lines with what a change takes out before what it puts in.
function inOrder(lines: Line[]): Line[] {
  const ordered: Line[] = [];
  let added: Line[] = [];
  for (const line of lines) {
    if (line.mark === "+") {
      added.push(line);
      continue;
    }
    if (line.mark === " ") ordered.push(...added.splice(0));
    ordered.push(line);
  }
  return [...ordered, ...added];
}

// The ranges of lines to show: the changes, each with the lines around it, and
// those whose surroundings meet as one.
function hunksOf(lines: Line[]): [from: number, to: number][] {
  const hunks: [number, number][] = [];
  lines.forEach(({ mark }, index) => {
    if (mark === " ") return;
    const [from, to] = [Math.max(index - context, 0), Math.min(index + context + 1, lines.length)];
    const last = hunks.at(-1);
    if (last && from <= last[1]) last[1] = to;
    else hunks.push([from, to]);
  });
  return hunks;
}

function hunkText(lines: Line[], from: number, to: number): string {
  const range = (sign: "-" | "+", without: "-" | "+") => {
    const isIn = ({ mark }: Line) => mark !== without;
    const count = lines.slice(from, to).filter(isIn).length;
    const before = lines.slice(0, from).filter(isIn).length;
    return `${sign}${count === 0 ? before : before + 1},${count}`;
  };
  const texts = lines.slice(from, to).map(({ mark, text }) => {
    const line = mark + Buffer.from(text, "latin1").toString("utf8");
    return text.endsWith("\n") ? line : `${line}\n\\ No newline at end of file\n`;
  });
  return `@@ ${range("-", "+")} ${range("+", "-")} @@\n${texts.join("")}`;
}

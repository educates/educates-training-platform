// What a check finds in a Theme, a mistake or something worth a look.

export interface Finding {
  rule: string;
  // The file it is in, by its name in the Theme's directory, and its line, or
  // null where it has none.
  file: string | null;
  line: number | null;
  message: string;
}

// The order of two findings, by their files and lines, with those which are in
// no file last.
export function byPlace(a: Finding, b: Finding): number {
  if (a.file === b.file) return (a.line ?? 0) - (b.line ?? 0);
  if (a.file === null || b.file === null) return a.file === null ? 1 : -1;
  return a.file < b.file ? -1 : 1;
}

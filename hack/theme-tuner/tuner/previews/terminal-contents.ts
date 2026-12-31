// What the previewed terminals show: the sixteen colours a program selects by
// number, as text and as background, and what programs commonly draw with them.

const escape = "\x1b[";
const styled = (codes: string, text: string) => `${escape}${codes}m${text}${escape}0m`;

const names = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

// A line with every one of the eight colours, each set by the code its number
// is added to, and by any others given.
const colors = (label: string, base: number, others = "") =>
  label.padEnd(12) + names.map((name, index) => styled(`${base + index}${others}`, ` ${name.padEnd(8)}`)).join("");

const prompt = `${styled("1;32", "eduk8s@workshop")}:${styled("1;34", "~/exercises")}$ `;

export interface TerminalContents {
  text: string[];
  // The text on it which is selected.
  selected: string;
}

export const terminalContents: TerminalContents[] = [
  {
    text: [
      `${prompt}show-colours`,
      colors("Text", 30),
      colors("Bright", 90),
      colors("Bold", 30, ";1"),
      "",
      colors("Background", 40),
      colors("Bright", 100),
      "",
      colors("On black", 30, ";40"),
      colors("On white", 30, ";47"),
      "",
      `Plain, ${styled("1", "bold")}, ${styled("2", "dim")}, ${styled("3", "italic")}, ${styled("4", "underlined")} and ${styled("7", "inverse")} text.`,
      "This text is selected, as when an attendee drags over it.",
      prompt,
    ],
    selected: "This text is selected",
  },
  {
    text: [
      `${prompt}ls -l`,
      `drwxr-xr-x 2 eduk8s eduk8s 4096 ${styled("1;34", "manifests")}`,
      `-rwxr-xr-x 1 eduk8s eduk8s  220 ${styled("1;32", "deploy.sh")}`,
      `lrwxrwxrwx 1 eduk8s eduk8s    9 ${styled("1;36", "latest")} -> manifests`,
      `drwxrwxrwx 2 eduk8s eduk8s 4096 ${styled("34;42", "shared")}`,
      `${prompt}git diff`,
      styled("36", "@@ -1,3 +1,3 @@"),
      styled("31", "-replicas: 1"),
      styled("32", "+replicas: 3"),
      prompt,
    ],
    selected: "manifests",
  },
];

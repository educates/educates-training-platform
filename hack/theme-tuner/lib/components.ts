// The component map: what each theme token colours, or shapes, on the pages of
// Educates. It is data alone and uses nothing of Node's, so a page can load it
// too. `theme-tuner.ts check-components` checks it against the theme tokens.
//
// Where several components match an element of a page, the first of them is
// taken for it, so the more specific ones come first.

// A kind of page, each of which loads a stylesheet of its own.
export type PageKind = "dashboard" | "instructions" | "portal";

export interface Component {
  // Its name, which no other component has.
  label: string;
  // The theme tokens which colour or shape it, those its own tokens take their
  // values from included.
  tokens: string[];
  // The selectors which find it, on each page it is on.
  selectors: Partial<Record<PageKind, string[]>>;
  // What text stands on what background in it.
  pairs: Pair[];
}

export interface Pair {
  // The colour of the text.
  text: PairColor;
  // That of the background, then that of what shows through it where it is
  // transparent, and so on down to the page's own background.
  background: PairColor[];
  // The page it is on, for a component whose colours differ between pages.
  page?: PageKind;
}

// A token, or a colour which the page's stylesheet mixes from one.
export type PairColor = string | TokenMix;

export interface TokenMix {
  token: string;
  // Its share of the mix, in percent.
  percent: number;
  // What the rest is: another custom property, or "transparent".
  rest: string;
}

export interface ComponentGroup {
  label: string;
  components: Component[];
}

// What lies under the elements of each page.
const page = "--educates-color-background";
const instructionsPage = ["--educates-page-background", page];

const terminalColors = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"].flatMap((name) => [
  `--educates-terminal-${name}`,
  `--educates-terminal-bright-${name}`,
]);

const onAccent: Pair = { text: "--educates-color-on-accent", background: ["--educates-color-accent", page] };
const onHeader: Pair = { text: "--educates-color-on-header", background: ["--educates-color-header", page] };
const inkOnPage: Pair = { text: "--educates-color-ink", background: [page] };
const inkOnSurface: Pair = { text: "--educates-color-ink", background: ["--educates-color-surface", page] };
const mutedOnPage: Pair = { text: "--educates-color-ink-muted", background: [page] };

// The header of a clickable action in one of its states.
function actionHeader(label: string, state: string, result: string): Component {
  const background = `--educates-action-${state}-background`;
  return {
    label,
    tokens: [background, "--educates-action-header-ink"],
    selectors: { instructions: [`.clickable-action[data-action-result='${result}'] .clickable-action__header`] },
    pairs: [{ text: "--educates-action-header-ink", background: [background, ...instructionsPage] }],
  };
}

function admonition(label: string, kind: string, mixed: string[] = []): Component {
  const [ink, background, line] = ["ink", "background", "line"].map((part) => `--educates-admonition-${kind}-${part}`);
  // A link in it has the colour of every other link.
  const link = "--educates-color-accent-strong";
  return {
    label,
    tokens: [ink, background, line, link, "--educates-radius-card", ...mixed],
    selectors: { instructions: [`.admonition.${kind}`] },
    pairs: [ink, link].map((text) => ({ text, background: [background, ...instructionsPage] })),
  };
}

export const componentGroups: ComponentGroup[] = [
  {
    label: "Clickable actions",
    components: [
      actionHeader("Action running", "running", "pending"),
      actionHeader("Action succeeded", "success", "success"),
      actionHeader("Action failed", "failure", "failure"),
      {
        label: "Action icons and hint",
        tokens: [
          "--educates-action-header-ink",
          "--educates-radius-control",
          "--educates-color-accent-strong",
          "--educates-color-accent",
        ],
        selectors: {
          instructions: [
            ".clickable-action__copy",
            ".clickable-action__run",
            ".clickable-action__icon",
            ".clickable-action__click-hint",
            ".clickable-action__required",
          ],
        },
        pairs: [{ text: "--educates-color-accent-strong", background: instructionsPage }],
      },
      {
        label: "Action not run",
        tokens: [
          "--educates-action-header-background",
          "--educates-action-header-ink",
          "--educates-color-accent",
          "--educates-color-background",
        ],
        selectors: { instructions: [".clickable-action__header"] },
        pairs: [
          {
            text: "--educates-action-header-ink",
            background: ["--educates-action-header-background", ...instructionsPage],
          },
        ],
      },
      {
        label: "Action body and form",
        tokens: [
          "--educates-action-body-background",
          "--educates-action-body-ink",
          "--educates-code-block-ink",
          "--educates-code-block-background",
          "--educates-color-ink-muted",
          "--educates-color-line",
        ],
        selectors: { instructions: [".clickable-action__body", ".clickable-action__form"] },
        // The labels of a body's sections have the muted text's colour.
        pairs: ["--educates-action-body-ink", "--educates-color-ink-muted"].map((text) => ({
          text,
          background: ["--educates-action-body-background", ...instructionsPage],
        })),
      },
    ],
  },
  {
    label: "Code and code blocks",
    components: [
      {
        label: "Code blocks",
        tokens: ["--educates-code-block-ink", "--educates-code-block-background", "--educates-code-background"],
        selectors: {
          instructions: [".page-content pre:not(.clickable-action__body):not(.clickable-action__text)"],
        },
        pairs: [
          { text: "--educates-code-block-ink", background: ["--educates-code-block-background", ...instructionsPage] },
        ],
      },
      {
        label: "Inline code",
        tokens: ["--educates-code-ink", "--educates-code-background", "--educates-color-background"],
        selectors: { instructions: [".page-content :not(pre) > code"] },
        pairs: [{ text: "--educates-code-ink", background: ["--educates-code-background", ...instructionsPage] }],
      },
    ],
  },
  {
    label: "Admonitions",
    components: [
      admonition("Note", "note", [
        "--educates-color-accent",
        "--educates-color-accent-soft",
        "--educates-color-background",
        "--educates-color-ink",
      ]),
      admonition("Warning", "warning"),
      admonition("Danger", "danger"),
    ],
  },
  {
    label: "Bottom bar and table of contents",
    components: [
      {
        label: "Continue button",
        tokens: ["--educates-color-accent", "--educates-color-on-accent", "--educates-radius-control"],
        selectors: { instructions: [".bottom-bar-continue", "#next-page"] },
        pairs: [onAccent],
      },
      {
        label: "Table of contents",
        tokens: [
          "--educates-color-background",
          "--educates-color-surface",
          "--educates-color-ink",
          "--educates-color-ink-muted",
          "--educates-color-line",
          "--educates-color-accent",
          "--educates-color-on-accent",
          "--educates-radius-card",
        ],
        selectors: { instructions: [".toc-sheet"] },
        // The step numbers and the row under the pointer have the surface's
        // colour, and the current page's number the accent's. Its title and its
        // row are mixed from that.
        pairs: [
          inkOnPage,
          mutedOnPage,
          inkOnSurface,
          { text: "--educates-color-ink-muted", background: ["--educates-color-surface", page] },
          onAccent,
          {
            text: { token: "--educates-color-accent", percent: 80, rest: "--bs-emphasis-color" },
            background: [{ token: "--educates-color-accent", percent: 10, rest: "transparent" }, page],
          },
        ],
      },
      {
        label: "Bottom bar and step ring",
        tokens: [
          "--educates-color-background",
          "--educates-color-ink-muted",
          "--educates-color-line",
          "--educates-color-accent",
        ],
        selectors: { instructions: [".workshop-bottom-bar"] },
        pairs: [mutedOnPage],
      },
    ],
  },
  {
    label: "Header bar and titles",
    components: [
      {
        label: "Titles in the instructions' bar",
        tokens: ["--educates-color-on-header", "--educates-color-header"],
        selectors: { instructions: [".header-titles"] },
        // The page's title lets some of the header show through.
        pairs: [
          onHeader,
          { ...onHeader, text: { token: "--educates-color-on-header", percent: 85, rest: "transparent" } },
        ],
      },
      {
        label: "Instructions' bar",
        tokens: [
          "--educates-color-header",
          "--educates-color-on-header",
          "--educates-color-accent",
          "--educates-color-background",
        ],
        selectors: { instructions: [".header.page-navbar"] },
        pairs: [onHeader],
      },
    ],
  },
  {
    label: "Dashboard bar, tabs, menus and dialogs",
    components: [
      {
        label: "Tabs",
        tokens: [
          "--educates-color-accent",
          "--educates-color-on-accent",
          "--educates-color-accent-strong",
          "--educates-radius-control",
        ],
        selectors: { dashboard: ["#workarea-nav .nav-link"] },
        pairs: [onAccent, { text: "--educates-color-accent-strong", background: [page] }],
      },
      {
        label: "Menus",
        tokens: [
          "--educates-color-accent",
          "--educates-color-on-accent",
          "--educates-color-background",
          "--educates-color-surface",
          "--educates-color-ink",
          "--educates-color-line",
          "--educates-radius-control",
        ],
        selectors: { dashboard: [".dropdown-menu"], portal: [".dropdown-menu"] },
        // The item under the pointer has the surface's colour.
        pairs: [inkOnPage, inkOnSurface, onAccent],
      },
      {
        label: "Dialogs and their backdrop",
        tokens: [
          "--educates-color-header",
          "--educates-color-background",
          "--educates-color-ink",
          "--educates-color-line",
          "--educates-radius-card",
        ],
        selectors: { dashboard: [".modal-content", ".modal"] },
        pairs: [inkOnPage],
      },
      {
        label: "Startup cover",
        tokens: ["--educates-color-header", "--educates-color-on-header"],
        selectors: { dashboard: ["#startup-cover-panel"], portal: ["#startup-cover-panel"] },
        pairs: [onHeader],
      },
      {
        label: "Dashboard bar and its buttons",
        tokens: [
          "--educates-color-background",
          "--educates-color-ink",
          "--educates-color-line",
          "--educates-color-surface",
        ],
        selectors: { dashboard: ["#workarea-navbar-div"] },
        pairs: [inkOnPage],
      },
    ],
  },
  {
    label: "Terminal",
    components: [
      {
        label: "Terminal",
        tokens: [
          "--educates-terminal-background",
          "--educates-terminal-foreground",
          "--educates-terminal-cursor",
          "--educates-terminal-cursor-accent",
          "--educates-terminal-selection-background",
          ...terminalColors,
          "--educates-terminal-font-size",
          "--educates-color-line",
        ],
        selectors: { dashboard: [".terminal", ".xterm"] },
        pairs: ["--educates-terminal-foreground", ...terminalColors].map((text) => ({
          text,
          background: ["--educates-terminal-background", page],
        })),
      },
    ],
  },
  {
    label: "Portal bar, catalogue and cards",
    components: [
      {
        label: "Portal bar",
        tokens: ["--educates-color-header", "--educates-color-on-header"],
        selectors: { portal: [".navbar"] },
        pairs: [onHeader],
      },
      {
        label: "Catalogue cards",
        tokens: [
          "--educates-color-surface",
          "--educates-color-ink",
          "--educates-color-line",
          "--educates-radius-card",
        ],
        selectors: { portal: [".card"] },
        pairs: [inkOnSurface],
      },
      {
        label: "Portal page",
        tokens: ["--educates-color-background", "--educates-color-ink"],
        selectors: { portal: [".jumbotron"] },
        pairs: [inkOnPage],
      },
    ],
  },
  {
    label: "Buttons, links and forms",
    components: [
      {
        label: "Primary buttons",
        tokens: ["--educates-color-accent", "--educates-color-on-accent", "--educates-radius-control"],
        selectors: { dashboard: [".btn-primary"], instructions: [".btn-primary"], portal: [".btn-primary"] },
        pairs: [onAccent],
      },
      {
        label: "Form fields",
        tokens: [
          "--educates-color-line",
          "--educates-color-accent",
          "--educates-color-background",
          "--educates-color-ink",
          "--educates-color-ink-muted",
          "--educates-radius-control",
        ],
        selectors: { instructions: [".form-control"], portal: [".form-control", ".form-text"] },
        // The help below a field has the muted text's colour.
        pairs: [inkOnPage, { ...mutedOnPage, page: "portal" }],
      },
      {
        label: "Links",
        tokens: ["--educates-color-accent-strong"],
        selectors: { instructions: [".page-content a"], portal: [".container a:not(.btn)"] },
        pairs: [
          { text: "--educates-color-accent-strong", background: instructionsPage, page: "instructions" },
          { text: "--educates-color-accent-strong", background: [page], page: "portal" },
        ],
      },
    ],
  },
  {
    label: "Page and panels",
    components: [
      {
        label: "Blockquotes and muted text",
        tokens: ["--educates-color-ink-muted", "--educates-color-line"],
        selectors: { instructions: [".page-content blockquote", ".page-content .page-meta"] },
        pairs: [{ text: "--educates-color-ink-muted", background: instructionsPage }],
      },
      {
        label: "Images",
        tokens: ["--educates-color-background", "--educates-color-line", "--educates-radius-card"],
        selectors: { instructions: [".page-content img"] },
        pairs: [],
      },
      {
        label: "Headings",
        // The number of a page's step has the accent's colour.
        tokens: ["--educates-color-ink", "--educates-font-heading", "--educates-color-accent"],
        selectors: {
          instructions: [".page-content h1", ".page-content h2", ".page-content h3", ".page-content h4"],
          portal: ["h1", ".card-title"],
        },
        pairs: [
          { text: "--educates-color-ink", background: instructionsPage, page: "instructions" },
          { ...inkOnPage, page: "portal" },
        ],
      },
      {
        label: "Instructions' page",
        tokens: [
          "--educates-page-background",
          "--educates-color-surface",
          "--educates-color-ink",
          "--educates-color-line",
          "--educates-radius-card",
        ],
        selectors: { instructions: [".page-content"] },
        pairs: [{ text: "--educates-color-ink", background: instructionsPage }],
      },
      {
        label: "Page background and text",
        tokens: [
          "--educates-color-background",
          "--educates-color-surface",
          "--educates-color-ink",
          "--educates-color-ink-muted",
          "--educates-color-line",
          "--educates-font-sans",
        ],
        selectors: { dashboard: ["body"], instructions: ["body"], portal: ["body"] },
        pairs: [inkOnPage, mutedOnPage],
      },
    ],
  },
];

export const components: Component[] = componentGroups.flatMap((group) => group.components);

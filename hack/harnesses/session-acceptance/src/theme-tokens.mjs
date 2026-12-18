// The theme tokens the run's website theme sets, and the check that the
// workshop dashboard and the instructions follow them. The theme sets a role
// token, --educates-color-accent, which every element reading it follows, and
// a component token, --educates-page-background, which only the instructions'
// page follows. It also styles Educates' own classes, as themes written before
// the tokens do, and the check sees those rules still win over the colours
// Educates takes from the tokens.

import { settledInstructionsFrame } from "./browser.mjs";

const ACCENT = "#7b33ea";
const ACCENT_SEEN = "rgb(123, 51, 234)";
const BRAND = "#331167";
const BRAND_SEEN = "rgb(51, 17, 103)";
const PAGE = "#f3edfb";
const PAGE_SEEN = "rgb(243, 237, 251)";

// The CSS the theme adds to its style sheets for the dashboard and for the
// instructions.
export const THEME_TOKEN_STYLES = {
  dashboard: `:root { --educates-color-accent: ${ACCENT}; }
div#terminate-session-dialog { background-color: ${BRAND}; }
`,
  instructions: `:root { --educates-color-accent: ${ACCENT}; --educates-page-background: ${PAGE}; }
.header.page-navbar.bg-primary { background-color: ${BRAND} !important; }
`,
};

// Each check names the page holding the element, what the element follows,
// the element, its selector, the property read and the colour expected. An
// optional element may be missing from the page, as the table of contents
// shows other pages' steps only when the workshop has more than one page.
const CHECKS = [
  {
    page: "dashboard",
    what: "the role token --educates-color-accent",
    element: "terminate session dialog's confirm button",
    selector: "#terminate-session-dialog-confirm",
    property: "background-color",
    expected: ACCENT_SEEN,
  },
  {
    page: "dashboard",
    what: "the theme's rule on div#terminate-session-dialog",
    element: "terminate session dialog's backdrop",
    selector: "#terminate-session-dialog",
    property: "background-color",
    expected: BRAND_SEEN,
  },
  {
    page: "instructions",
    what: "the role token --educates-color-accent",
    element: "step of the current page in the table of contents",
    selector: ".modules .page.active .toc-step",
    property: "background-color",
    expected: ACCENT_SEEN,
  },
  {
    page: "instructions",
    what: "the component token --educates-page-background",
    element: "page",
    selector: ".page-content",
    property: "background-color",
    expected: PAGE_SEEN,
  },
  {
    // The page's background defaults to the surface role token, which the
    // table of contents also reads; the theme sets the page's token alone,
    // so the other pages' steps keep the surface colour Educates gives them.
    page: "instructions",
    what: "the surface role token's default, which the theme leaves unset",
    element: "step of another page in the table of contents",
    selector: ".modules .page:not(.active) .toc-step",
    property: "background-color",
    expected: "rgb(248, 249, 250)",
    optional: true,
  },
  {
    page: "instructions",
    what: "the theme's rule on .header.page-navbar.bg-primary",
    element: "bar",
    selector: ".page-navbar",
    property: "background-color",
    expected: BRAND_SEEN,
  },
];

// themeTokenChecksApply says whether the platform's style sheets read the
// theme tokens: those of 3.x read none.
export function themeTokenChecksApply(platform) {
  return platform.major !== "3";
}

// checkThemeTokens reads, for each check, the computed colour of its element
// in the dashboard's page or in the instructions' frame within it, or null
// when the page lacks the element.
export async function checkThemeTokens(page, log) {
  const { frame } = await settledInstructionsFrame(page);
  const results = [];
  for (const check of CHECKS) {
    const target = check.page === "dashboard" ? page : frame;
    if (!target) {
      results.push({ ...check, error: "no instructions frame was found" });
      continue;
    }
    const seen = await target
      .evaluate(({ selector, property }) => {
        const el = document.querySelector(selector);
        return el ? getComputedStyle(el).getPropertyValue(property) : null;
      }, check)
      .then((actual) => ({ actual }))
      .catch((e) => ({ error: String(e.message || e).slice(0, 200) }));
    results.push({ ...check, ...seen });
  }
  log("theme-tokens", { results: results.map(({ page, selector, expected, actual, error }) => ({ page, selector, expected, actual, error })) });
  return results;
}

function possessive(page) {
  return page === "instructions" ? "the instructions'" : `the ${page}'s`;
}

// themeTokenProblems describes each check whose element was missing, could
// not be read, or showed another colour than expected.
export function themeTokenProblems(results) {
  const problems = [];
  for (const r of results) {
    if (r.error) {
      problems.push(`theme tokens: the ${r.page} could not be read to check ${r.what}: ${r.error}`);
    } else if (r.actual === null) {
      if (!r.optional) problems.push(`theme tokens: the ${r.page} show${r.page === "instructions" ? "" : "s"} no ${r.element} (${r.selector}) to check ${r.what} on`);
    } else if (r.actual !== r.expected) {
      problems.push(
        `theme tokens: ${possessive(r.page)} ${r.element} (${r.selector}) does not follow ${r.what}: its ${r.property} is ${r.actual}, not ${r.expected}`,
      );
    }
  }
  return problems;
}

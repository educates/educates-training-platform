// The theme tokens the run's website theme sets, and the check that the
// workshop dashboard and the instructions follow them. The theme sets a role
// token, --educates-color-accent, which every element reading it follows, and
// a component token, --educates-page-background, which only the instructions'
// page follows. It also styles Educates' own classes, as themes written before
// the tokens do, and the check sees those rules still win over the colours
// Educates takes from the tokens. Its rules on classes of its own read role
// tokens it leaves unset, and the check sees them get the values Educates
// declares, on elements it adds to each page. The training portal's style
// sheet sets the same accent, styles the portal's bar by its classes and has
// the same rules of its own, which portal-tokens.mjs checks on the
// catalogue.

import { settledInstructionsFrame } from "./browser.mjs";
import { possessive, shows } from "./page-names.mjs";

// The theme's colours are CSS named colours, sienna, darkslategray and
// honeydew, which stand apart from Educates' own and are no brand's.
const ACCENT = "#a0522d";
export const ACCENT_SEEN = "rgb(160, 82, 45)";
const BRAND = "#2f4f4f";
export const BRAND_SEEN = "rgb(47, 79, 79)";
const PAGE = "#f0fff0";
const PAGE_SEEN = "rgb(240, 255, 240)";

// The role tokens the theme leaves unset and reads in a rule of its own, with
// the value Educates declares for each in light mode.
export const UNSET_ROLES = [
  { role: "ink", declared: "rgb(33, 37, 41)" },
  { role: "line", declared: "rgb(222, 226, 230)" },
];

export const probeClass = (role) => `session-acceptance-reads-color-${role}`;

const UNSET_ROLE_RULES = UNSET_ROLES.map(({ role }) => `.${probeClass(role)} { background-color: var(--educates-color-${role}); }\n`).join("");

// The CSS the theme adds to its style sheets for the dashboard, the
// instructions and the training portal.
export const THEME_TOKEN_STYLES = {
  dashboard: `:root { --educates-color-accent: ${ACCENT}; }
div#terminate-session-dialog { background-color: ${BRAND}; }
${UNSET_ROLE_RULES}`,
  instructions: `:root { --educates-color-accent: ${ACCENT}; --educates-page-background: ${PAGE}; }
.header.page-navbar.bg-primary { background-color: ${BRAND} !important; }
${UNSET_ROLE_RULES}`,
  portal: `:root { --educates-color-accent: ${ACCENT}; }
.navbar.bg-dark { background-color: ${BRAND} !important; }
${UNSET_ROLE_RULES}`,
};

// Each check names the page holding the element, what the element follows,
// the element, its selector, the property read and the colour expected. An
// optional element may be missing from the page, as the table of contents
// shows other pages' steps only when the workshop has more than one page. A
// probe is an element the check adds to the page, with the selector's class,
// and takes away once it has read it.
export const THEME_TOKEN_CHECKS = [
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
  ...["dashboard", "instructions"].flatMap((page) =>
    UNSET_ROLES.map(({ role, declared }) => ({
      page,
      what: `Educates' value of the role token --educates-color-${role}, which the theme leaves unset`,
      element: `element the theme's rule colours with --educates-color-${role}`,
      selector: `.${probeClass(role)}`,
      probe: true,
      property: "background-color",
      expected: declared,
    })),
  ),
];

// checkThemeTokens reads, for each check, the computed colour of its element
// in the dashboard's page or in the instructions' frame within it, or null
// when the page lacks the element.
export async function checkThemeTokens(page, log) {
  const { frame } = await settledInstructionsFrame(page);
  const results = [];
  for (const check of THEME_TOKEN_CHECKS) {
    const target = check.page === "dashboard" ? page : frame;
    if (!target) {
      results.push({ ...check, error: "no instructions frame was found" });
      continue;
    }
    results.push(await readTokenCheck(target, check));
  }
  log("theme-tokens", { results: results.map(({ page, selector, expected, actual, error }) => ({ page, selector, expected, actual, error })) });
  return results;
}

// readTokenCheck reads the computed colour of a check's element in target, a
// page or a frame, adding a probe's element for the reading, and returns the
// check with the colour as actual, null when target lacks the element, or
// with the error that kept it from being read.
export async function readTokenCheck(target, check) {
  const seen = await target
    .evaluate(({ selector, property, probe }) => {
      if (probe) {
        const el = document.createElement("div");
        el.className = selector.slice(1);
        el.hidden = true;
        document.body.appendChild(el);
        const value = getComputedStyle(el).getPropertyValue(property);
        el.remove();
        return value;
      }
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el).getPropertyValue(property) : null;
    }, check)
    .then((actual) => ({ actual }))
    .catch((e) => ({ error: String(e.message || e).slice(0, 200) }));
  return { ...check, ...seen };
}

// themeTokenProblems describes each check whose element was missing, could
// not be read, or showed another colour than expected.
export function themeTokenProblems(results) {
  const problems = [];
  for (const r of results) {
    if (r.error) {
      problems.push(`theme tokens: the ${r.page} could not be read to check ${r.what}: ${r.error}`);
    } else if (r.actual === null) {
      if (!r.optional) problems.push(`theme tokens: the ${r.page} ${shows(r.page)} no ${r.element} (${r.selector}) to check ${r.what} on`);
    } else if (r.actual !== r.expected) {
      problems.push(
        `theme tokens: ${possessive(r.page)} ${r.element} (${r.selector}) does not follow ${r.what}: its ${r.property} is ${r.actual}, not ${r.expected}`,
      );
    }
  }
  return problems;
}

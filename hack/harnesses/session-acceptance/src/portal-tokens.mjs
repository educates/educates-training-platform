// The check that the training portal's catalogue follows the theme tokens
// the run's website theme sets in its training-portal.css, as theme-tokens.mjs
// checks the workshop dashboard and the instructions. The theme sets the
// accent role token, which the button starting a workshop follows, styles
// the portal's bar by Educates' classes with !important, which has to win over
// the header role token the bar otherwise takes, and has rules of its own
// reading role tokens it leaves unset, which have to get the values Educates
// declares, the same as the dashboard's.

import { preferLightScheme } from "./browser.mjs";
import { ACCENT_SEEN, BRAND_SEEN, UNSET_ROLES, probeClass, readTokenCheck } from "./theme-tokens.mjs";

// Each check names the page holding the element, what the element follows,
// the element, its selector, the property read and the colour expected, as
// THEME_TOKEN_CHECKS do.
export const PORTAL_TOKEN_CHECKS = [
  {
    page: "catalogue",
    what: "the role token --educates-color-accent",
    element: "button starting a workshop",
    selector: ".start-workshop",
    property: "background-color",
    expected: ACCENT_SEEN,
  },
  {
    page: "catalogue",
    what: "the theme's rule on .navbar.bg-dark",
    element: "bar",
    selector: "nav.navbar",
    property: "background-color",
    expected: BRAND_SEEN,
  },
  ...UNSET_ROLES.map(({ role, declared }) => ({
    page: "catalogue",
    what: `Educates' value of the role token --educates-color-${role}, which the theme leaves unset`,
    element: `element the theme's rule colours with --educates-color-${role}`,
    selector: `.${probeClass(role)}`,
    probe: true,
    property: "background-color",
    expected: declared,
  })),
];

// checkPortalTokens opens the portal's catalogue in a browser context of its
// own, whose system prefers light, and reads, for each check, the computed
// colour of its element, or null when the catalogue lacks the element. The
// test portal's registration is anonymous, so its index page signs a new
// user in and shows the catalogue, which lists every running environment.
export async function checkPortalTokens({ browser, portalUrl, log }) {
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await preferLightScheme(page);
    await page.goto(`${portalUrl}/`, { waitUntil: "load", timeout: 120_000 });
    await page.waitForSelector(".start-workshop", { timeout: 30_000 }).catch(() => {});
    const results = [];
    for (const check of PORTAL_TOKEN_CHECKS) results.push(await readTokenCheck(page, check));
    log("portal-tokens", { url: page.url().split("?")[0], results: results.map(({ selector, expected, actual, error }) => ({ selector, expected, actual, error })) });
    return results;
  } catch (e) {
    const error = String(e.message || e).slice(0, 200);
    log("portal-tokens", { error });
    return PORTAL_TOKEN_CHECKS.map((check) => ({ ...check, error }));
  } finally {
    await context.close().catch(() => {});
  }
}

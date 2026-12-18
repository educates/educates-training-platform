// The titles in the bar of the instructions: the workshop's title right of
// the home button, and the page's title, which shows only once the page's
// heading has scrolled out of sight under the bar.

import { loadInstructionPage } from "./browser.mjs";
import { sleep } from "./timing.mjs";
import { isPlainObject } from "./validation.mjs";

const PAGE_KEYS = ["workshop", "page"];

// readHeaderTitleChecks reads a fixture's headerTitles, which maps the slug
// of each page to the titles its bar shows: workshop, the workshop's title,
// and page, the page's title, the name the table of contents gives the page.
// It returns the checks as a list, a page each, with the titles expected.
export function readHeaderTitleChecks(value) {
  if (value === undefined) return [];
  if (!isPlainObject(value)) throw new Error("headerTitles must map page slugs to the titles the bar shows on the page");
  return Object.entries(value).map(([page, titles]) => {
    const where = `headerTitles[${JSON.stringify(page)}]`;
    if (!isPlainObject(titles)) throw new Error(`${where} must map ${PAGE_KEYS.join(" and ")} to the titles the bar shows`);
    for (const key of Object.keys(titles)) {
      if (!PAGE_KEYS.includes(key)) throw new Error(`${where} has no key ${key}, only ${PAGE_KEYS.join(", ")}`);
    }
    return {
      page,
      expected: {
        workshop: title(titles.workshop, `${where}.workshop`, "the workshop's title"),
        page: title(titles.page, `${where}.page`, "the page's title"),
      },
    };
  });
}

function title(value, where, what) {
  if (typeof value !== "string" || !value) throw new Error(`${where} must be ${what}, not ${JSON.stringify(value)}`);
  return value;
}

// headerTitleProblems says, for each page checked, what of the titles its bar
// showed was not as expected, a problem for each.
export function headerTitleProblems(results) {
  return results.flatMap((r) => pageProblems(r).map((p) => `bar titles: ${p}`));
}

function pageProblems(r) {
  if (r.error) return [`${r.page} was not checked: ${r.error}`];
  const { expected, observed: o } = r;
  const workshop = `the workshop's title on ${r.page}`;
  const page = `the page's title on ${r.page}`;
  const out = o.headingOutOfSight;
  return [
    ...(o.workshop.shown ? [] : [`${workshop} does not show`]),
    ...(o.workshop.text === expected.workshop ? [] : [`${workshop} is ${JSON.stringify(o.workshop.text)}, not ${JSON.stringify(expected.workshop)}`]),
    ...(o.workshop.rightOfHome ? [] : [`${workshop} is not right of the home button`]),
    ...(o.workshop.colour === o.workshop.headerColour ? [] : [`${workshop} is ${o.workshop.colour}, not the header's text colour, ${o.workshop.headerColour}, which the home icon has`]),
    ...(o.headingInView.shown ? [`${page} showed while the heading was in view`] : []),
    ...(o.headingPartlyInView.shown ? [`${page} showed while the last of the heading was in view`] : []),
    ...(out.shown ? [] : [`${page} did not show once the heading was out of sight`]),
    ...(out.text === expected.page ? [] : [`${page} is ${JSON.stringify(out.text)}, not ${JSON.stringify(expected.page)}`]),
    ...(out.text === out.tocName ? [] : [`${page} is ${JSON.stringify(out.text)}, not the table of contents' name for the page, ${JSON.stringify(out.tocName)}`]),
    ...(o.headingBackInView.shown ? [`${page} still showed once the last of the heading was back in view`] : []),
    ...tooltipProblems(r.page, expected, o.tooltip),
  ];
}

function tooltipProblems(page, expected, tooltip) {
  if (tooltip === null || tooltip === undefined) return [`the titles on ${page} showed no tooltip`];
  if (tooltip.includes(expected.workshop) && tooltip.includes(expected.page)) return [];
  return [`the tooltip of the titles on ${page}, ${JSON.stringify(tooltip)}, does not give both titles in full`];
}

// headerTitleLines reports, for each page checked, the titles its bar showed,
// and whether the page's title showed only once the heading was out of
// sight.
export function headerTitleLines(results) {
  return results.map((r) => {
    if (r.error) return `- Bar titles on ${r.page}: not checked: ${r.error}`;
    const o = r.observed;
    const out = o.headingOutOfSight;
    const inView = o.headingInView.shown || o.headingPartlyInView.shown || o.headingBackInView.shown;
    const lines = `${o.headingLines} ${o.headingLines === 1 ? "line" : "lines"}`;
    return (
      `- Bar titles on ${r.page}: the workshop's title ${quoted(o.workshop.shown ? o.workshop.text : null)}, ` +
      `the page's title ${quoted(out.shown ? out.text : null)} once the heading, of ${lines}, was out of sight, ` +
      `${inView ? "shown" : "hidden"} while any of it showed, tooltip ${quoted(o.tooltip)}, ` +
      `${headerTitleProblems([r]).length ? "NOT as expected" : "as expected"}`
    );
  });
}

function quoted(text) {
  return text === null || text === undefined ? "none" : JSON.stringify(text);
}

const TITLES = ".page-navbar .header-titles";
const WORKSHOP_TITLE = ".page-navbar .header-workshop-title";
const PAGE_TITLE = ".page-navbar .header-page-title";
const HEADING = ".page-content > h1.title";

// How much of the heading the check leaves in view, or scrolls past, the
// instructions' scroll area having its top edge under the bar.
const LAST_OF_HEADING_PX = 4;

// checkHeaderTitles checks the titles the bar of the instructions shows on
// each page the checks name, in the instructions the dashboard page shows.
// Each page is loaded afresh, with the state the instructions keep for the
// browser tab cleared, so that it opens at its top. The check reads the
// workshop's title, then scrolls the instructions so that only the last few
// pixels of the page's heading show, then so that none of it shows, and back
// again, reading each time whether the page's title shows. It then rests the
// pointer on the titles for their tooltip.
export async function checkHeaderTitles(page, checks, log) {
  const results = [];
  for (const check of checks) {
    const result = { page: check.page, expected: check.expected };
    try {
      const frame = await loadInstructionPage(page, check.page, { fresh: true });
      const observed = {};
      observed.workshop = await frame.evaluate(readWorkshopTitle, { title: WORKSHOP_TITLE });
      observed.headingLines = await frame.evaluate(readHeadingLines, { heading: HEADING });
      observed.headingInView = await pageTitleAfter(frame, false);
      await scrollHeadingTo(frame, LAST_OF_HEADING_PX);
      observed.headingPartlyInView = await pageTitleAfter(frame, false);
      await scrollHeadingTo(frame, -LAST_OF_HEADING_PX);
      observed.headingOutOfSight = await pageTitleAfter(frame, true);
      await scrollHeadingTo(frame, LAST_OF_HEADING_PX);
      observed.headingBackInView = await pageTitleAfter(frame, false);
      observed.tooltip = await hoverTooltip(frame, TITLES);
      await page.mouse.move(0, 0);
      result.observed = observed;
    } catch (e) {
      result.error = String(e.message || e).slice(0, 300);
    }
    log("header-titles", result);
    results.push(result);
  }
  return results;
}

// readWorkshopTitle reads, in the instructions' frame, the text of the
// workshop's title, whether it shows, whether it sits right of the home
// button on the same line, and its colour beside that of the home icon,
// which takes the header's text colour.
function readWorkshopTitle({ title }) {
  const el = document.querySelector(title);
  const home = document.querySelector("#header-goto-home");
  const icon = home && home.querySelector(".fa-home");
  const headerColour = icon ? getComputedStyle(icon).color : null;
  if (!el) return { text: null, shown: false, rightOfHome: false, colour: null, headerColour };
  const t = el.getBoundingClientRect();
  const h = home ? home.getBoundingClientRect() : null;
  return {
    text: el.textContent.trim(),
    shown: el.checkVisibility() && t.width > 0,
    rightOfHome: !!h && t.left >= h.right - 0.5 && t.top < h.bottom && t.bottom > h.top,
    colour: getComputedStyle(el).color,
    headerColour,
  };
}

function readHeadingLines({ heading }) {
  const el = document.querySelector(heading);
  if (!el) throw new Error("the page has no heading");
  return Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
}

// scrollHeadingTo scrolls the instructions until the bottom of the page's
// heading is px below the top edge of their scroll area, or above it for a
// negative px, failing when the page is too short to scroll that far.
async function scrollHeadingTo(frame, px) {
  const reached = await frame.evaluate(
    ({ heading, px }) => {
      const main = document.querySelector(".main-content");
      const el = document.querySelector(heading);
      const below = () => el.getBoundingClientRect().bottom - main.getBoundingClientRect().top;
      main.scrollTo({ top: main.scrollTop + below() - px, behavior: "instant" });
      return below();
    },
    { heading: HEADING, px },
  );
  if (Math.abs(reached - px) > 1) throw new Error(`the page is too short to scroll its heading's bottom to ${px}px below the bar, it stops at ${Math.round(reached)}px`);
}

// pageTitleAfter reads the page's title once the bar has had time to follow
// the scroll: as soon as it shows, when it is expected to, and otherwise
// after a moment in which it should not have.
async function pageTitleAfter(frame, expectShown) {
  if (!expectShown) {
    await sleep(600);
    return { shown: (await readPageTitle(frame)).shown };
  }
  const deadline = Date.now() + 3000;
  for (;;) {
    const seen = await readPageTitle(frame);
    if (seen.shown || Date.now() > deadline) return seen;
    await sleep(100);
  }
}

// readPageTitle reads whether the page's title shows, its text, and the name
// the table of contents gives the current page.
function readPageTitle(frame) {
  return frame.evaluate(
    ({ title }) => {
      const el = document.querySelector(title);
      const toc = document.querySelector("#table-of-contents li.page.active a");
      return {
        shown: !!el && el.checkVisibility() && el.getBoundingClientRect().width > 0,
        text: el ? el.textContent.trim() : null,
        tocName: toc ? toc.textContent.trim() : null,
      };
    },
    { title: PAGE_TITLE },
  );
}

// hoverTooltip rests the pointer on the titles and returns the text of the
// tooltip they show, which Bootstrap shows half a second after the pointer
// enters, or null for none.
async function hoverTooltip(frame, selector) {
  const el = await frame.$(selector);
  if (!el) return null;
  await el.hover();
  const deadline = Date.now() + 3000;
  for (;;) {
    const shown = await el.evaluate((t) => {
      const id = t.getAttribute("aria-describedby");
      const tip = id ? document.getElementById(id) : null;
      return tip && tip.classList.contains("show") ? (tip.querySelector(".tooltip-inner")?.textContent ?? null) : null;
    });
    if (shown !== null || Date.now() > deadline) return shown;
    await sleep(100);
  }
}

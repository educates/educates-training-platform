// The probes the checks of the colour modes share, the workshop dashboard's
// and the training portal's: the colour mode menu, which both show from the
// same markup, read and driven as the workshop user does; the cookie the
// choice is stored in; the first mode each document of a page sets; and the
// colours of elements read in dark mode. Each probe comes with the problems
// it finds.

import { possessive, shows } from "./page-names.mjs";
import { sleep } from "./timing.mjs";
import { shownTooltip } from "./tooltips.mjs";

// The menu's tooltip and items, and the icon its button shows for each
// choice.
const TOOLTIP = "Light or dark mode";
const ITEMS = ["Light", "Dark", "System"];
const ICONS = { light: "fa-sun", dark: "fa-moon", system: "fa-circle-half-stroke" };

// The name of the cookie the menu stores the choice in.
const COOKIE = "educates-color-mode";

// The background Educates gives a page in dark mode, as an element read in
// dark mode has to have it exactly where the website theme leaves it unset.
export const EDUCATES_DARK_PAGE = {
  background: "rgb(13, 17, 23)",
  what: "Educates' dark background, rgb(13, 17, 23), which the website theme leaves unset",
};

// The relative luminance, from 0 for black to 1 for white, below which a
// background is dark, and above which a text colour is light.
const DARK_BACKGROUND = 0.2;
const LIGHT_TEXT = 0.4;

// menuProblems says how a menu differs, when, from the colour mode menu
// placed where where says, as its page's reader found it, showing choice.
export function menuProblems(menu, choice, when, where) {
  const problems = [];
  if (menu.open) problems.push(`the menu is open ${when}, before anything was chosen`);
  if (!menu.placed) problems.push(`the menu is not ${where}`);
  if (menu.tooltip !== TOOLTIP) problems.push(`the menu's button shows the tooltip ${JSON.stringify(menu.tooltip)}, not ${JSON.stringify(TOOLTIP)}`);
  if (menu.label !== TOOLTIP) problems.push(`the menu's button has the label ${JSON.stringify(menu.label)}, not ${JSON.stringify(TOOLTIP)}`);
  const texts = menu.items.map((i) => i.text);
  if (JSON.stringify(texts) !== JSON.stringify(ITEMS)) problems.push(`the menu offers ${JSON.stringify(texts)}, not ${JSON.stringify(ITEMS)}`);
  problems.push(...choiceProblems(menu, choice, when));
  return problems;
}

// chosenProblems says how the menu, once choice was chosen from it, differs
// from a closed menu showing that choice.
export function chosenProblems(menu, choice) {
  const when = `once ${ITEMS.find((i) => i.toLowerCase() === choice)} was chosen`;
  return [...(menu.open ? [`the menu stays open ${when}`] : []), ...choiceProblems(menu, choice, when)];
}

// choiceProblems says how the menu's checks and icon differ from those of
// choice, when.
function choiceProblems(menu, choice, when) {
  const problems = checkProblems(menu, choice, when);
  if (menu.icon !== ICONS[choice]) problems.push(`the menu's button shows ${menu.icon ?? "no icon"}, not ${ICONS[choice]}, ${when}`);
  return problems;
}

// checkProblems says how the items the menu checks, for screen readers and
// with the check it shows, differ from the choice alone.
function checkProblems(menu, choice, when) {
  const checked = names(menu.items.filter((i) => i.checked).map((i) => i.mode));
  const shown = names(menu.items.filter((i) => i.checkShown).map((i) => i.mode));
  const problems = [];
  if (checked !== choice) problems.push(`the menu checks ${checked}, not ${choice}, ${when}`);
  if (shown !== checked) problems.push(`the menu shows its check by ${shown}, but checks ${checked} for screen readers, ${when}`);
  return problems;
}

function names(modes) {
  return modes.length ? modes.join(" and ") : "nothing";
}

// cookieProblems says how the cookie storing the choice of Dark, read once
// it was chosen, is not on the ingress domain or not as the protocol needs.
export function cookieProblems({ dark: { cookie }, domain, protocol }) {
  if (!cookie) return ["the choice of Dark is stored in no cookie"];
  const problems = [];
  if (cookie.value !== "dark") problems.push(`the choice of Dark is stored as ${JSON.stringify(cookie.value)}`);
  if (cookie.domain.replace(/^\./, "") !== domain) problems.push(`the choice is stored in a cookie on ${cookie.domain}, not on the ingress domain ${domain}`);
  const wanted = protocol === "https" ? { sameSite: "None", secure: true, text: "SameSite=None and Secure" } : { sameSite: "Lax", secure: false, text: "SameSite=Lax" };
  if (cookie.sameSite !== wanted.sameSite || cookie.secure !== wanted.secure) {
    problems.push(`the choice's cookie is SameSite=${cookie.sameSite} and ${cookie.secure ? "Secure" : "not Secure"}, not ${wanted.text} as over ${protocol}`);
  }
  return problems;
}

// colorProblems says how an element read in dark mode is not dark: a light
// background, a dark text colour, or a background other than the exact one
// its entry in elements, the list it was read from, gives it.
export function colorProblems(c, elements) {
  if (c.missing) return [`the ${c.page} ${shows(c.page)} no ${c.element} (${c.selector}) to read in dark mode`];
  const name = `${possessive(c.page)} ${c.element}`;
  const problems = [];
  if (c.background === null || !(luminance(c.background) < DARK_BACKGROUND)) {
    problems.push(c.background === null ? `${name} has no background in dark mode` : `${name} has the background ${c.background} in dark mode, not a dark one`);
  }
  if (c.text !== undefined) {
    if (c.text === null) problems.push(`${name} has no text colour in dark mode`);
    else if (!(luminance(c.text) > LIGHT_TEXT)) problems.push(`${name} has the text colour ${c.text} in dark mode, not a light one`);
  }
  const exact = elements.find((e) => e.page === c.page && e.element === c.element)?.exact;
  if (exact && c.background !== exact.background) problems.push(`${name} has the background ${c.background} in dark mode, not ${exact.what}`);
  return problems;
}

// luminance returns the relative luminance of an opaque colour as
// getComputedStyle gives it, rgb() or rgba() with channels from 0 to 255, or
// color(srgb ...) with channels from 0 to 1, as for a color-mix() colour. It
// returns NaN for a transparent colour or another form.
export function luminance(colour) {
  const value = colour ?? "";
  let channels = null;
  let alpha;
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgb) {
    channels = [rgb[1], rgb[2], rgb[3]].map((v) => Number(v) / 255);
    alpha = rgb[4];
  }
  const srgb = /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(value);
  if (srgb) {
    channels = [srgb[1], srgb[2], srgb[3]].map(Number);
    alpha = srgb[4];
  }
  if (!channels || (alpha !== undefined && Number(alpha) === 0)) return NaN;
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// readMenu reads the colour mode menu of a page: whether it shows and
// whether it is open, the button's label and icon, and each item with
// whether it is checked, for screen readers and by the check it shows. Where
// the menu sits is each page's own, which its check reads as placed.
export function readMenu(page) {
  return page.evaluate((icons) => {
    const menu = document.getElementById("color-mode-menu");
    const button = document.getElementById("color-mode-button");
    if (!menu || !button || button.offsetParent === null) return { shown: false };
    return {
      shown: true,
      open: button.getAttribute("aria-expanded") === "true" || !!menu.querySelector(".dropdown-menu.show"),
      label: button.getAttribute("aria-label"),
      icon: [...(button.querySelector(".fa")?.classList ?? [])].find((c) => icons.includes(c)) ?? null,
      items: [...menu.querySelectorAll("[data-color-mode]")].map((item) => ({
        text: item.textContent.trim(),
        mode: item.dataset.colorMode,
        checked: item.getAttribute("aria-checked") === "true",
        checkShown: !!item.querySelector(".color-mode-check:not(.invisible)"),
      })),
    };
  }, Object.values(ICONS));
}

// readTooltip rests the pointer on the menu's button, and returns the text
// of the tooltip shown once Bootstrap's delay has passed and the tooltip of
// any button the pointer rested on before has faded, or null for none. It
// then moves the pointer away from the bar.
export async function readTooltip(page) {
  await page.hover("#color-mode-button");
  await sleep(1000);
  const tooltip = await shownTooltip(page);
  await page.mouse.move(1000, 600);
  await sleep(400);
  return tooltip;
}

// choose opens the menu and chooses mode, as the workshop user does, and
// waits for the page to follow. The pointer moves onto the menu's button
// first, and waits there for the tooltip of a button it rested on before,
// such as the dashboard's full screen button, which can show over the menu's
// button, to fade. With the menu open, the pointer rests on the button past
// the tooltip's delay, and choose returns the text of the tooltip then shown
// over the menu, or null for none.
export async function choose(page, mode) {
  await page.hover("#color-mode-button");
  await sleep(400);
  await page.click("#color-mode-button");
  const item = `#color-mode-menu .dropdown-menu.show [data-color-mode="${mode}"]`;
  await page.waitForSelector(item, { visible: true, timeout: 5000 });
  await sleep(800);
  const tooltipOverMenu = await shownTooltip(page);
  await page.hover(item);
  await sleep(200);
  await page.click(item);
  await sleep(1000);
  return tooltipOverMenu;
}

// preferSystem has the system, as the page sees it, prefer scheme, and waits
// for the page to follow.
export async function preferSystem(page, scheme) {
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await sleep(1000);
}

// readCookie reads the cookie the choice is stored in, from the cookies of
// the page's browser context, or null for none.
export async function readCookie(page) {
  const cookie = (await page.browserContext().cookies()).find((c) => c.name === COOKIE);
  return cookie ? { value: cookie.value, domain: cookie.domain, sameSite: cookie.sameSite ?? null, secure: cookie.secure } : null;
}

// recordFirstMode has page record, in each document it loads from then on,
// its frames' included, the first mode set on the document and whether its
// body had begun by then: a mode set before the body begins is set before
// the first paint. It returns the function that stops the recording.
export async function recordFirstMode(page) {
  const { identifier } = await page.evaluateOnNewDocument(() => {
    window.sessionAcceptanceColorMode = { mode: null, beforeBody: null };
    new MutationObserver((records, observer) => {
      const mode = document.documentElement?.getAttribute("data-bs-theme");
      if (!mode) return;
      window.sessionAcceptanceColorMode = { mode, beforeBody: !document.body };
      observer.disconnect();
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-bs-theme"] });
  });
  return () => page.removeScriptToEvaluateOnNewDocument(identifier).catch(() => {});
}

// readFirstMode reads the mode of the document of target, a page or a
// frame, and whether, as recordFirstMode recorded, its first mode was set
// before its body began.
export function readFirstMode(target) {
  return target.evaluate(() => ({
    mode: document.documentElement.getAttribute("data-bs-theme"),
    beforeBody: window.sessionAcceptanceColorMode?.beforeBody ?? null,
  }));
}

// readColors reads the background, and the text colour where asked, of each
// of elements, each naming the page holding it, its selector, and whether
// its text colour is read too. An element of the instructions is read in the
// instructions in the dashboard's frame, and any other in the page itself.
export function readColors(page, elements) {
  return page.evaluate(
    (elements) => {
      let frame = null;
      try {
        frame = document.getElementById("workshop-iframe")?.contentDocument ?? null;
      } catch {}
      return elements.map(({ page, element, selector, text }) => {
        const el = (page === "instructions" ? frame : document)?.querySelector(selector);
        if (!el) return { page, element, selector, missing: true };
        const style = getComputedStyle(el);
        return { page, element, selector, background: style.backgroundColor, ...(text ? { text: style.color } : {}) };
      });
    },
    elements.map(({ page, element, selector, text }) => ({ page, element, selector, text })),
  );
}

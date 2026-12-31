// The previewed pages: that they load, and that the tuner finds the components
// on them.

import type { Mode } from "../../lib/color-modes.ts";
import { components, type Page } from "../../lib/components.ts";
import type { Given, Step } from "../steps.ts";
import { accent, shared } from "../theme.ts";
import { buttonOf, type TunerPage } from "../tuner-page.ts";

export const pages: Step[] = [
  { name: "The previews load in both modes, with the Theme", run: load },
  { name: "The selectors of every component match an element", run: matchSelectors },
  { name: "A click on a page selects its component, and outlines it", run: selectByClick },
  { name: "The keyboard selects a component, whose button keeps the focus", run: selectByKeyboard },
  { name: "A page can be used while a click doesn't select", run: useThePage },
  { name: "Each switch shows a part of a page which is usually hidden", run: showParts },
];

const modes = ["light", "dark"] as const;

// Each preview is a page of Educates, held in its mode, with the Theme's values
// on it. What goes wrong in the web browser is reported with every step.
async function load({ tuner, mistake }: Given): Promise<void> {
  const shown = await tuner.shown();
  for (const { title, mode, page, frame } of shown) {
    if (!page) {
      mistake(`${title} isn't a page of Educates: ${await frame.evaluate(() => document.body.innerText)}`);
      continue;
    }
    const has = await frame.evaluate((accent) => {
      const { documentElement } = document;
      return {
        mode: documentElement.dataset.bsTheme,
        accent: getComputedStyle(documentElement).getPropertyValue(accent),
      };
    }, accent);
    if (has.mode !== mode) mistake(`${title} is in ${has.mode} mode`);
    const { [accent]: expected } = shared[mode];
    if (has.accent !== expected) mistake(`${title} has the accent ${has.accent}, not the Theme's ${expected}`);
  }
  for (const page of new Set(components.flatMap(({ selectors }) => Object.keys(selectors) as Page[]))) {
    for (const mode of modes) {
      if (shown.some((each) => each.page === page && each.mode === mode)) continue;
      mistake(`no preview of the ${page} is shown in ${mode} mode`);
    }
  }
}

// Every selector of the component map, on each page and in each mode it is for.
const allSelectors = components.flatMap(({ label, selectors }) =>
  Object.entries(selectors).flatMap(([page, own]) =>
    modes.flatMap((mode) => own.map((selector) => ({ label, page, mode, selector }))),
  ),
);

// One of the previews of a page has to have an element which a selector finds.
// An element which the page hides counts, since the page still has it. Some are
// only added a while after the page has loaded, such as the hint to click on an
// action, after 5.5 seconds.
async function matchSelectors({ tuner }: Given): Promise<void> {
  const shown = await tuner.shown();
  const unmatched = async () => {
    const found = allSelectors.map(async ({ label, page, mode, selector }) => {
      const matches = shown
        .filter((each) => each.page === page && each.mode === mode)
        .map(({ frame }) => frame.evaluate((selector) => document.querySelector(selector) !== null, selector));
      if ((await Promise.all(matches)).includes(true)) return [];
      return [`${label}: ${selector} matches no element on the ${page} in ${mode} mode`];
    });
    return (await Promise.all(found)).flat();
  };
  await tuner.until(unmatched, (left) => left.length === 0, (left) => left.join("\n"), 15);
}

// Elements of the pages, with the component a click on each is to select. No two
// which follow one another are of the same component.
const clicked = [
  { view: "Workshop dashboard", selector: "#editor-tab", component: "Tabs" },
  { view: "Workshop dashboard", selector: ".xterm-screen", component: "Terminal" },
  { view: "Workshop dashboard", selector: "#countdown-timer", component: "Dashboard bar and its buttons" },
  { view: "Workshop dashboard", inside: true, selector: ".admonition.note p", component: "Note" },
  { view: "Workshop instructions", selector: "[data-action-result='success'] .clickable-action__title", component: "Action succeeded" },
  { view: "Workshop instructions", selector: ".clickable-action__run", component: "Action icons and hint" },
  { view: "Workshop instructions", selector: "p > code", component: "Inline code" },
  { view: "Workshop instructions", selector: "p > a", component: "Links" },
  { view: "Workshop instructions", selector: ".bottom-bar-step-ring", component: "Bottom bar and step ring" },
  { view: "Portal catalogue", selector: ".navbar .text-white", component: "Portal bar" },
  { view: "Portal catalogue", selector: ".card-text", component: "Catalogue cards" },
  { view: "Portal login", selector: "#id_username", component: "Form fields" },
  { view: "Portal registration", selector: ".btn-primary", component: "Primary buttons" },
  { view: "Portal finished page", selector: "h1", component: "Headings" },
  { view: "Session cover", selector: "#startup-cover-panel-message", component: "Startup cover" },
];

const titleOf = (view: string, mode: Mode, inside = false) => `${view}, ${mode}${inside ? ", the page in it" : ""}`;

async function selectByClick({ tuner, mistake }: Given): Promise<void> {
  for (const mode of modes) {
    for (const { view, inside, selector, component } of clicked) {
      const title = titleOf(view, mode, inside);
      try {
        await tuner.clickIn(title, selector);
        await isSelected(tuner, component, `after a click on ${selector} in ${title}`);
        for (const other of modes) await isOutlined(tuner, titleOf(view, other, inside), selector, component);
      } catch (error) {
        mistake((error as Error).message);
      }
    }
  }
}

function isSelected(tuner: TunerPage, component: string, when: string): Promise<string> {
  return tuner.until(
    () => tuner.selected(),
    (selected) => selected === component,
    (selected) => `the tuner has ${selected} selected ${when}, not ${component}`,
  );
}

// Whether an element, or one around it, is outlined.
async function isOutlined(tuner: TunerPage, title: string, selector: string, component: string): Promise<void> {
  const frame = await tuner.preview(title);
  const outlined = () =>
    frame.evaluate((selector) => {
      let around = [...document.querySelectorAll(selector)].find((element) => element.checkVisibility()) ?? null;
      while (around && getComputedStyle(around).outlineStyle !== "dashed") around = around.parentElement;
      return around !== null;
    }, selector);
  await tuner.until(outlined, (is) => is, () => `${title}: ${selector} isn't outlined while ${component} is selected`);
}

async function selectByKeyboard({ tuner }: Given): Promise<void> {
  const button = buttonOf("Menus");
  await tuner.focus(button);
  const presses = [
    ["Enter", "Menus"],
    ["Space", "All tokens"],
    ["Space", "Menus"],
  ] as const;
  for (const [key, selected] of presses) {
    await tuner.press(key);
    await isSelected(tuner, selected, `after ${key} on the button of Menus`);
    if (!(await tuner.hasFocus(button))) throw new Error(`the button of Menus loses the focus after ${key}`);
  }
}

// A link is followed in the preview it is in alone, and selects nothing.
async function useThePage({ tuner }: Given): Promise<void> {
  await tuner.click("#picking");
  await tuner.settled(false);
  const title = "Workshop instructions, dark";
  const path = async () => (await tuner.preview(title)).evaluate(() => location.pathname);
  const before = await path();
  await tuner.clickIn(title, "p > a");
  await tuner.until(
    path,
    (now) => now !== before && now.startsWith("/preview/dark/instructions/"),
    (now) => `${title}: a click on a link leads from ${before} to ${now}`,
  );
  await tuner.settled(false);
  await isSelected(tuner, "All tokens", "after a click on a link of a page");
  await tuner.click("#picking");
  await tuner.settled();
}

// What shows once a part does. The others have the id of an element.
const partSelectors: Record<string, string> = { menu: ".dropdown-menu.show", "page-title": ".header-page-title" };

async function showParts({ tuner, mistake }: Given): Promise<void> {
  const switches = await tuner.partSwitches();
  if (switches.length === 0) throw new Error("the tuner has no such switch");
  for (const { part, view } of switches) {
    for (const isOn of [true, false]) {
      await tuner.click(`input[data-part="${part}"]`);
      for (const mode of modes) {
        const title = titleOf(view, mode);
        await tuner
          .until(
            () => showsPart(tuner, title, part),
            (shows) => shows === isOn,
            () => `${title}: ${part} ${isOn ? "doesn't show once its switch is on" : "still shows once its switch is off"}`,
          )
          .catch((error) => mistake(error.message));
      }
    }
  }
  await tuner.settled();
}

async function showsPart(tuner: TunerPage, title: string, part: string): Promise<boolean> {
  const frame = await tuner.preview(title);
  // A notice is a page of its own, whose path the part has as its id.
  if (part.endsWith("/")) return new URL(frame.url()).pathname.endsWith(part);
  return frame.evaluate(
    (selector) => {
      const found = [...document.querySelectorAll(selector)];
      return found.some((element) => element.checkVisibility({ visibilityProperty: true }));
    },
    partSelectors[part] ?? `#${part}`,
  );
}

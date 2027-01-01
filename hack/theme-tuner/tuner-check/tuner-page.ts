// The tuner's page in the web browser, used as a person does, with the mouse and
// the keyboard.

import { setTimeout as sleep } from "node:timers/promises";
import type { BrowserContext, ElementHandle, Frame, KeyInput, Page as BrowserPage } from "puppeteer-core";
import type { Mode } from "../lib/color-modes.ts";
import type { PageKind } from "../lib/components.ts";

// A previewed page, as it is shown now.
export interface PreviewedPage {
  // How the check names it, such as "Portal login, light".
  title: string;
  mode: Mode;
  // The kind of page, or undefined for an error in place of one.
  page: PageKind | undefined;
  frame: Frame;
}

// How many seconds the tuner is given to show something.
const patience = 10;

// How many steps a drag takes.
const dragSteps = 6;

// The selector of a component's button in the list.
export const buttonOf = (component: string): string => `.group ::-p-aria([name="${component}"][role="button"])`;

// The selector of a control of the editor, by what it is of a token.
export type Control = "Value" | "Colour" | "Opacity" | "Share of the first colour";
export function control(what: Control, token: string, mode: Mode): string {
  return `input[aria-label="${what} of ${token} in ${mode} mode"]`;
}

// The field with the number of a slider.
export const numberOf = (slider: string): string => slider.replace(/"\]$/, ', in percent"]');

// The button which undoes the change of a token, beside its value.
export const undoOf = (token: string, mode: Mode): string => `.value:has(${control("Value", token, mode)}) .line button`;

export class TunerPage {
  // What went wrong in the web browser: errors on its console, and requests
  // which failed.
  readonly problems: string[] = [];
  readonly #page: BrowserPage;
  #meant?: RegExp;

  private constructor(page: BrowserPage) {
    this.#page = page;
    page.on("console", (message) => {
      const text = message.text();
      // The console repeats each request which failed.
      if (message.type() !== "error" || text.startsWith("Failed to load resource")) return;
      this.#problem(`error on the console: ${text}`, message.location()?.url);
    });
    // The stack starts with the message, and says where it was thrown.
    page.on("pageerror", (error) => this.#problem(`error in a script: ${(error as Error).stack ?? error}`));
    page.on("requestfailed", (request) => {
      this.#problem(`failed request: ${request.failure()?.errorText}`, request.url());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) this.#problem(`failed request: status ${response.status()}`, response.url());
    });
    // The tuner asks before it discards every change.
    page.on("dialog", (dialog) => dialog.accept());
  }

  // Opens it in a tab of `context`, and waits until every preview is there.
  static async open(context: BrowserContext, address: string): Promise<TunerPage> {
    const page = await context.newPage();
    const tuner = new TunerPage(page);
    await page.goto(`${address}/`, { waitUntil: "networkidle0", timeout: 60_000 });
    await tuner.settled();
    return tuner;
  }

  // Reads again and again until what is read is right, and gives it, since a page
  // can take a moment to show what it is to. After `seconds` it throws what
  // `problem` makes of the last one, or the reason it couldn't be read, as while a
  // page is being replaced.
  async until<Value>(
    read: () => Promise<Value>,
    isRight: (value: Value) => boolean,
    problem: (last: Value) => string,
    seconds = patience,
  ): Promise<Value> {
    const end = Date.now() + seconds * 1000;
    for (;;) {
      let reason: string;
      try {
        const value = await read();
        if (isRight(value)) return value;
        reason = problem(value);
      } catch (error) {
        reason = (error as Error).message;
      }
      const isClosed = this.#page.isClosed() || !this.#page.browser().connected;
      if (isClosed || Date.now() > end) throw new Error(reason);
      await sleep(50);
    }
  }

  // Loads the page again, as a person does who leaves it and comes back.
  async reload(): Promise<void> {
    await this.#page.reload({ waitUntil: "networkidle0", timeout: 60_000 });
    await this.settled();
  }

  // Leaves out the problems like this one from now on, since it is meant to happen.
  meantProblem(meant: RegExp): void {
    this.#meant = meant;
  }

  // Waits until every preview has loaded and has what the tuner told it, a click
  // in it selecting a component or not.
  async settled(isPicking = true): Promise<void> {
    await this.until(
      async () => {
        const shown = await this.shown();
        const states = shown.map(async ({ title, frame }) => ({ title, state: await frame.evaluate(stateOf, isPicking) }));
        return Promise.all(states);
      },
      (states) => states.length > 0 && states.every(({ state }) => state === "ready"),
      (states) =>
        states.length === 0
          ? "the tuner shows no preview"
          : states.filter(({ state }) => state !== "ready").map(({ title, state }) => `${title}: ${state}`).join("\n"),
      30,
    );
  }

  // The previewed pages, those in a frame of another one included.
  async shown(): Promise<PreviewedPage[]> {
    const elements = await this.#page.$$("#previews .frame:not([hidden]) > iframe");
    const shown: PreviewedPage[] = [];
    for (const element of elements) {
      const frame = await element.contentFrame();
      const title = await element.evaluate(({ title }) => title);
      if (!frame) throw new Error(`${title} has no page`);
      shown.push(await describe(title, frame));
      for (const inner of frame.childFrames()) {
        if (inner.url() !== "about:blank") shown.push(await describe(`${title}, the page in it`, inner));
      }
    }
    return shown;
  }

  // The previewed page with this title.
  async preview(title: string): Promise<Frame> {
    const found = (await this.shown()).find((shown) => shown.title === title);
    if (!found) throw new Error(`${title} isn't shown`);
    return found.frame;
  }

  // Clicks the first element which a selector finds on a previewed page and which
  // shows there.
  async clickIn(title: string, selector: string): Promise<void> {
    const frame = await this.preview(title);
    let before = "";
    const point = await this.until(
      async () => {
        const point = await pointOf(frame, selector);
        const isStill = JSON.stringify(point) === before;
        before = JSON.stringify(point);
        return { ...point, isStill };
      },
      ({ covered, isStill }) => covered === undefined && isStill,
      ({ covered }) => {
        const reason = covered ? `a click there reaches ${covered}` : "it keeps moving";
        return `${title}: ${selector} can't be clicked, since ${reason}`;
      },
    );
    await this.#page.mouse.click(point.x, point.y);
  }

  // The value which each previewed page has for a custom property.
  async values(name: string): Promise<(Omit<PreviewedPage, "frame"> & { value: string })[]> {
    return Promise.all(
      (await this.shown()).map(async ({ frame, ...shown }) => {
        const value = await frame.evaluate(
          (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(),
          name,
        );
        return { ...shown, value };
      }),
    );
  }

  // What the first element a selector finds on a previewed page is styled with.
  async styleIn(title: string, selector: string, property: string): Promise<string> {
    const styleOf = (element: Element, property: string) => getComputedStyle(element).getPropertyValue(property);
    return (await this.preview(title)).$eval(selector, styleOf, property);
  }

  // The colour which the terminals of a previewed dashboard draw text in, for the
  // number a program selects it by. xterm.js keeps it in a stylesheet of its own.
  async terminalColor(title: string, number: number): Promise<string> {
    const frame = await this.preview(title);
    const styles = await frame.$$eval("style", (styles) => styles.map((style) => style.textContent ?? ""));
    const rule = new RegExp(`\\.xterm-fg-${number} \\{ color: ([^;]+);`, "g");
    const colors = new Set(styles.flatMap((style) => [...style.matchAll(rule)].map(([, color]) => color)));
    return [...colors].join(" and ") || "in no stylesheet";
  }

  // Selects a component in the list.
  async select(component: string): Promise<void> {
    await this.click(buttonOf(component));
  }

  // Clicks an element of the tuner's own page.
  async click(selector: string): Promise<void> {
    await (await this.#element(selector)).click();
  }

  // Writes a text in place of the one in a field, and then presses a key, if one
  // is given. The field changes its token once it is left, or on Enter.
  async type(field: string, text: string, key?: KeyInput): Promise<void> {
    await (await this.#element(field)).click({ count: 3 });
    await this.#page.keyboard.type(text);
    if (key) await this.press(key);
  }

  // Drags a slider to a percentage in steps, and gives where it was after each.
  async drag(slider: string, to: number): Promise<number[]> {
    const element = await this.#element(slider);
    await element.scrollIntoView();
    const from = Number(await this.valueOf(slider));
    const box = await element.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    });
    // Chrome's thumb is 16 pixels wide, and stays within the slider.
    const thumb = 16;
    const at = (percent: number) => box.x + thumb / 2 + ((box.width - thumb) * percent) / 100;
    const y = box.y + box.height / 2;
    const went: number[] = [];
    await this.#page.mouse.move(at(from), y);
    await this.#page.mouse.down();
    for (let step = 1; step <= dragSteps; step += 1) {
      await this.#page.mouse.move(at(from + ((to - from) * step) / dragSteps), y);
      went.push(Number(await this.valueOf(slider)));
    }
    await this.#page.mouse.up();
    return went;
  }

  async press(key: KeyInput): Promise<void> {
    await this.#page.keyboard.press(key);
  }

  // What a control of the tuner's own page holds.
  async valueOf(control: string): Promise<string> {
    return (await this.#element(control)).evaluate((control) => (control as HTMLInputElement).value);
  }

  // The text of each element of the tuner's own page which a selector finds and
  // which shows.
  async texts(selector: string): Promise<string[]> {
    return this.#page.$$eval(selector, (elements) =>
      elements.filter((element) => element.checkVisibility()).map(({ textContent }) => textContent ?? ""),
    );
  }

  // Whether an element of the tuner's own page has the focus.
  async hasFocus(selector: string): Promise<boolean> {
    return (await this.#element(selector)).evaluate((element) => element === document.activeElement);
  }

  async focus(selector: string): Promise<void> {
    await (await this.#element(selector)).focus();
  }

  // The component whose tokens are shown, by its label.
  async selected(): Promise<string> {
    return this.#page.$eval("#tokens-title", ({ textContent }) => textContent ?? "");
  }

  // The switches of what a page usually hides, with the title of its preview.
  async partSwitches(): Promise<{ part: string; view: string }[]> {
    return this.#page.$$eval("#previews input[data-part]", (inputs) =>
      inputs.map((input) => ({
        part: input.dataset.part!,
        view: input.closest("section")!.querySelector("h2")!.textContent!,
      })),
    );
  }

  async #element(selector: string): Promise<ElementHandle<HTMLElement>> {
    const element = await this.#page.waitForSelector(selector, { visible: true, timeout: patience * 1000 }).catch(() => null);
    if (!element) throw new Error(`the tuner's page shows no ${selector}`);
    return element as ElementHandle<HTMLElement>;
  }

  #problem(text: string, address?: string): void {
    const problem = address ? `${text}, at ${address}` : text;
    if (!this.#meant?.test(problem)) this.problems.push(problem);
  }
}

async function describe(title: string, frame: Frame): Promise<PreviewedPage> {
  const page = await frame.evaluate(() => document.querySelector<HTMLElement>("script[data-page]")?.dataset.page);
  return { title, mode: title.includes(", light") ? "light" : "dark", page: page as PageKind | undefined, frame };
}

// Runs in a previewed page. The pointer tells whether a click selects there, and
// so whether the page has what the tuner told it.
function stateOf(isPicking: boolean): string {
  if (document.readyState !== "complete") return "still loading";
  if (!document.querySelector("script[data-page]")) return "ready";
  const isTold = (getComputedStyle(document.body).cursor === "crosshair") === isPicking;
  return isTold ? "ready" : `a click ${isPicking ? "doesn't select" : "still selects"} a component`;
}

interface Point {
  x: number;
  y: number;
  // What a click there reaches instead of the element, if anything.
  covered?: string;
}

// Where in the window the middle of an element of a previewed page is, once it
// is scrolled to. The frames are scaled, which Puppeteer's own clicks don't take
// into account.
async function pointOf(frame: Frame, selector: string): Promise<Point> {
  let element: ElementHandle | null = null;
  for (const found of await frame.$$(selector)) {
    if (!element && (await found.evaluate((found) => found.checkVisibility()))) element = found;
  }
  if (!element) throw new Error(`no ${selector} shows on ${new URL(frame.url()).pathname}`);
  let point = await element.evaluate(scrollToMiddle);
  // The frame, and those around it, are elements of a page themselves.
  for (let inner: Frame | null = frame; inner?.parentFrame() && !point.covered; inner = inner.parentFrame()) {
    point = await (await inner.frameElement())!.evaluate(scrollToPoint, point);
  }
  return point;
}

// Runs in a page. Gives the middle of an element's first line.
function scrollToMiddle(element: Element): Point {
  element.scrollIntoView({ block: "center", behavior: "instant" });
  const [box] = element.getClientRects();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const reached = document.elementFromPoint(x, y);
  if (reached && element.contains(reached)) return { x, y };
  return { x, y, covered: reached?.outerHTML.replace(/>[^]*/, ">") ?? "nothing" };
}

// Runs in the page around a frame. Gives where a point in the frame is there.
function scrollToPoint(frame: Element, { x, y }: Point): Point {
  const place = () => {
    const box = frame.getBoundingClientRect();
    const scale = box.width / (frame as HTMLIFrameElement).offsetWidth;
    return { x: box.x + x * scale, y: box.y + y * scale };
  };
  // An element which the frame holds in its place, such as a bar at its bottom,
  // doesn't scroll this page to it.
  if (place().y < 0 || place().y > innerHeight) {
    frame.scrollIntoView({ block: y * 2 < frame.clientHeight ? "start" : "end", behavior: "instant" });
  }
  const point = place();
  const reached = document.elementFromPoint(point.x, point.y);
  return reached === frame ? point : { ...point, covered: reached?.outerHTML.replace(/>[^]*/, ">") ?? "nothing" };
}

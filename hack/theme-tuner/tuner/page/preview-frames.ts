// The previews: each page the server offers, in a frame for each mode it
// offers, light beside dark, and what ties the frames to the tuner.

import type { Mode } from "../../lib/color-modes.ts";
import type { Page } from "../../lib/components.ts";
import type { Shown, Told } from "../previews/messages.ts";
import type { Part, View } from "../previews.ts";
import { changedProperties, offeredModes } from "../values.ts";
import { byId, element } from "./elements.ts";
import type { State } from "./state.ts";

// A preview, as the server lists it.
export interface ListedPreview {
  name: string;
  page: Page;
  views: View[];
  parts: Part[];
}

type Ready = Extract<Told, { tell: "ready" }>;

interface Frame {
  mode: Mode;
  page: Page;
  view: View;
  box: HTMLElement;
  frame: HTMLIFrameElement;
}

// Shows the previews. What it returns shows them again from the start, given
// what the server lists by then.
export function showPreviews(state: State, listed: ListedPreview[]): (listed: ListedPreview[]) => void {
  // The previewed pages which are there, a page in a frame of another one
  // included, by their windows.
  const ready = new Map<Window, Ready>();
  let frames: Frame[] = [];
  const main = byId("previews");

  window.addEventListener("message", ({ source, origin, data }: MessageEvent<Told>) => {
    if (origin !== location.origin || !source) return;
    if (data?.tell === "ready") {
      ready.set(source as Window, data);
      tell(source as Window, data);
    } else if (data?.tell === "picked") {
      state.show({ selected: data.component });
    }
  });
  window.addEventListener("resize", layOut);
  state.listen(() => {
    showModes();
    for (const [frame, about] of ready) {
      if (frame.closed) ready.delete(frame);
      else tell(frame, about);
    }
  });
  show(listed);
  return show;

  function tell(frame: Window, { preview, page, mode }: Ready): void {
    const { catalogue, changes, selected, picking, parts } = state;
    const properties = changedProperties(catalogue, changes, page, mode);
    const rules = catalogue.tokens.flatMap(({ name, mix }) => {
      if (mix?.selector === undefined || !(name in properties)) return [];
      const { [name]: value } = properties;
      delete properties[name];
      return [{ selector: mix.selector, property: mix.property, value }];
    });
    const setElsewhere = catalogue.tokens
      .filter(({ elsewhere }) => elsewhere.length > 0)
      .flatMap(({ name, triplet }) => (triplet ? [name, triplet] : [name]))
      .filter((name) => name in properties);
    const { [mode]: values } = catalogue.pages[page].values;
    const shown: Shown = {
      properties,
      asRead: Object.fromEntries(setElsewhere.map((name) => [name, values[name]?.value ?? ""])),
      rules,
      outlined: selected,
      picking,
      parts: parts[preview] ?? [],
    };
    frame.postMessage(shown, location.origin);
  }

  function show(listed: ListedPreview[]): void {
    frames = [];
    main.replaceChildren(...listed.flatMap((preview) => preview.views.map((view) => viewElement(preview, view))));
    showModes();
  }

  function viewElement({ name, page, parts }: ListedPreview, view: View): HTMLElement {
    const boxes = (["light", "dark"] as const).map((mode) => {
      const size = { width: `${view.width}`, height: `${view.height}` };
      const frame = element("iframe", { title: `${view.label}, ${mode}`, ...size });
      frame.dataset.address = `/preview/${mode}/${name}/${view.path}`;
      const box = element("div", { className: "frame" }, element("span", { textContent: mode }), frame);
      frames.push({ mode, page, view, box, frame });
      return box;
    });
    const own = parts.filter((part) => part.view === undefined || part.view === view.path);
    return element(
      "section",
      {},
      element("h2", { textContent: view.label }),
      element("div", { className: "parts" }, ...own.map((part) => partSwitch(name, own, part))),
      element("div", { className: "frames" }, ...boxes),
    );
  }

  function partSwitch(preview: string, all: Part[], part: Part): HTMLElement {
    const input = element("input", { type: "checkbox", checked: (state.parts[preview] ?? []).includes(part.id) });
    input.dataset.part = part.id;
    input.onchange = () => {
      // One of its group shows at a time.
      const others = all.filter(({ id, group }) => id === part.id || (part.group && group === part.group));
      const kept = (state.parts[preview] ?? []).filter((id) => !others.some((other) => other.id === id));
      const parts = input.checked ? [...kept, part.id] : kept;
      const switches = input.closest(".parts")!.querySelectorAll<HTMLInputElement>("input");
      for (const other of switches) other.checked = parts.includes(other.dataset.part!);
      state.show({ parts: { ...state.parts, [preview]: parts } });
    };
    return element("label", {}, input, part.label);
  }

  // Shows the frames of the modes each page offers, and loads one when it is
  // first shown.
  function showModes(): void {
    for (const { mode, page, box, frame } of frames) {
      box.hidden = !offeredModes(state.catalogue, state.changes, page).includes(mode);
      if (!box.hidden && !frame.src) frame.src = frame.dataset.address!;
    }
    layOut();
  }

  // Fits the frames of each view into the width there is, side by side.
  function layOut(): void {
    for (const { view, box, frame } of frames) {
      if (box.hidden) continue;
      const row = box.parentElement!;
      const beside = [...row.children].filter((other) => !(other as HTMLElement).hidden).length;
      const gap = parseFloat(getComputedStyle(row).columnGap);
      const scale = Math.min(1, (row.clientWidth - gap * (beside - 1)) / beside / view.width);
      frame.style.transform = `scale(${scale})`;
      box.style.width = `${view.width * scale}px`;
      box.style.height = `${view.height * scale}px`;
    }
  }
}

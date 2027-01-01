// The script in the head of every previewed page, which is in a frame of the
// tuner's page, or in a frame of another preview. It holds the page in its
// mode, shows what the tuner asks for, and tells it which component is clicked.

import type { Mode } from "../../lib/color-modes.ts";
import { components, type Component, type PageKind } from "../../lib/components.ts";
import { shownEvent, type Shown, type Told } from "./messages.ts";

const root = document.documentElement;
const modeAttribute = "data-bs-theme";
const mode = root.getAttribute(modeAttribute) as Mode;
const { preview, page } = document.currentScript!.dataset as { preview: string; page: PageKind };

holdMode();
if (window.top && window.top !== window) join(window.top);

// Holds the page in the mode it was served in. The product's own scripts still
// set the mode they resolve, and build their menus.
function holdMode(): void {
  new MutationObserver(() => {
    if (root.getAttribute(modeAttribute) !== mode) root.setAttribute(modeAttribute, mode);
  }).observe(root, { attributes: true, attributeFilter: [modeAttribute] });
}

function join(tuner: Window): void {
  const tell = (told: Told) => tuner.postMessage(told, location.origin);
  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets.push(sheet);
  let changed: string[] = [];
  let picking = false;

  window.addEventListener("message", ({ source, origin, data }) => {
    if (source === tuner && origin === location.origin && data?.properties) show(data as Shown);
  });

  function show(shown: Shown): void {
    // Set on the element itself and as important, a value wins over those of
    // every stylesheet, as it would once the Theme had it in their place. It
    // wouldn't win over one from a rule which is left alone.
    for (const name of changed) root.style.removeProperty(name);
    const { asRead } = shown;
    changed = Object.keys(shown.properties).filter((name) => !(name in asRead) || hasValue(name, asRead[name]));
    for (const name of changed) root.style.setProperty(name, shown.properties[name] || "initial", "important");
    picking = shown.picking;
    sheet.replaceSync(stylesFor(shown));
    document.dispatchEvent(new CustomEvent<Shown>(shownEvent, { detail: shown }));
  }

  // While a click selects, the page and its scripts see nothing of the pointer.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"]) {
    window.addEventListener(
      type,
      (event) => {
        if (!picking) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const component = type === "click" && event.target instanceof Element && componentAt(event.target);
        if (component) tell({ tell: "picked", component: component.label });
      },
      true,
    );
  }

  // Every script of the page has run by the first, and can take what is shown.
  // Every stylesheet is there by the second, and tells which value the page has.
  document.addEventListener("DOMContentLoaded", () => tell({ tell: "ready", preview, page, mode }));
  window.addEventListener("load", () => tell({ tell: "ready", preview, page, mode }));
}

// Whether the root element has this value for a custom property. The web browser
// replaces the references in both.
function hasValue(name: string, value: string): boolean {
  const compared = "--theme-tuner-compared";
  root.style.setProperty(compared, value);
  const style = getComputedStyle(root);
  const [has, given] = [name, compared].map((name) =>
    style.getPropertyValue(name).replace(/\/\*[^]*?\*\/|\s+/g, ""),
  );
  root.style.removeProperty(compared);
  return has === given;
}

// The component an element is of: that of the closest element around it which
// one matches.
function componentAt(element: Element): Component | undefined {
  for (let around: Element | null = element; around; around = around.parentElement) {
    const found = components.find(({ selectors }) => selectors[page]?.some((selector) => around!.matches(selector)));
    if (found) return found;
  }
  return undefined;
}

function stylesFor({ rules, outlined, picking }: Shown): string {
  const component = components.find(({ label }) => label === outlined);
  const selector = component && selectorOf(component);
  return [
    ...rules.map(({ selector, property, value }) => `${selector} { ${property}: ${value} !important; }`),
    selector ? `${selector} { outline: 2px dashed #d0006f !important; outline-offset: -2px !important; }` : "",
    picking ? "*, *::before, *::after { cursor: crosshair !important; }" : "",
  ].join("\n");
}

// The elements of a component on this page, those which are taken for a more
// specific component, one before it, left out.
function selectorOf(component: Component): string | undefined {
  const own = component.selectors[page];
  if (!own) return undefined;
  const earlier = components
    .slice(0, components.indexOf(component))
    .flatMap(({ selectors }) => selectors[page] ?? []);
  return `:is(${own.join(", ")})${earlier.length > 0 ? `:not(${earlier.join(", ")})` : ""}`;
}

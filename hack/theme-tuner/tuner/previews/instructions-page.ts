// The script the tuner adds to a page of the previewed instructions, after the
// page's own. It has actions of the tour look as if they were run, and shows
// what the tuner asks for.

import { shownEvent, type Shown } from "./messages.ts";

// The icon the page's own script gives an action, by the result it records.
const icons: Record<string, string[]> = {
  pending: ["fa-cog", "fa-spin"],
  success: ["fa-check-circle"],
  failure: ["fa-times-circle"],
};

// The page's own script has the actions ready by then. The heading before an
// action of the tour says how it went.
document.addEventListener("DOMContentLoaded", () => {
  for (const action of document.querySelectorAll<HTMLElement>("[data-tour-result] + .clickable-action")) {
    const { tourResult: result } = (action.previousElementSibling as HTMLElement).dataset;
    const icon = action.querySelector(".clickable-action__icon")!;
    icon.classList.remove(action.dataset.originalGlyph!);
    icon.classList.add(...icons[result!]);
    // What the icon goes back to after the pointer was on the action.
    action.dataset.originalGlyph = icons[result!][0];
    action.dataset.actionResult = result;
  }
});

const sheet = new CSSStyleSheet();
document.adoptedStyleSheets.push(sheet);

document.addEventListener(shownEvent, (event) => {
  const { parts } = (event as CustomEvent<Shown>).detail;
  // The page's own script hides the title again when its heading shows.
  sheet.replaceSync(
    parts.includes("page-title") ? ".header-titles .header-page-title[hidden] { display: block !important; }" : "",
  );
  showContents(parts.includes("table-of-contents"));
});

// Opens or closes the table of contents as the page's own script does, but
// leaves the focus with the tuner's page.
function showContents(isOpen: boolean): void {
  const contents = document.getElementById("table-of-contents");
  if (!contents) return;
  contents.style.bottom = `${document.getElementById("bottom-bar")!.offsetHeight}px`;
  contents.classList.toggle("open", isOpen);
  for (const button of document.querySelectorAll("[data-toc-toggle]")) {
    button.setAttribute("aria-expanded", String(isOpen));
    const icon = button.querySelector(".fas")!;
    icon.classList.toggle("fa-list", !isOpen);
    icon.classList.toggle("fa-xmark", isOpen);
  }
}

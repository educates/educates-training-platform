// The Bootstrap tooltips the pages of a session show: an element names the
// tooltip it shows in its aria-describedby, which Bootstrap sets while the
// tooltip is shown.

import { sleep } from "./timing.mjs";

// waitForTooltip returns the text of the tooltip an element shows once done
// says it is the one awaited, or whatever it shows once timeoutMs passes,
// null for none.
export async function waitForTooltip(element, done, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const shown = await element.evaluate((el) => {
      const id = el.getAttribute("aria-describedby");
      const tip = id ? document.getElementById(id) : null;
      return tip && tip.classList.contains("show") ? (tip.querySelector(".tooltip-inner")?.textContent ?? null) : null;
    });
    if (done(shown) || Date.now() > deadline) return shown;
    await sleep(100);
  }
}

// shownTooltip returns the text of the tooltip a page shows, the last shown
// if it shows more than one, or null for none.
export function shownTooltip(page) {
  return page.evaluate(() => [...document.querySelectorAll(".tooltip.show .tooltip-inner")].map((t) => t.textContent).pop() ?? null);
}

// hoverTooltip rests the pointer on an element and returns the text of the
// tooltip it shows, which Bootstrap shows half a second after the pointer
// enters, or null for none within three seconds.
export async function hoverTooltip(element) {
  await element.hover();
  return waitForTooltip(element, (t) => t !== null, 3000);
}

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

// readButtonTooltip reads the tooltip a button shows, its own or, for a
// button opening a dropdown menu, that of the span laid over it: its text,
// whether it opens below the button, and the ids of the other buttons of
// its document matching others that it covers. It returns null for none.
export function readButtonTooltip(button, others = null) {
  return button.evaluate((el, others) => {
    const owner = el.querySelector(".dropdown-button-tooltip") || el;
    const id = owner.getAttribute("aria-describedby");
    const tip = id ? el.ownerDocument.getElementById(id) : null;
    if (!tip || !tip.classList.contains("show")) return null;
    const t = tip.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const overlaps = (o) => {
      const r = o.getBoundingClientRect();
      return r.width > 0 && t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top;
    };
    const covers = others ? [...el.ownerDocument.querySelectorAll(others)].filter((o) => o !== el && o.checkVisibility() && overlaps(o)).map((o) => o.id || o.className) : [];
    return { tooltip: tip.querySelector(".tooltip-inner")?.textContent ?? null, below: t.top >= b.bottom - 1, covers };
  }, others);
}

// waitForButtonTooltip waits up to timeoutMs for a button to show its
// tooltip, and returns what readButtonTooltip reads, or null for none.
export async function waitForButtonTooltip(button, timeoutMs, others = null) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const shown = await readButtonTooltip(button, others);
    if (shown || Date.now() > deadline) return shown;
    await sleep(100);
  }
}

async function shiftTab(page) {
  await page.keyboard.down("Shift");
  await page.keyboard.press("Tab");
  await page.keyboard.up("Shift");
}

// keyboardTooltip brings keyboard focus to a button with the Tab key, as a
// workshop user does: it focuses the button, moves back with Shift+Tab and
// forward again with Tab, each once Bootstrap's fade has ended. It reads
// whether the button then has focus and the tooltip it shows, whether the
// tooltip still shows once Shift+Tab has moved focus away, and, with focus
// brought back by Tab, once Escape has been pressed.
export async function keyboardTooltip(page, button) {
  await button.evaluate((el) => el.focus());
  await sleep(400);
  await shiftTab(page);
  await sleep(400);
  await page.keyboard.press("Tab");
  const focused = await button.evaluate((el) => el.ownerDocument.activeElement === el);
  const shown = await waitForButtonTooltip(button, 2000);
  await shiftTab(page);
  await sleep(400);
  const blurred = (await readButtonTooltip(button))?.tooltip ?? null;
  await page.keyboard.press("Tab");
  await waitForButtonTooltip(button, 2000);
  await page.keyboard.press("Escape");
  await sleep(400);
  const escaped = (await readButtonTooltip(button))?.tooltip ?? null;
  return { focused, tooltip: shown?.tooltip ?? null, below: shown?.below ?? null, blurred, escaped };
}

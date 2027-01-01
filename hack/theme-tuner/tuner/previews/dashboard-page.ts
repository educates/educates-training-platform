// The script of the previewed dashboard, in place of the workshop gateway's own
// bundle, which would open a session's websockets. It lays the page out as that
// one does, with the same libraries, and fills its terminals with a palette.

import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import * as bootstrap from "bootstrap";
import { BAR_TOOLTIP_OPTIONS } from "gateway/bar-tooltips";
import { ColorModeMenu } from "gateway/color-mode-menu";
import { terminal_appearance } from "gateway/terminal-theme";
import Split from "split.js";
import { shownEvent, type Shown } from "./messages.ts";
import { terminalContents, type TerminalContents } from "./terminal-contents.ts";

const byId = (id: string) => document.getElementById(id)!;

// The gateway's educates.ts gives the panels these sizes.
Split(["#workshop-panel", "#workarea-panel"], { gutterSize: 8, sizes: [35, 65], minSize: 0, cursor: "col-resize" });
Split(["#terminal-1", "#terminal-2"], {
  gutterSize: 8,
  sizes: [60, 40],
  cursor: "row-resize",
  direction: "vertical",
});
bootstrap.Tab.getOrCreateInstance(byId("terminal-tab")).show();

byId("startup-cover-panel").style.display = "none";
byId("countdown-timer").textContent = "59:30";
byId("countdown-button").classList.remove("d-none");

const colorModeMenu = new ColorModeMenu(byId("color-mode-menu"), { button_class: "btn-default btn-transparent ms-1" });

for (const element of document.querySelectorAll("#workarea-nav [title]")) {
  new bootstrap.Tooltip(element, BAR_TOOLTIP_OPTIONS);
}

const terminals: { terminal: Terminal; fit: FitAddon }[] = [];
const defaultFontSize = new Terminal().options.fontSize;

// xterm.js measures its cells as it opens, so the terminals wait for their font.
Promise.allSettled([400, 700].map((weight) => document.fonts.load(`${weight} 15px "SourceCodePro"`))).then(() => {
  for (const [index, element] of document.querySelectorAll<HTMLElement>(".terminal").entries()) {
    // The options of the gateway's own terminals, apart from the cursor, which
    // stands still and looks as it does in a terminal being typed in.
    const terminal = new Terminal({
      fontFamily: "SourceCodePro, monospace",
      minimumContrastRatio: 4.5,
      cursorInactiveStyle: "block",
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminals.push({ terminal, fit });
    takeAppearance({ terminal, fit });
    terminal.open(element);
    fit.fit();
    new ResizeObserver(() => fit.fit()).observe(element);
    const contents = terminalContents[index % terminalContents.length];
    draw(terminal, contents);
    // Other columns, as with a larger font, move the text from under the selection.
    terminal.onResize(() => draw(terminal, contents));
  }
});

// Gives a terminal what the tokens give it now, as the gateway's own script
// does: it hands xterm.js each value as the page has it, and xterm.js keeps
// its default for one it can't read.
function takeAppearance({ terminal, fit }: { terminal: Terminal; fit: FitAddon }): void {
  const style = getComputedStyle(document.documentElement);
  const { theme, fontSize = defaultFontSize } = terminal_appearance((name: string) => style.getPropertyValue(name));
  terminal.options.theme = theme;
  if (terminal.options.fontSize === fontSize) return;
  terminal.options.fontSize = fontSize;
  if (terminal.element) fit.fit();
}

function draw(terminal: Terminal, { text, selected }: TerminalContents): void {
  terminal.reset();
  terminal.write(text.join("\r\n"), () => select(terminal, selected));
}

// Selects the text given, on the first line which holds it.
function select(terminal: Terminal, text: string): void {
  const { active } = terminal.buffer;
  for (let row = 0; row < active.length; row += 1) {
    const column = active.getLine(row)!.translateToString().indexOf(text);
    if (column !== -1) return terminal.select(column, row, text.length);
  }
}

document.addEventListener(shownEvent, (event) => {
  const { parts } = (event as CustomEvent<Shown>).detail;
  terminals.forEach(takeAppearance);
  // The menu shows for a Theme with both modes alone.
  colorModeMenu.update();
  const menu = bootstrap.Dropdown.getOrCreateInstance(byId("actions-dropdown"), { autoClose: false });
  if (parts.includes("menu")) menu.show();
  else menu.hide();
  byId("startup-cover-panel").style.display = parts.includes("startup-cover-panel") ? "" : "none";
  for (const dialog of document.querySelectorAll(".modal")) {
    // Without its transition, a dialog can be hidden while it is opening. The
    // tuner's page keeps the focus.
    dialog.classList.remove("fade");
    const modal = bootstrap.Modal.getOrCreateInstance(dialog, { focus: false });
    if (parts.includes(dialog.id)) modal.show();
    else modal.hide();
  }
});

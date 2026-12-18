// The colours and font size a Theme gives the terminals of a workshop
// session, which its workshop-dashboard.css sets as --educates-terminal-*
// custom properties on :root. It reads them through the property reader it
// is given and returns them as xterm.js's theme and font size, leaving out
// each one the Theme leaves unset or blank, so that xterm.js keeps its own
// default for it.

import type { ITheme } from "@xterm/xterm"

// Reads a custom property of the page's root element, as getComputedStyle
// does: an unset property reads as "".

export type PropertyReader = (name: string) => string

export interface TerminalAppearance {
    theme: ITheme
    fontSize?: number
}

// Each xterm.js theme key, with the token a Theme sets it with.

const COLOUR_TOKENS: [keyof ITheme, string][] = [
    ["background", "--educates-terminal-background"],
    ["foreground", "--educates-terminal-foreground"],
    ["cursor", "--educates-terminal-cursor"],
    ["cursorAccent", "--educates-terminal-cursor-accent"],
    ["selectionBackground", "--educates-terminal-selection-background"],
    ["black", "--educates-terminal-black"],
    ["red", "--educates-terminal-red"],
    ["green", "--educates-terminal-green"],
    ["yellow", "--educates-terminal-yellow"],
    ["blue", "--educates-terminal-blue"],
    ["magenta", "--educates-terminal-magenta"],
    ["cyan", "--educates-terminal-cyan"],
    ["white", "--educates-terminal-white"],
    ["brightBlack", "--educates-terminal-bright-black"],
    ["brightRed", "--educates-terminal-bright-red"],
    ["brightGreen", "--educates-terminal-bright-green"],
    ["brightYellow", "--educates-terminal-bright-yellow"],
    ["brightBlue", "--educates-terminal-bright-blue"],
    ["brightMagenta", "--educates-terminal-bright-magenta"],
    ["brightCyan", "--educates-terminal-bright-cyan"],
    ["brightWhite", "--educates-terminal-bright-white"],
]

// The font size, in pixels, written as a CSS length such as 14px. A size in
// any other unit is left out, since a custom property's value is read as it
// is written, not resolved to pixels.

const FONT_SIZE_TOKEN = "--educates-terminal-font-size"

const FONT_SIZE_PIXELS = /^(\d*\.?\d+)px$/i

export function terminal_appearance(read: PropertyReader): TerminalAppearance {
    let theme: { [key: string]: string } = {}

    for (let [key, token] of COLOUR_TOKENS) {
        let value = read(token).trim()

        if (value)
            theme[key] = value
    }

    let appearance: TerminalAppearance = { theme }

    let font_size = read(FONT_SIZE_TOKEN).trim().match(FONT_SIZE_PIXELS)

    if (font_size && parseFloat(font_size[1]) > 0)
        appearance.fontSize = parseFloat(font_size[1])

    return appearance
}

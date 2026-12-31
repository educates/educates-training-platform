import { test } from "node:test"
import * as assert from "node:assert/strict"

import { terminal_appearance } from "../src/frontend/scripts/terminal-theme"

// The custom properties a Theme's stylesheet sets on the page's root element,
// read as getComputedStyle reads them: an unset property reads as "".

function stylesheet(properties: { [name: string]: string }) {
    return (name: string) => properties[name] ?? ""
}

test("a Theme that sets no terminal token leaves every colour and the font size to xterm.js", () => {
    let appearance = terminal_appearance(stylesheet({ "--session-acceptance-theme": "\"marker\"" }))

    assert.deepEqual(appearance, { theme: {} })
})

test("a Theme that sets every terminal colour token gives each to its xterm.js theme key", () => {
    let appearance = terminal_appearance(stylesheet({
        "--educates-terminal-background": "#fdf6e3",
        "--educates-terminal-foreground": "#073642",
        "--educates-terminal-cursor": "#586e75",
        "--educates-terminal-cursor-accent": "#eee8d5",
        "--educates-terminal-selection-background": "rgba(38, 139, 210, 0.3)",
        "--educates-terminal-black": "#002b36",
        "--educates-terminal-red": "#dc322f",
        "--educates-terminal-green": "#859900",
        "--educates-terminal-yellow": "#b58900",
        "--educates-terminal-blue": "#268bd2",
        "--educates-terminal-magenta": "#d33682",
        "--educates-terminal-cyan": "#2aa198",
        "--educates-terminal-white": "#eee8d5",
        "--educates-terminal-bright-black": "#073642",
        "--educates-terminal-bright-red": "#cb4b16",
        "--educates-terminal-bright-green": "#586e75",
        "--educates-terminal-bright-yellow": "#657b83",
        "--educates-terminal-bright-blue": "#839496",
        "--educates-terminal-bright-magenta": "#6c71c4",
        "--educates-terminal-bright-cyan": "#93a1a1",
        "--educates-terminal-bright-white": "#fdf6e3",
    }))

    assert.deepEqual(appearance.theme, {
        background: "#fdf6e3",
        foreground: "#073642",
        cursor: "#586e75",
        cursorAccent: "#eee8d5",
        selectionBackground: "rgba(38, 139, 210, 0.3)",
        black: "#002b36",
        red: "#dc322f",
        green: "#859900",
        yellow: "#b58900",
        blue: "#268bd2",
        magenta: "#d33682",
        cyan: "#2aa198",
        white: "#eee8d5",
        brightBlack: "#073642",
        brightRed: "#cb4b16",
        brightGreen: "#586e75",
        brightYellow: "#657b83",
        brightBlue: "#839496",
        brightMagenta: "#6c71c4",
        brightCyan: "#93a1a1",
        brightWhite: "#fdf6e3",
    })
})

test("a Theme that sets some terminal tokens, and leaves others blank, gives xterm.js only those it sets", () => {
    let appearance = terminal_appearance(stylesheet({
        "--educates-terminal-background": " #ffffff",
        "--educates-terminal-foreground": "#1f2328 ",
        "--educates-terminal-cursor": " ",
        "--educates-terminal-red": "",
        "--educates-terminal-bright-blue": "  rgb(9, 105, 218)",
    }))

    assert.deepEqual(appearance, {
        theme: {
            background: "#ffffff",
            foreground: "#1f2328",
            brightBlue: "rgb(9, 105, 218)",
        },
    })
})

test("a Theme's terminal font size in pixels is xterm.js's font size", () => {
    let sizes = ["13px", " 14px", "12.5px", "16PX"].map((size) =>
        terminal_appearance(stylesheet({ "--educates-terminal-font-size": size })).fontSize)

    assert.deepEqual(sizes, [13, 14, 12.5, 16])
})

test("a terminal font size that is blank, not in pixels or not above zero leaves xterm.js's font size", () => {
    for (let size of ["", " ", "14", "1rem", "11pt", "0px", "-2px", "large", "14 px"]) {
        let appearance = terminal_appearance(stylesheet({ "--educates-terminal-font-size": size }))

        assert.deepEqual(appearance, { theme: {} }, `font size ${JSON.stringify(size)}`)
    }
})

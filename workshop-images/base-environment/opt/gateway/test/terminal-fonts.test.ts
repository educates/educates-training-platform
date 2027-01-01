import { test } from "node:test"
import * as assert from "node:assert/strict"

import { TerminalFont, load_terminal_fonts } from "../src/frontend/scripts/terminal-fonts"

// Fonts as fontfaceobserver loads them: one which loads, and one which is
// rejected, as it is when the web browser can't get it or takes too long to.

const loads: TerminalFont = { load: () => Promise.resolve() }
const fails: TerminalFont = { load: () => Promise.reject(new Error("3000ms timeout exceeded")) }

test("the wait for the terminal fonts ends when one of them fails to load", async () => {
    assert.equal(await load_terminal_fonts([loads, fails]), false)
    assert.equal(await load_terminal_fonts([fails, loads]), false)
    assert.equal(await load_terminal_fonts([fails, fails]), false)
})

test("the wait for the terminal fonts ends only once each of them has loaded or failed to", async () => {
    let finish_loading = () => {}
    let slow: TerminalFont = { load: () => new Promise<void>((resolve) => finish_loading = resolve) }

    for (let [other, all_loaded] of [[loads, true], [fails, false]] as [TerminalFont, boolean][]) {
        let ended = false
        let wait = load_terminal_fonts([other, slow]).finally(() => ended = true)

        await new Promise((resolve) => setImmediate(resolve))
        assert.equal(ended, false)

        finish_loading()
        assert.equal(await wait, all_loaded)
    }
})

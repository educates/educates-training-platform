import { test } from "node:test"
import * as assert from "node:assert/strict"

import { show_tooltip_on_keyboard_focus } from "../src/frontend/scripts/bar-tooltips"

import { el, FakeTooltip } from "./fake-page"

test("a bar button's tooltip shows when keyboard focus reaches the button, and hides when focus leaves it", () => {
    let button = el("btn", { id: "refresh-button" })
    let tooltip = new FakeTooltip()

    show_tooltip_on_keyboard_focus(button as unknown as Element, () => tooltip)

    button.focus("keyboard")
    assert.deepEqual(tooltip.calls, ["show"])

    button.blur()
    assert.deepEqual(tooltip.calls, ["show", "hide"])
})

test("a click, which focuses the button too, doesn't show its tooltip", () => {
    let button = el("btn", { id: "refresh-button" })
    let tooltip = new FakeTooltip()

    show_tooltip_on_keyboard_focus(button as unknown as Element, () => tooltip)

    button.focus("click")
    assert.deepEqual(tooltip.calls, [])
})

test("Escape hides the tooltip of the focused button, and other keys leave it", () => {
    let button = el("btn", { id: "refresh-button" })
    let tooltip = new FakeTooltip()

    show_tooltip_on_keyboard_focus(button as unknown as Element, () => tooltip)

    button.focus("keyboard")
    button.press("Enter")
    button.press("Tab")
    assert.deepEqual(tooltip.calls, ["show"])

    button.press("Escape")
    assert.deepEqual(tooltip.calls, ["show", "hide"])
})

test("a button whose tooltip is not yet made takes focus all the same", () => {
    let button = el("btn", { id: "refresh-button" })

    show_tooltip_on_keyboard_focus(button as unknown as Element, () => null)

    button.focus("keyboard")
    button.press("Escape")
    button.blur()
})

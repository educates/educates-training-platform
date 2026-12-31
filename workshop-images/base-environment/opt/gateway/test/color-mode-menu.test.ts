import { test } from "node:test"
import * as assert from "node:assert/strict"

import { ColorModeMenu } from "../src/frontend/scripts/color-mode-menu"

import { FakeElement, FakePage, FakeTooltip, colorModeMenuPlaceholder } from "./fake-page"

// What the menu shows: whether it is hidden, the icon of its button, and
// for each item its icon, whether it is checked for screen readers and
// whether its check shows.

function shown(menu: FakeElement) {
    let icon = (element: FakeElement | null) => [...(element?.classes ?? [])].find((c) => /^fa-(sun|moon|circle-half-stroke)$/.test(c)) ?? null

    return {
        hidden: menu.classes.has("d-none"),
        icon: icon(menu.querySelector("#color-mode-button")!.querySelector(".fa")),
        items: menu.querySelectorAll("[data-color-mode]").map((item) => ({
            mode: item.getAttribute("data-color-mode"),
            icon: icon(item.querySelector(".color-mode-icon")),
            checked: item.getAttribute("aria-checked"),
            check: !item.querySelector(".color-mode-check")!.classes.has("invisible"),
        })),
    }
}

function item(menu: FakeElement, mode: string): FakeElement {
    return menu.querySelector(`[data-color-mode="${mode}"]`)!
}

test("the menu builds, into its empty placeholder, a button labelled Light or dark mode, the span bearing its tooltip, and the dropdown of Light, Dark and System it opens", () => {
    new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { button_class: "btn-transparent ms-1" })

    let button = menu.querySelector("#color-mode-button")!
    let tooltip = button.querySelector("#color-mode-tooltip")!
    let dropdown = menu.querySelector(".dropdown-menu")!

    assert.deepEqual({
        tag: button.tagName,
        classes: [...button.classes],
        type: button.getAttribute("type"),
        label: button.getAttribute("aria-label"),
        toggle: button.getAttribute("data-bs-toggle"),
        popup: button.getAttribute("aria-haspopup"),
        expanded: button.getAttribute("aria-expanded"),
        icon: [...button.querySelector(".fa")!.classes].includes("fa"),
        icon_hidden: button.querySelector(".fa")!.getAttribute("aria-hidden"),
    }, {
        tag: "BUTTON",
        classes: ["btn", "btn-sm", "btn-transparent", "ms-1"],
        type: "button",
        label: "Light or dark mode",
        toggle: "dropdown",
        popup: "true",
        expanded: "false",
        icon: true,
        icon_hidden: "true",
    })
    assert.deepEqual({
        classes: [...tooltip.classes],
        title: tooltip.getAttribute("title"),
        hidden: tooltip.getAttribute("aria-hidden"),
    }, {
        classes: ["dropdown-button-tooltip"],
        title: "Light or dark mode",
        hidden: "true",
    })
    assert.deepEqual({
        classes: [...dropdown.classes],
        role: dropdown.getAttribute("role"),
        labelledby: dropdown.getAttribute("aria-labelledby"),
    }, {
        classes: ["dropdown-menu", "dropdown-menu-end"],
        role: "menu",
        labelledby: "color-mode-button",
    })
    assert.deepEqual(dropdown.querySelectorAll("[data-color-mode]").map((item) => ({
        tag: item.tagName,
        type: item.getAttribute("type"),
        role: item.getAttribute("role"),
        mode: item.getAttribute("data-color-mode"),
        label: item.querySelector(".color-mode-label")!.textContent,
        hidden: [item.querySelector(".color-mode-icon")!, item.querySelector(".color-mode-check")!].map((icon) => icon.getAttribute("aria-hidden")),
    })), [
        { tag: "BUTTON", type: "button", role: "menuitemradio", mode: "light", label: "Light", hidden: ["true", "true"] },
        { tag: "BUTTON", type: "button", role: "menuitemradio", mode: "dark", label: "Dark", hidden: ["true", "true"] },
        { tag: "BUTTON", type: "button", role: "menuitemradio", mode: "system", label: "System", hidden: ["true", "true"] },
    ])
})

test("for a Theme declaring light dark, the menu shows, checks System and follows the system, until a choice is made", () => {
    let page = new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element)

    assert.equal(page.mode, "light")
    assert.deepEqual(shown(menu), {
        hidden: false,
        icon: "fa-circle-half-stroke",
        items: [
            { mode: "light", icon: "fa-sun", checked: "false", check: false },
            { mode: "dark", icon: "fa-moon", checked: "false", check: false },
            { mode: "system", icon: "fa-circle-half-stroke", checked: "true", check: true },
        ],
    })
})

test("for a Theme declaring one mode alone, the menu stays hidden and the page shows that mode", () => {
    for (let [declared, mode] of [["light", "light"], ["", "light"], ["dark", "dark"]]) {
        let page = new FakePage({ declared, system_dark: mode == "light", cookies: [{ name: "educates-color-mode", value: mode == "light" ? "dark" : "light", attributes: [] }] }).install()
        let menu = colorModeMenuPlaceholder()

        new ColorModeMenu(menu as unknown as Element)

        assert.equal(page.mode, mode, `declared ${JSON.stringify(declared)}`)
        assert.equal(shown(menu).hidden, true, `declared ${JSON.stringify(declared)}`)
    }
})

test("the page starts with the choice its cookie stores, which the menu checks", () => {
    let page = new FakePage({ declared: "light dark", cookies: [{ name: "educates-color-mode", value: "dark", domain: "example.test", attributes: [] }] }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element)

    assert.equal(page.mode, "dark")
    assert.equal(shown(menu).icon, "fa-moon")
    assert.deepEqual(shown(menu).items.filter((i) => i.checked == "true").map((i) => i.mode), ["dark"])
})

test("choosing Dark shows the page dark, checks Dark, and stores the choice for a year in a cookie on the ingress domain, SameSite=Lax over http", () => {
    let page = new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { domain: "example.test" })

    item(menu, "dark").click()

    assert.equal(page.mode, "dark")
    assert.deepEqual(shown(menu), {
        hidden: false,
        icon: "fa-moon",
        items: [
            { mode: "light", icon: "fa-sun", checked: "false", check: false },
            { mode: "dark", icon: "fa-moon", checked: "true", check: true },
            { mode: "system", icon: "fa-circle-half-stroke", checked: "false", check: false },
        ],
    })
    assert.deepEqual(page.cookies, [
        { name: "educates-color-mode", value: "dark", domain: "example.test", attributes: ["Path=/", "Max-Age=31536000", "SameSite=Lax"] },
    ])
})

test("over https the choice's cookie is SameSite=None and Secure", () => {
    let page = new FakePage({ declared: "light dark", protocol: "https:" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { domain: "example.test" })

    item(menu, "light").click()

    assert.deepEqual(page.cookies, [
        { name: "educates-color-mode", value: "light", domain: "example.test", attributes: ["Path=/", "Max-Age=31536000", "SameSite=None", "Secure"] },
    ])
})

test("a choice the browser refuses to store on the ingress domain is stored on the page's host", () => {
    let page = new FakePage({ declared: "light dark", refused_domains: ["example.test"] }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { domain: "example.test" })

    item(menu, "dark").click()

    assert.equal(page.mode, "dark")
    assert.deepEqual(page.cookies, [
        { name: "educates-color-mode", value: "dark", domain: undefined, attributes: ["Path=/", "Max-Age=31536000", "SameSite=Lax"] },
    ])
})

test("under System the page follows the system's preference as it changes, and under Light or Dark it doesn't", () => {
    let page = new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { domain: "example.test" })

    page.prefer(true)
    assert.equal(page.mode, "dark")

    page.prefer(false)
    assert.equal(page.mode, "light")

    item(menu, "dark").click()
    page.prefer(true)
    page.prefer(false)
    assert.equal(page.mode, "dark")

    item(menu, "system").click()
    assert.equal(page.mode, "light")
    page.prefer(true)
    assert.equal(page.mode, "dark")
    assert.equal(shown(menu).icon, "fa-circle-half-stroke")
})

test("a choice the browser stores in no cookie still holds on the page, as the system changes", () => {
    let page = new FakePage({ declared: "light dark", stores_no_cookies: true }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { domain: "example.test" })

    item(menu, "dark").click()
    page.prefer(true)
    page.prefer(false)

    assert.deepEqual(page.cookies, [])
    assert.equal(page.mode, "dark")
    assert.deepEqual(shown(menu).items.filter((i) => i.checked == "true").map((i) => i.mode), ["dark"])
})

test("the page's own listener is told each mode the page comes to show, as the dashboard shows it in its instructions' frame", () => {
    let page = new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()
    let modes: string[] = []

    let color_mode_menu = new ColorModeMenu(menu as unknown as Element, { domain: "example.test", shown: (state) => modes.push(state.mode) })

    item(menu, "dark").click()
    color_mode_menu.update()
    item(menu, "system").click()
    page.prefer(true)

    assert.deepEqual(modes, ["light", "dark", "dark", "light", "dark"])
})

test("the tooltip of the menu's button hides and is disabled while the menu is open, and is enabled once it has closed", () => {
    new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()
    let tooltip = new FakeTooltip()

    new ColorModeMenu(menu as unknown as Element, { tooltip: () => tooltip })

    let button = menu.querySelector("#color-mode-button")!

    button.dispatch("show.bs.dropdown")
    assert.deepEqual(tooltip.calls, ["hide", "disable"])

    button.dispatch("hidden.bs.dropdown")
    assert.deepEqual(tooltip.calls, ["hide", "disable", "enable"])
})

test("the tooltip of the menu's button shows when keyboard focus reaches the button, not on a click, and hides on Escape", () => {
    new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()
    let tooltip = new FakeTooltip()

    new ColorModeMenu(menu as unknown as Element, { tooltip: () => tooltip })

    let button = menu.querySelector("#color-mode-button")!

    button.focus("click")
    assert.deepEqual(tooltip.calls, [])

    button.blur()
    button.focus("keyboard")
    assert.deepEqual(tooltip.calls, ["hide", "show"])

    button.press("Escape")
    assert.deepEqual(tooltip.calls, ["hide", "show", "hide"])
})

test("a menu whose tooltip is not yet made opens and closes all the same", () => {
    new FakePage({ declared: "light dark" }).install()
    let menu = colorModeMenuPlaceholder()

    new ColorModeMenu(menu as unknown as Element, { tooltip: () => null })

    let button = menu.querySelector("#color-mode-button")!

    button.dispatch("show.bs.dropdown")
    button.dispatch("hidden.bs.dropdown")
})

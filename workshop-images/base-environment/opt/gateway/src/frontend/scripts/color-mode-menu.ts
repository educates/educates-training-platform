// The menu choosing the colour mode, which the workshop dashboard shows in
// its bar and the training portal in its navbar, from the same markup: an
// element holding a button, with an icon and a span bearing its tooltip,
// which opens a Bootstrap dropdown of an item for each of Light, Dark and
// System, each naming its choice in data-color-mode and holding an icon and
// a check. The menu shows only for a Theme declaring both light and dark
// modes. Its button shows the icon of the choice in force, and the item of
// that choice its check.
//
// The workshop user's choice starts as the one the cookie stores. A choice
// from the menu is stored in the cookie, on the ingress domain so that every
// session of the install and the training portal show it, and is also held
// here, so that it holds on this page where the browser keeps no cookie for
// it, as for a page which a page of another site embeds.
//
// The menu reaches Bootstrap only through the tooltip it is given, so that
// the dashboard, which bundles Bootstrap, and the portal, which loads its
// own, both use it.

import { COLOR_MODE_ICONS, ColorModeChoice, ColorModeState, color_mode_choice, color_mode_cookie, color_mode_from_cookies } from "./color-mode"
import { SYSTEM_PREFERS_DARK, page_color_mode, set_color_mode } from "./color-mode-page"

// The options of the tooltips of the buttons of the dashboard's bar and of
// the portal's navbar, the menu's button among them: a tooltip shows on hover
// alone, half a second after the pointer comes to rest, so that tooltips
// don't flash as the pointer sweeps across a row of buttons.

export const BAR_TOOLTIP_OPTIONS: { trigger: "hover", delay: { show: number, hide: number } } = {
    trigger: "hover",
    delay: { show: 500, hide: 0 },
}

// A Bootstrap tooltip, as the menu uses it.

export interface MenuTooltip {
    hide(): void
    disable(): void
    enable(): void
}

// A button opening a dropdown menu has its tooltip on a span laid over it,
// since Bootstrap keeps one component on an element and the button holds the
// dropdown. The tooltip hides while the menu is open, so that it doesn't
// cover the menu's items. It is looked up each time, as it may be made after
// this is called. Bootstrap raises its events as native events, which a
// jQuery handler of the dashboard's never sees, since jQuery is not global
// there.

export function hide_tooltip_while_menu_open(button: Element | null, tooltip: () => MenuTooltip | null | undefined) {
    button?.addEventListener("show.bs.dropdown", () => {
        tooltip()?.hide()
        tooltip()?.disable()
    })

    button?.addEventListener("hidden.bs.dropdown", () => tooltip()?.enable())
}

export interface ColorModeMenuOptions {
    // The ingress domain, under which every session of the install and the
    // training portal have their host.
    domain?: string

    // The tooltip of the menu's button, once made.
    tooltip?: () => MenuTooltip | null | undefined

    // Called with each mode state, once the page shows it, as for the
    // dashboard to show it in the instructions' frame too.
    shown?: (state: ColorModeState) => void
}

// Stores a choice in the cookie on the ingress domain. A browser refuses a
// cookie on a domain it counts as public, and the choice is then stored on
// the page's own host.

export function store_color_mode_choice(choice: ColorModeChoice, domain?: string) {
    let secure = window.location.protocol == "https:"

    document.cookie = color_mode_cookie(choice, { domain, secure })

    if (color_mode_from_cookies(document.cookie) != choice)
        document.cookie = color_mode_cookie(choice, { secure })
}

export class ColorModeMenu {
    private choice: ColorModeChoice | undefined
    private button: Element | null
    private items: Element[]

    constructor(private menu: Element, private options: ColorModeMenuOptions = {}) {
        this.choice = color_mode_from_cookies(document.cookie)

        this.button = menu.querySelector("#color-mode-button")
        this.items = Array.from(menu.querySelectorAll("[data-color-mode]"))

        for (let item of this.items) {
            let choice = color_mode_choice(item.getAttribute("data-color-mode") ?? undefined)

            if (!choice)
                continue

            item.querySelector(".color-mode-icon")?.classList.add(COLOR_MODE_ICONS[choice])

            item.addEventListener("click", () => this.choose(choice))
        }

        if (options.tooltip)
            hide_tooltip_while_menu_open(this.button, options.tooltip)

        // The mode follows the system's preference as it changes, while the
        // choice is System.

        window.matchMedia(SYSTEM_PREFERS_DARK).addEventListener("change", () => this.update())

        this.update()
    }

    private choose(choice: ColorModeChoice) {
        this.choice = choice

        store_color_mode_choice(choice, this.options.domain)

        this.update()
    }

    // Sets the page's mode, and shows the menu with the icon and the check
    // of the choice in force.

    update(): ColorModeState {
        let state = page_color_mode(this.choice)

        set_color_mode(document, state.mode)

        this.menu.classList.toggle("d-none", !state.menu)

        let icon = this.button?.querySelector(".fa")

        icon?.classList.remove(...Object.values(COLOR_MODE_ICONS))
        icon?.classList.add(state.icon)

        for (let item of this.items) {
            let checked = item.getAttribute("data-color-mode") == state.choice

            item.setAttribute("aria-checked", checked ? "true" : "false")
            item.querySelector(".color-mode-check")?.classList.toggle("invisible", !checked)
        }

        this.options.shown?.(state)

        return state
    }
}

// The colour mode of the training portal's pages. The gateway's build
// bundles this script for the training portal, which serves it from its
// static/scripts/ as educates-color-mode.js, and each of its pages loads it
// in its head, after its stylesheets, the Theme's training-portal.css among
// them, so that the page shows its mode from its first paint.
//
// It sets the page's mode from the Theme's declaration of its modes, the
// choice stored in the cookie on the ingress domain, which the workshop
// dashboard stores too, and the system's preference, and follows the system
// as it changes. Once the page has loaded, it builds the menu into its
// placeholder in the portal's navbar and gives its button a tooltip with the
// portal's own Bootstrap, and the menu follows the system from then on.

import { BAR_TOOLTIP_OPTIONS } from "./bar-tooltips"
import { ColorModeMenu } from "./color-mode-menu"
import { SYSTEM_PREFERS_DARK, page_color_mode, set_color_mode } from "./color-mode-page"

declare const bootstrap: typeof import("bootstrap") | undefined

function show_color_mode() {
    set_color_mode(document, page_color_mode().mode)
}

let prefers_dark = window.matchMedia(SYSTEM_PREFERS_DARK)

show_color_mode()

prefers_dark.addEventListener("change", show_color_mode)

document.addEventListener("DOMContentLoaded", () => {
    let menu = document.getElementById("color-mode-menu")

    if (!menu)
        return

    prefers_dark.removeEventListener("change", show_color_mode)

    let Tooltip = typeof bootstrap == "undefined" ? undefined : bootstrap.Tooltip

    new ColorModeMenu(menu, {
        domain: document.body.dataset.ingressDomain || undefined,
        tooltip: () => Tooltip?.getInstance(document.getElementById("color-mode-tooltip")),
    })

    // The menu's button's tooltip is made once the menu has built it.

    let tooltip_span = document.getElementById("color-mode-tooltip")

    if (tooltip_span && Tooltip)
        new Tooltip(tooltip_span, BAR_TOOLTIP_OPTIONS)
})

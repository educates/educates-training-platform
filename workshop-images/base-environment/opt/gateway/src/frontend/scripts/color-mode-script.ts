// The script the workshop dashboard, the instructions and the terminal page
// load in their head, after their stylesheets, so that each page shows its
// colour mode from its first paint. The gateway serves it as
// /static/scripts/educates-color-mode.min.js. It sets the page's mode and
// follows the system's preference as it changes.
//
// A page in a frame of a page of the session, such as the instructions in
// the dashboard, takes the mode of the page framing it, which the workshop
// user chose there.

import { ColorMode } from "./color-mode"
import { COLOR_MODE_ATTRIBUTE, SYSTEM_PREFERS_DARK, page_color_mode, set_color_mode } from "./color-mode-page"

function framing_color_mode(): ColorMode | undefined {
    try {
        if (window.parent != window) {
            let mode = window.parent.document.documentElement.getAttribute(COLOR_MODE_ATTRIBUTE)

            if (mode == "light" || mode == "dark")
                return mode
        }
    }
    catch {
        // The framing page is of another origin, such as the training portal.
    }

    return undefined
}

function update_color_mode() {
    set_color_mode(document, framing_color_mode() ?? page_color_mode().mode)
}

update_color_mode()

window.matchMedia(SYSTEM_PREFERS_DARK).addEventListener("change", update_color_mode)

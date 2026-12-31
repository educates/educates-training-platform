// The colour mode of the page running the script: the declaration of the
// Theme's stylesheet the page links, the choice stored in its cookie, and the
// system's preference, resolved by the colour mode module, and the mode set
// as the page's data-bs-theme, which Bootstrap's colour modes and the dark
// values of Educates' and the Theme's stylesheets read.

import { ColorMode, ColorModeChoice, ColorModeState, color_mode_from_cookies, resolve_color_mode } from "./color-mode"

export const COLOR_MODES_PROPERTY = "--educates-color-modes"

// The attribute of a page's root element holding its mode.

export const COLOR_MODE_ATTRIBUTE = "data-bs-theme"

export const SYSTEM_PREFERS_DARK = "(prefers-color-scheme: dark)"

// The mode state of this page, for the choice given, or else the choice its
// cookie stores.

export function page_color_mode(choice?: ColorModeChoice): ColorModeState {
    let declared = getComputedStyle(document.documentElement).getPropertyValue(COLOR_MODES_PROPERTY)

    let stored = choice ?? color_mode_from_cookies(document.cookie)

    return resolve_color_mode(declared, stored, window.matchMedia(SYSTEM_PREFERS_DARK).matches)
}

// Sets the mode of a document, leaving the attribute alone when it already
// holds the mode, so that nothing watching it sees a change.

export function set_color_mode(doc: Document, mode: ColorMode) {
    let root = doc.documentElement

    if (root.getAttribute(COLOR_MODE_ATTRIBUTE) != mode)
        root.setAttribute(COLOR_MODE_ATTRIBUTE, mode)
}

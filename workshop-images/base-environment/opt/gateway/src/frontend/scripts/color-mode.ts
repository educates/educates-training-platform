// The colour mode of the workshop dashboard, the instructions and the
// terminal page. A Theme declares the modes it supports with the
// --educates-color-modes custom property on :root of its stylesheets, and
// the workshop user chooses Light, Dark or System from the dashboard's menu.
// From the declaration, the choice stored in a cookie and whether the system
// prefers dark, it resolves the mode a page shows, whether the menu shows,
// and the menu's icon, and it reads and writes the cookie's value. It is
// given these as inputs and leaves the page to its callers.

export type ColorMode = "light" | "dark"

export type ColorModeChoice = ColorMode | "system"

export interface ColorModeState {
    // The mode the page shows, which it sets as its data-bs-theme.
    mode: ColorMode

    // The choice in force, which the menu checks.
    choice: ColorModeChoice

    // Whether the dashboard shows the menu.
    menu: boolean

    // The Font Awesome icon of the menu's button.
    icon: string
}

// The Font Awesome icon of each choice, which the menu's button shows for the
// choice in force and the menu shows by each item.

export const COLOR_MODE_ICONS: { readonly [choice in ColorModeChoice]: string } = {
    light: "fa-sun",
    dark: "fa-moon",
    system: "fa-circle-half-stroke",
}

// The choice a stored value names, or undefined for a value naming none.

export function color_mode_choice(value: string | undefined): ColorModeChoice | undefined {
    if (value == "light" || value == "dark" || value == "system")
        return value

    return undefined
}

// The modes a Theme's --educates-color-modes declares, read as
// getComputedStyle reads it: "light dark" for both, in either order, quoted
// or not, "dark" for dark alone, and "light", nothing or no mode Educates
// knows for light alone.

function declared_color_modes(declared: string): ColorMode[] {
    let words = declared.toLowerCase().replace(/["']/g, " ").split(/[\s,]+/)

    let light = words.includes("light")
    let dark = words.includes("dark")

    if (dark && light)
        return ["light", "dark"]

    return dark ? ["dark"] : ["light"]
}

export function resolve_color_mode(declared: string, stored: string | undefined, system_dark: boolean): ColorModeState {
    let modes = declared_color_modes(declared)

    if (modes.length == 1)
        return { mode: modes[0], choice: modes[0], menu: false, icon: COLOR_MODE_ICONS[modes[0]] }

    let choice: ColorModeChoice = color_mode_choice(stored) ?? "system"

    let mode: ColorMode = choice == "system" ? (system_dark ? "dark" : "light") : choice

    return {
        mode: mode,
        choice: choice,
        menu: true,
        icon: COLOR_MODE_ICONS[choice],
    }
}

// The cookie keeping the workshop user's choice.

export const COLOR_MODE_COOKIE = "educates-color-mode"

// The choice stored in a page's cookies, given as document.cookie gives them,
// or undefined when none is stored.

export function color_mode_from_cookies(cookies: string): ColorModeChoice | undefined {
    for (let cookie of cookies.split(";")) {
        let separator = cookie.indexOf("=")

        if (separator != -1 && cookie.slice(0, separator).trim() == COLOR_MODE_COOKIE)
            return color_mode_choice(cookie.slice(separator + 1).trim())
    }

    return undefined
}

// How long the cookie keeps a choice, in seconds.

const COLOR_MODE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60

export interface ColorModeCookieOptions {
    // The session's ingress domain, under which every session of the install
    // has its host, so that the choice reaches them all. Without one the
    // cookie is the page's host's alone.
    domain?: string

    // Whether the page is served over https.
    secure: boolean
}

// The cookie storing a choice, as a page assigns it to document.cookie. Over
// https it is SameSite=None and Secure, so that a choice made in a dashboard
// which a page of another site embeds is stored too, and over http, where a
// cookie can't be Secure, SameSite=Lax.

export function color_mode_cookie(choice: ColorModeChoice, options: ColorModeCookieOptions): string {
    let attributes = [`${COLOR_MODE_COOKIE}=${choice}`]

    if (options.domain)
        attributes.push(`Domain=${options.domain}`)

    attributes.push("Path=/", `Max-Age=${COLOR_MODE_COOKIE_MAX_AGE}`)

    if (options.secure)
        attributes.push("SameSite=None", "Secure")
    else
        attributes.push("SameSite=Lax")

    return attributes.join("; ")
}

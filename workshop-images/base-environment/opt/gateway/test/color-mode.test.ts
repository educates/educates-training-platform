import { test } from "node:test"
import * as assert from "node:assert/strict"

import { color_mode_cookie, color_mode_from_cookies, resolve_color_mode } from "../src/frontend/scripts/color-mode"

test("a Theme declaring light dark, with no choice stored, offers the menu and follows the system", () => {
    assert.deepEqual(resolve_color_mode("light dark", undefined, false), {
        mode: "light", choice: "system", menu: true, icon: "fa-circle-half-stroke"
    })

    assert.deepEqual(resolve_color_mode("light dark", undefined, true), {
        mode: "dark", choice: "system", menu: true, icon: "fa-circle-half-stroke"
    })
})

test("a Theme declaring light dark shows the stored choice of Light or Dark whatever the system prefers", () => {
    for (let system_dark of [false, true]) {
        assert.deepEqual(resolve_color_mode("light dark", "light", system_dark), {
            mode: "light", choice: "light", menu: true, icon: "fa-sun"
        })

        assert.deepEqual(resolve_color_mode("light dark", "dark", system_dark), {
            mode: "dark", choice: "dark", menu: true, icon: "fa-moon"
        })
    }
})

test("a Theme declaring light dark, with System stored, follows the system", () => {
    assert.deepEqual(resolve_color_mode("light dark", "system", false), {
        mode: "light", choice: "system", menu: true, icon: "fa-circle-half-stroke"
    })

    assert.deepEqual(resolve_color_mode("light dark", "system", true), {
        mode: "dark", choice: "system", menu: true, icon: "fa-circle-half-stroke"
    })
})

test("a stored value that names no choice counts as System", () => {
    for (let stored of ["", "Dark", "auto", "light dark"]) {
        assert.deepEqual(resolve_color_mode("light dark", stored, true), {
            mode: "dark", choice: "system", menu: true, icon: "fa-circle-half-stroke"
        }, `stored ${JSON.stringify(stored)}`)
    }
})

const STORED_CHOICES = [undefined, "light", "dark", "system"]

test("a Theme declaring dark is always dark, with no menu", () => {
    for (let stored of STORED_CHOICES) {
        for (let system_dark of [false, true]) {
            assert.deepEqual(resolve_color_mode("dark", stored, system_dark), {
                mode: "dark", choice: "dark", menu: false, icon: "fa-moon"
            }, `stored ${stored}, system dark ${system_dark}`)
        }
    }
})

test("a Theme declaring light, or declaring nothing, is always light, with no menu", () => {
    for (let declared of ["light", "", "   "]) {
        for (let stored of STORED_CHOICES) {
            for (let system_dark of [false, true]) {
                assert.deepEqual(resolve_color_mode(declared, stored, system_dark), {
                    mode: "light", choice: "light", menu: false, icon: "fa-sun"
                }, `declared ${JSON.stringify(declared)}, stored ${stored}, system dark ${system_dark}`)
            }
        }
    }
})

test("a declaration naming no mode Educates knows is light only", () => {
    for (let declared of ["auto", "normal", "only light", "light-dark"]) {
        assert.deepEqual(resolve_color_mode(declared, "dark", true), {
            mode: "light", choice: "light", menu: false, icon: "fa-sun"
        }, `declared ${JSON.stringify(declared)}`)
    }
})

test("a declaration names its modes in any order, quoted or not, in any case, among spaces or commas", () => {
    for (let declared of ["dark light", " light  dark ", "\"light dark\"", "'dark light'", "Light Dark", "light, dark"]) {
        assert.deepEqual(resolve_color_mode(declared, "dark", false), {
            mode: "dark", choice: "dark", menu: true, icon: "fa-moon"
        }, `declared ${JSON.stringify(declared)}`)
    }

    assert.deepEqual(resolve_color_mode("\"dark\"", undefined, false), {
        mode: "dark", choice: "dark", menu: false, icon: "fa-moon"
    })
})

test("the stored choice is read from the page's cookies", () => {
    assert.equal(color_mode_from_cookies("educates-color-mode=dark"), "dark")
    assert.equal(color_mode_from_cookies("workshop-session-id=abc; educates-color-mode=light; _ga=GA1.1"), "light")
    assert.equal(color_mode_from_cookies("a=1;educates-color-mode=system"), "system")
})

test("cookies storing no choice, or one naming none, give no stored choice", () => {
    for (let cookies of ["", "workshop-session-id=abc", "educates-color-mode=", "educates-color-mode=auto", "x-educates-color-mode=dark"]) {
        assert.equal(color_mode_from_cookies(cookies), undefined, `cookies ${JSON.stringify(cookies)}`)
    }
})

test("a choice is stored for a year in a cookie on the ingress domain, SameSite=Lax over http", () => {
    assert.equal(color_mode_cookie("dark", { domain: "educates.test", secure: false }),
        "educates-color-mode=dark; Domain=educates.test; Path=/; Max-Age=31536000; SameSite=Lax")
})

test("over https the cookie is SameSite=None and Secure, so that a page embedding the dashboard from another site can store it", () => {
    assert.equal(color_mode_cookie("system", { domain: "labs.example.com", secure: true }),
        "educates-color-mode=system; Domain=labs.example.com; Path=/; Max-Age=31536000; SameSite=None; Secure")
})

test("without an ingress domain the cookie is the page's host's alone", () => {
    for (let domain of [undefined, ""]) {
        assert.equal(color_mode_cookie("light", { domain, secure: false }),
            "educates-color-mode=light; Path=/; Max-Age=31536000; SameSite=Lax")
    }
})

test("the cookie written is read back as the choice", () => {
    for (let choice of ["light", "dark", "system"] as const) {
        let cookie = color_mode_cookie(choice, { domain: "educates.test", secure: true })

        assert.equal(color_mode_from_cookies(`other=1; ${cookie.split(";")[0]}`), choice)
    }
})

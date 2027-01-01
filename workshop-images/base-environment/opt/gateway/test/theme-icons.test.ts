import { test, TestContext } from "node:test"
import * as assert from "node:assert/strict"
import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import * as pug from "pug"

import { theme_icons } from "../src/backend/modules/theme-icons"

const VIEWS = path.join(process.cwd(), "src/backend/views")

const EDUCATES_ICON = '<link rel="shortcut icon" href="/static/images/favicon.ico"/>'

// The directory of a Theme holding the files, each given by its contents.

function theme_directory(t: TestContext, files: { [name: string]: string }): string {
    let directory = fs.mkdtempSync(path.join(os.tmpdir(), "theme-icons-"))

    t.after(() => fs.rmSync(directory, { recursive: true }))

    for (let name in files)
        fs.writeFileSync(path.join(directory, name), files[name])

    return directory
}

function names(directory: string): string[] {
    return theme_icons(directory).map((icon) => icon.name)
}

// The links to icons in the terminal page shown with the Theme's icons.

function links(directory: string): string[] {
    let html = pug.renderFile(path.join(VIEWS, "terminal-page.pug"), { theme_icons: theme_icons(directory) })

    return html.match(/<link rel="(?:shortcut )?icon"[^>]*>/g) || []
}

test("a Theme without icons, or no Theme, gives none", (t) => {
    let directory = theme_directory(t, { "workshop-dashboard.css": ":root {}", "logo.svg": "<svg/>" })

    assert.deepEqual(names(directory), [])
    assert.deepEqual(names(path.join(directory, "missing")), [])
})

test("a Theme gives every icon it holds, with the SVG last", (t) => {
    let directory = theme_directory(t, { "favicon.svg": "<svg/>", "favicon.png": "png", "favicon.ico": "ico" })

    assert.deepEqual(names(directory), ["favicon.ico", "favicon.png", "favicon.svg"])
})

test("an empty icon counts as none", (t) => {
    let directory = theme_directory(t, { "favicon.ico": "", "favicon.png": "png" })

    assert.deepEqual(names(directory), ["favicon.png"])
})

test("a page links Educates' icon for a Theme without one", (t) => {
    assert.deepEqual(links(theme_directory(t, { "favicon.ico": "" })), [EDUCATES_ICON])
})

test("a page links the Theme's icons in place of Educates'", (t) => {
    let directory = theme_directory(t, { "favicon.ico": "ico", "favicon.svg": "<svg/>" })

    assert.deepEqual(links(directory), [
        '<link rel="icon" href="/static/theme/favicon.ico" sizes="32x32"/>',
        '<link rel="icon" href="/static/theme/favicon.svg" type="image/svg+xml"/>'
    ])
})

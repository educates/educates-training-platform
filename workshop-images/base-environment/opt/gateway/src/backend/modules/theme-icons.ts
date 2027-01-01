import * as fs from "fs"
import * as path from "path"

// An icon a Theme gives the browser tab, as the attributes of the link to it.

export interface ThemeIcon {
    name: string
    type?: string
    sizes?: string
}

// The icons a Theme can hold, in the order a page links them. The size keeps
// browsers which would otherwise take an ICO file over an SVG one from doing
// so.

const THEME_ICONS: ThemeIcon[] = [
    { name: "favicon.ico", sizes: "32x32" },
    { name: "favicon.png", type: "image/png" },
    { name: "favicon.svg", type: "image/svg+xml" }
]

// Returns the icons the Theme in the directory holds. An empty file counts as
// none, since a Theme can leave any of its files empty.

export function theme_icons(theme_directory: string = "/opt/eduk8s/theme"): ThemeIcon[] {
    return THEME_ICONS.filter((icon) => {
        let stats = fs.statSync(path.join(theme_directory, icon.name), { throwIfNoEntry: false })

        return stats !== undefined && stats.size > 0
    })
}

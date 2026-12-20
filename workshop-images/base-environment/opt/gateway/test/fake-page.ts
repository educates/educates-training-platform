// A stand-in for the browser page the colour mode menu runs in, installed
// as the globals the menu's code reads: the document, with its root element,
// its cookies and the elements it creates, getComputedStyle, which gives the
// Theme's declaration of its modes, and the window, with the system's
// preference and the page's protocol. Its elements hold a tag name,
// attributes, classes, text, children and listeners, know whether they have
// focus and whether the browser would draw it, and find their descendants by
// a simple selector, enough for the menu's markup and the buttons of a bar.

export class FakeElement {
    readonly attributes = new Map<string, string>()
    readonly classes = new Set<string>()
    readonly children: FakeElement[]
    private text = ""
    private focus_visible = false
    private listeners = new Map<string, Array<(event: object) => void>>()

    constructor(attributes: { [name: string]: string } = {}, children: FakeElement[] = [], readonly tagName = "DIV") {
        for (let [name, value] of Object.entries(attributes))
            this.setAttribute(name, value)

        this.children = children
    }

    get textContent(): string {
        return this.text + this.children.map((child) => child.textContent).join("")
    }

    set textContent(text: string) {
        this.children.length = 0
        this.text = text
    }

    append(...children: FakeElement[]) {
        this.children.push(...children)
    }

    replaceChildren(...children: FakeElement[]) {
        this.text = ""
        this.children.length = 0
        this.children.push(...children)
    }

    getAttribute(name: string): string | null {
        if (name == "class")
            return [...this.classes].join(" ")

        return this.attributes.get(name) ?? null
    }

    setAttribute(name: string, value: string) {
        if (name == "class") {
            this.classes.clear()
            value.split(/\s+/).filter((c) => c).forEach((c) => this.classes.add(c))
        }
        else {
            this.attributes.set(name, value)
        }
    }

    readonly classList = {
        add: (...names: string[]) => names.forEach((n) => this.classes.add(n)),
        remove: (...names: string[]) => names.forEach((n) => this.classes.delete(n)),
        contains: (name: string) => this.classes.has(name),
        toggle: (name: string, force?: boolean) => {
            let on = force ?? !this.classes.has(name)
            on ? this.classes.add(name) : this.classes.delete(name)
            return on
        },
    }

    addEventListener(type: string, listener: (event: object) => void) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
    }

    dispatch(type: string, fields: object = {}) {
        for (let listener of this.listeners.get(type) ?? [])
            listener({ type, currentTarget: this, preventDefault: () => {}, ...fields })
    }

    click() {
        this.dispatch("click")
    }

    // Focus reaches the element, by the keyboard, which the browser draws a
    // focus ring for and matches :focus-visible, or by a click, which it
    // doesn't.
    focus(by: "keyboard" | "click") {
        this.focus_visible = by == "keyboard"
        this.dispatch("focus")
    }

    blur() {
        this.focus_visible = false
        this.dispatch("blur")
    }

    // A key is pressed while the element has focus.
    press(key: string) {
        this.dispatch("keydown", { key })
    }

    // Matches "#id", ".class", "[name]", '[name="value"]' or ":focus-visible".
    matches(selector: string): boolean {
        if (selector == ":focus-visible")
            return this.focus_visible

        let id = /^#([\w-]+)$/.exec(selector)
        if (id)
            return this.attributes.get("id") == id[1]

        let name = /^\.([\w-]+)$/.exec(selector)
        if (name)
            return this.classes.has(name[1])

        let attribute = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(selector)
        if (attribute)
            return attribute[2] === undefined ? this.getAttribute(attribute[1]) !== null : this.getAttribute(attribute[1]) == attribute[2]

        throw new Error(`the fake page can't match the selector ${selector}`)
    }

    querySelectorAll(selector: string): FakeElement[] {
        let found: FakeElement[] = []

        for (let child of this.children) {
            if (child.matches(selector))
                found.push(child)

            found.push(...child.querySelectorAll(selector))
        }

        return found
    }

    querySelector(selector: string): FakeElement | null {
        return this.querySelectorAll(selector)[0] ?? null
    }
}

// el builds an element with its classes, given as "a b", other attributes
// and children.
export function el(classes: string, attributes: { [name: string]: string } = {}, children: FakeElement[] = []): FakeElement {
    return new FakeElement({ class: classes, ...attributes }, children)
}

// colorModeMenuPlaceholder builds the empty placeholder the dashboard's bar
// and the portal's navbar hold for the menu.
export function colorModeMenuPlaceholder(): FakeElement {
    return el("btn-group d-none", { id: "color-mode-menu" })
}

// A cookie the page holds, with the domain it was stored on, or none when
// it is the page's host's alone, and its other attributes.
export interface FakeCookie {
    name: string
    value: string
    domain?: string
    attributes: string[]
}

export interface FakePageOptions {
    // The Theme's declaration of its modes, as getComputedStyle reads it.
    declared: string

    // Whether the system prefers dark.
    system_dark?: boolean

    // The page's protocol, "http:" or "https:".
    protocol?: string

    // The domains the browser refuses a cookie on, as a public suffix.
    refused_domains?: string[]

    // Whether the browser stores no cookie at all, as for a page which a
    // page of another site embeds.
    stores_no_cookies?: boolean

    // The cookies the page holds already.
    cookies?: FakeCookie[]
}

export class FakePage {
    readonly root = new FakeElement()
    readonly cookies: FakeCookie[]
    private system_dark: boolean
    private system_listeners: Array<() => void> = []

    constructor(private options: FakePageOptions) {
        this.system_dark = options.system_dark ?? false
        this.cookies = [...(options.cookies ?? [])]
    }

    // The mode the page shows, its root element's data-bs-theme.
    get mode(): string | null {
        return this.root.getAttribute("data-bs-theme")
    }

    // The system comes to prefer dark, or light, and the page hears of it.
    prefer(dark: boolean) {
        this.system_dark = dark
        this.system_listeners.forEach((listener) => listener())
    }

    private store_cookie(text: string) {
        let [pair, ...attributes] = text.split(";").map((part) => part.trim())
        let separator = pair.indexOf("=")
        let name = pair.slice(0, separator)
        let value = pair.slice(separator + 1)

        let domain = attributes.find((a) => /^domain=/i.test(a))?.slice("domain=".length)

        if (this.options.stores_no_cookies || (domain && this.options.refused_domains?.includes(domain)))
            return

        let others = attributes.filter((a) => !/^domain=/i.test(a))
        let held = this.cookies.findIndex((c) => c.name == name && c.domain == domain)
        let cookie = { name, value, domain, attributes: others }

        if (held == -1)
            this.cookies.push(cookie)
        else
            this.cookies[held] = cookie
    }

    // Installs the page as the globals the menu's code reads.
    install() {
        let page = this

        let document = {
            documentElement: this.root,
            createElement: (tag: string) => new FakeElement({}, [], tag.toUpperCase()),
            get cookie() {
                return page.cookies.map((c) => `${c.name}=${c.value}`).join("; ")
            },
            set cookie(text: string) {
                page.store_cookie(text)
            },
        }

        let window = {
            location: { protocol: this.options.protocol ?? "http:" },
            matchMedia: (query: string) => {
                if (query != "(prefers-color-scheme: dark)")
                    throw new Error(`the fake page answers no media query ${query}`)

                return {
                    get matches() {
                        return page.system_dark
                    },
                    addEventListener: (type: string, listener: () => void) => {
                        if (type == "change")
                            page.system_listeners.push(listener)
                    },
                    removeEventListener: (type: string, listener: () => void) => {
                        page.system_listeners = page.system_listeners.filter((l) => l != listener)
                    },
                }
            },
        }

        let getComputedStyle = (element: FakeElement) => ({
            getPropertyValue: (name: string) => (element == page.root && name == "--educates-color-modes" ? page.options.declared : ""),
        })

        Object.assign(globalThis, { document, window, getComputedStyle })

        return this
    }
}

// A Bootstrap tooltip, recording what was asked of it.
export class FakeTooltip {
    readonly calls: string[] = []

    show() {
        this.calls.push("show")
    }

    hide() {
        this.calls.push("hide")
    }

    disable() {
        this.calls.push("disable")
    }

    enable() {
        this.calls.push("enable")
    }
}

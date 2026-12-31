// The tooltips of the buttons of the workshop dashboard's bar and of the
// training portal's navbar, the colour mode menu's button among them. They
// reach Bootstrap only through the tooltip they are given, so that the
// dashboard, which bundles Bootstrap, and the portal, which loads its own,
// both use them.

// The options of the bar's tooltips: a tooltip shows on hover half a second
// after the pointer comes to rest, so that tooltips don't flash as the
// pointer sweeps across a row of buttons. It opens below its button,
// whatever room there is beside it, and slides sideways to stay on screen,
// so that it never covers the button beside it, as it would if it fell back
// to the left or right of its button.
//
// Bootstrap's focus trigger is left out, since a click focuses a button too,
// and the tooltip would then stay up until the button loses focus. A tooltip
// shows on keyboard focus through show_tooltip_on_keyboard_focus() instead.

export const BAR_TOOLTIP_OPTIONS: { trigger: "hover", placement: "bottom", fallbackPlacements: string[], delay: { show: number, hide: number } } = {
    trigger: "hover",
    placement: "bottom",
    fallbackPlacements: ["bottom"],
    delay: { show: 500, hide: 0 },
}

// A Bootstrap tooltip, as the bar uses it.

export interface BarTooltip {
    show(): void
    hide(): void
    disable(): void
    enable(): void
}

// Shows a button's tooltip when keyboard focus reaches the button, which the
// browser marks by matching :focus-visible, and not when a click focuses it.
// The tooltip hides when focus leaves the button, and on Escape. The tooltip
// is looked up each time, as it may be made after this is called, and may be
// on another element than the button, as a button opening a dropdown menu
// has it.

export function show_tooltip_on_keyboard_focus(button: Element | null, tooltip: () => BarTooltip | null | undefined) {
    button?.addEventListener("focus", () => {
        if (button.matches(":focus-visible"))
            tooltip()?.show()
    })

    button?.addEventListener("blur", () => tooltip()?.hide())

    button?.addEventListener("keydown", (event) => {
        if ((event as KeyboardEvent).key == "Escape")
            tooltip()?.hide()
    })
}

// A button opening a dropdown menu has its tooltip on a span laid over it,
// since Bootstrap keeps one component on an element and the button holds the
// dropdown. The tooltip hides while the menu is open, so that it doesn't
// cover the menu's items. Bootstrap raises its events as native events,
// which a jQuery handler of the dashboard's never sees, since jQuery is not
// global there.

export function hide_tooltip_while_menu_open(button: Element | null, tooltip: () => BarTooltip | null | undefined) {
    button?.addEventListener("show.bs.dropdown", () => {
        tooltip()?.hide()
        tooltip()?.disable()
    })

    button?.addEventListener("hidden.bs.dropdown", () => tooltip()?.enable())
}

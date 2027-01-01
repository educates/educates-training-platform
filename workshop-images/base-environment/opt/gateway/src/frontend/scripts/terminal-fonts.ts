// The wait for the fonts of the terminals, which the workshop dashboard makes
// before it builds them, so that they measure and draw their text in the
// fonts from the start. The dashboard is built however the wait ends, since a
// terminal in another font is of more use than none.

// A font as fontfaceobserver loads it, which rejects when the web browser
// can't get the font, or hasn't within the observer's timeout.

export interface TerminalFont {
    load(): Promise<unknown>
}

// Waits until each of the fonts has loaded or failed to, and says whether all
// of them loaded. It never rejects.

export async function load_terminal_fonts(fonts: TerminalFont[]): Promise<boolean> {
    let results = await Promise.allSettled(fonts.map((font) => font.load()))

    return results.every((result) => result.status == "fulfilled")
}

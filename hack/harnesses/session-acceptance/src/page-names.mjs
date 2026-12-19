// How a problem names a page of the session holding an element, the
// dashboard or the instructions, the instructions taking a plural verb.

// possessive returns the page's name as a possessive, as in "the
// instructions' page" or "the dashboard's dialog".
export function possessive(page) {
  return page === "instructions" ? "the instructions'" : `the ${page}'s`;
}

// shows returns the verb show agreeing with the page.
export function shows(page) {
  return page === "instructions" ? "show" : "shows";
}

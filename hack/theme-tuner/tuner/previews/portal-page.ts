// The tuner's own script in each previewed page of the training portal. It shows
// the notice the tuner asks for, and stays on the page it is of.

import { shownEvent, type Shown } from "./messages.ts";

// The path of the preview, and that of the page in it, before the one of the
// notice on it, if any.
const [, preview, page] = /^(\/preview\/\w+\/portal\/)([^/]+\/)/.exec(location.pathname)!;

// The portal renders its notices into the page, so each is a page of its own.
document.addEventListener(shownEvent, (event) => {
  const { parts } = (event as CustomEvent<Shown>).detail;
  const path = preview + (parts.find((part) => part.startsWith(page)) ?? page);
  if (location.pathname !== path) location.replace(path);
});

// Where the links and the forms lead is the portal's, and isn't here.
document.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a[href]")) event.preventDefault();
});
document.addEventListener("submit", (event) => event.preventDefault());

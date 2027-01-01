// Which requests the tuner's server refuses: those which aren't from its own
// page. A page of another web site which the person visits meanwhile could
// otherwise read the Theme, or have the tuner act on it.

import type { IncomingHttpHeaders } from "node:http";

// Why a request is refused, or undefined when it isn't. `address` is the one
// the server is at, such as "http://127.0.0.1:8766".
export function foreignRequestRefusal(headers: IncomingHttpHeaders, address: string): string | undefined {
  // A web site can have a host name of its own lead to this machine.
  if (headers.host !== new URL(address).host) return `The theme tuner answers at ${address}/ alone.`;
  if (headers.origin !== undefined && headers.origin !== address) return otherPage;
  // A request without an origin says in these whose page it is from. Following
  // a link to the tuner is all that another page can have the browser do.
  const site = headers["sec-fetch-site"] ?? "same-origin";
  const isLink = headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document";
  if (site !== "same-origin" && site !== "none" && !isLink) return otherPage;
  return undefined;
}

const otherPage = "The theme tuner answers its own page alone.";

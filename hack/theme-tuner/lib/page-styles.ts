// The styles Educates gives each page, before a Theme's.

import { join } from "node:path";
import { bootstrap, stylesheets } from "./checkout.ts";
import type { PageKind } from "./components.ts";
import { readStylesheet, type Declaration } from "./stylesheet.ts";

// The declarations of the stylesheets each page loads, in the order they apply.
export async function readPageStyles(checkout: string): Promise<Record<PageKind, Declaration[]>> {
  const read = async (file: string) => (await readStylesheet(join(checkout, file), file)).declarations;
  const shared = await read(bootstrap);
  return {
    dashboard: [...shared, ...(await read(stylesheets.dashboard))],
    instructions: [...shared, ...(await read(stylesheets.instructions))],
    portal: [...shared, ...(await read(stylesheets.portal))],
  };
}

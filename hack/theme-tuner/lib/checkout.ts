// The files of an Educates checkout the tool reads, by their path in it.

import { access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError } from "./command.ts";

// The checkout holding the tool.
export const ownCheckout = fileURLToPath(new URL("../../..", import.meta.url));

// Each page's own stylesheet, which declares the tokens the page reads.
export const stylesheets = {
  dashboard: "workshop-images/base-environment/opt/gateway/src/frontend/styles/educates.css",
  instructions: "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/styles/educates.css",
  portal: "training-portal/src/project/static/styles/project.css",
} as const;

// The list of tokens the dashboard sets its terminals' colours and font size
// from.
export const terminalTokens = "workshop-images/base-environment/opt/gateway/src/frontend/scripts/terminal-theme.ts";

// Refuses a directory given as a checkout which has none of the files above.
export async function requireCheckout(directory: string): Promise<void> {
  for (const file of [...Object.values(stylesheets), terminalTokens]) {
    await access(join(directory, file)).catch(() => {
      throw new UsageError(`${directory} is not a checkout of Educates 4.0 or later, since it has no ${file}`);
    });
  }
}

// The files of an Educates checkout the tool reads, by their path in it.

import { access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError } from "./command.ts";

// The checkout holding the tool.
export const ownCheckout = fileURLToPath(new URL("../../..", import.meta.url));

// The directory of the workshop gateway, which serves the workshop dashboard.
export const gateway = "workshop-images/base-environment/opt/gateway";

// Each page's own stylesheet, which declares the tokens the page reads.
export const stylesheets = {
  dashboard: `${gateway}/src/frontend/styles/educates.css`,
  instructions: "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/styles/educates.css",
  portal: "training-portal/src/project/static/styles/project.css",
} as const;

// Bootstrap's stylesheet, which each page loads before its own. Educates keeps
// a copy for the instructions and one for the portal at the release of
// Bootstrap the dashboard installs, so this one stands for all three.
export const bootstrap =
  "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static/libraries/bootstrap/css/bootstrap.min.css";

// The list of tokens the dashboard sets its terminals' colours and font size
// from.
export const terminalTokens = `${gateway}/src/frontend/scripts/terminal-theme.ts`;

// The directory of Educates' default Theme, which the session-manager chart
// makes a Secret of, with an empty value for each file that isn't there.
export const defaultTheme =
  "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme";

// The stylesheet with which it colours the terminals, and all it has.
export const defaultDashboardTheme = `${defaultTheme}/workshop-dashboard.css`;
export const defaultThemeStylesheets = [
  defaultDashboardTheme,
  `${defaultTheme}/workshop-instructions.css`,
  `${defaultTheme}/training-portal.css`,
];

// What repeats the values of these stylesheets: the page of the user docs on
// themes, and the operator's test of the default Theme.
export const themesPage = "project-docs/installation-guides/workshop-themes.md";
export const operatorThemeTest = "installer/operator/internal/controller/platform/website_theme_test.go";

// Refuses a directory given as a checkout which lacks one of the files the
// theme tokens are read from, or of the `others` a command needs.
export async function requireCheckout(directory: string, ...others: string[]): Promise<void> {
  for (const file of [...Object.values(stylesheets), bootstrap, terminalTokens, ...others]) {
    await access(join(directory, file)).catch(() => {
      throw new UsageError(`${directory} is not a checkout of Educates 4.0 or later, since it has no ${file}`);
    });
  }
}

// `tune <directory>`: opens the tuner on a Theme, or `tune --defaults` on the
// defaults of Educates itself.

import { once } from "node:events";
import { realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { defaultTheme, defaultThemeStylesheets, ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { requireThemeDirectory } from "../lib/theme.ts";
import { previews, requireTools } from "../tuner/previews.ts";
import { startServer } from "../tuner/server.ts";

// The same one each time, since the web browser keeps the changes by address.
const defaultPort = "8766";

const names = new Intl.ListFormat("en-GB").format(previews.map(({ name }) => name));

export const usage = `Usage: theme-tuner.ts tune [options] <directory>
       theme-tuner.ts tune [options] --defaults

Opens the tuner on the Theme whose files are in <directory>. It serves a page
on this machine alone, prints its address, and runs until it is interrupted.
The changes made there are written to the Theme's three stylesheets once you
have seen their diff and confirmed it.

With --defaults it opens on Educates' own defaults, for a maintainer of
Educates. The changes are then written to the stylesheets of the checkout which
every install starts from: those of the workshop dashboard, the workshop
instructions and the training portal, and the default Theme.

Options:
  --defaults          Edit Educates' own defaults, in place of a Theme.
  --preview <name>    A preview to open, which can be given more than once. Only
                      the tools of those opened are needed. By default, every
                      preview is open. The name is one of
                      ${names}.
  --port <port>       The port to serve the page on, or 0 for a free one. By
                      default, ${defaultPort}. The web browser keeps the changes made in
                      the tuner for each address, so another port starts afresh.
  --checkout <dir>    The Educates checkout to take the pages from, and with
                      --defaults the one to edit. By default, the one this tool
                      is in.

Exit status: 0 once it is interrupted, 1 when it can't start, 2 when the
command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: {
      defaults: { type: "boolean", default: false },
      preview: { type: "string", multiple: true },
      port: { type: "string", default: defaultPort },
      checkout: { type: "string", default: ownCheckout },
    },
  });
  // Editing Educates itself has to be asked for, so nothing given isn't enough.
  if (positionals.length !== (values.defaults ? 0 : 1)) {
    throw new UsageError("give either the directory of a Theme or --defaults, for Educates' own defaults");
  }
  const [directory] = positionals;
  if (!/^\d{1,5}$/.test(values.port) || Number(values.port) > 65535) {
    throw new UsageError("--port takes the number of a port, such as 8767, or 0 for a free one");
  }
  const unknown = values.preview?.find((name) => !previews.some((preview) => preview.name === name));
  if (unknown !== undefined) throw new UsageError(`there is no preview ${unknown}, only ${names}`);
  const open = previews.filter(({ name }) => values.preview?.includes(name) ?? true);
  if (!values.defaults) await requireThemeDirectory(directory);
  await requireCheckout(values.checkout, ...(values.defaults ? Object.values(defaultThemeStylesheets) : []));
  await requireTools(values.checkout, open);

  const interrupted = Promise.race([once(process, "SIGINT"), once(process, "SIGTERM"), makeGone()]);
  const server = await startServer(Number(values.port), {
    checkout: resolve(values.checkout),
    opened: values.defaults ? "defaults" : "theme",
    theme: await realpath(values.defaults ? join(values.checkout, defaultTheme) : directory),
    previews: open,
  }).catch((error) => {
    if (error.code !== "EADDRINUSE") throw error;
    throw new Error(
      `port ${values.port} is in use, perhaps by another tuner: stop that one, or give another port with --port, ` +
        "where the changes made in the tuner at this one don't show",
    );
  });
  const opened = values.defaults
    ? `Educates' own defaults, whose files are in the checkout ${resolve(values.checkout)}`
    : directory;
  process.stdout.write(`The tuner is open on ${opened}, at ${server.address}/\nPress Ctrl+C to stop it.\n`);
  await interrupted;
  await server.close();
  return exitCodes.success;
}

// Waits until the make which runs the tuner is gone. One which is killed can't
// stop it, and would leave it running with its port taken. A tuner which make
// didn't start can outlive who did, so that it can be left in the background.
function makeGone(): Promise<void> {
  const { ppid } = process;
  return new Promise((resolve) => {
    if (!process.env.MAKELEVEL) return;
    const timer = setInterval(() => {
      if (process.ppid === ppid) return;
      clearInterval(timer);
      resolve();
    }, 500);
    timer.unref();
  });
}

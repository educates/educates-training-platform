#!/usr/bin/env node
// The theme tuner's command line. It picks a command from the table below and
// runs it. Each command is a module of its own in commands/, imported only
// when it is asked for, so that a command which needs installed packages
// doesn't keep the others from running without them.

import { exitCodes, UsageError, type Command } from "./lib/command.ts";

const commands: Record<string, { summary: string; load: () => Promise<Command> }> = {
  brand: {
    summary: "Read a brand's colours, fonts and corner radii from a website.",
    load: () => import("./commands/brand.ts"),
  },
  check: {
    summary: "Check a Theme for the mistakes that break it.",
    load: () => import("./commands/check.ts"),
  },
  "check-components": {
    summary: "Check the component map against Educates' theme tokens.",
    load: () => import("./commands/check-components.ts"),
  },
  "check-tuner": {
    summary: "Check the tuner and the component map's selectors in Chrome.",
    load: () => import("./commands/check-tuner.ts"),
  },
  draft: {
    summary: "Draft a Theme from the colours, fonts and corner radii of a brand.",
    load: () => import("./commands/draft.ts"),
  },
  font: {
    summary: "Add an openly licensed font to a Theme, which then serves it itself.",
    load: () => import("./commands/font.ts"),
  },
  tune: {
    summary: "Open a Theme in the tuner, to edit it on the pages of Educates.",
    load: () => import("./commands/tune.ts"),
  },
};

const nameWidth = Math.max(...Object.keys(commands).map((name) => name.length)) + 2;

const usage = `Usage: theme-tuner.ts <command> [options]

Works on an Educates Theme, whose files are in a directory of its own.

Commands:
${Object.entries(commands)
  .map(([name, { summary }]) => `  ${name.padEnd(nameWidth)}${summary}`)
  .join("\n")}

Run a command with --help for its options.

Exit status: 0 on success, 1 when a check or a command fails, 2 when the
command line is misused.
`;

async function main([name, ...args]: string[]): Promise<number> {
  if (name === "--help" || name === "-h") {
    process.stdout.write(usage);
    return exitCodes.success;
  }
  if (name === undefined) {
    process.stderr.write(usage);
    return exitCodes.misuse;
  }
  if (!Object.hasOwn(commands, name)) {
    process.stderr.write(`theme-tuner: there is no command ${name}\n\n${usage}`);
    return exitCodes.misuse;
  }
  const command = await commands[name].load();
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(command.usage);
    return exitCodes.success;
  }
  try {
    return await command.run(args);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`theme-tuner ${name}: ${error.message}\n\n${command.usage}`);
      return exitCodes.misuse;
    }
    process.stderr.write(`theme-tuner ${name}: ${error instanceof Error ? error.message : error}\n`);
    return exitCodes.failure;
  }
}

process.exitCode = await main(process.argv.slice(2));

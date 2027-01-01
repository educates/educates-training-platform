// What every command of the theme tuner shares: the form a command's module
// has, the exit codes, and how misuse of the command line is reported.

import { parseArgs, type ParseArgsConfig } from "node:util";

// The exit codes. A command which can't do its work, such as one that can't
// read a file, exits 1 as a failed check does, with the reason on standard
// error.
export const exitCodes = { success: 0, failure: 1, misuse: 2 } as const;

// What a command's module exports.
export interface Command {
  // Its usage, printed for --help, and after the error for misuse.
  usage: string;
  // Runs it with the arguments that follow its name, and gives the exit code.
  run(args: string[]): Promise<number>;
}

// Misuse of the command line, which prints the message and the usage, and
// exits 2.
export class UsageError extends Error {}

// Reads a command's options and positional arguments with Node's parseArgs,
// reporting what it refuses, such as an unknown option, as misuse.
export function parseCommandLine<T extends ParseArgsConfig>(config: T): ReturnType<typeof parseArgs<T>> {
  try {
    return parseArgs(config);
  } catch (error) {
    if (error instanceof TypeError && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS_")) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

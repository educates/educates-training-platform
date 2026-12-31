// What the page sends to save, read with nothing taken for granted: a request
// can come from any program on this machine.

import type { IncomingMessage } from "node:http";
import type { Mode } from "../../lib/color-modes.ts";
import { valueOf } from "../../lib/stylesheet.ts";
import type { Catalogue } from "../catalogue.ts";
import { Refused } from "../refused.ts";
import { tokenValueProblem, valueProblem, type Changes } from "../values.ts";

// More than the changes to every token come to.
const mostBytes = 1024 * 1024;

export async function readBody(request: IncomingMessage): Promise<unknown> {
  // A form of another web site can't send this type.
  if (!/^application\/json\b/i.test(request.headers["content-type"] ?? "")) {
    throw new Refused("The tuner takes JSON alone here.", 415);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= mostBytes) chunks.push(chunk);
  }
  if (size > mostBytes) throw new Refused("There is more here than the changes to a Theme.", 413);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw malformed();
  }
}

export function idIn(body: unknown): string {
  const { id } = fieldsOf(body, ["id"]);
  if (typeof id !== "string") throw malformed();
  return id;
}

export function changesIn(body: unknown): Changes {
  const { modes, tokens } = fieldsOf(body, ["modes", "tokens"]);
  const changed = Object.entries(fieldsOf(tokens)).map(([name, values]) => {
    const { light, dark } = fieldsOf(values, ["light", "dark"]);
    const given = [["light", light], ["dark", dark]].filter(([, value]) => value !== undefined);
    return [name, Object.fromEntries(given.map(([mode, value]) => [mode, tokenValue(name, value)]))];
  });
  return { ...(modes !== undefined && { modes: modesIn(modes) }), tokens: Object.fromEntries(changed) };
}

function modesIn(modes: unknown): Mode[] {
  const offered = (["light", "dark"] as const).filter((mode) => Array.isArray(modes) && modes.includes(mode));
  if (offered.length === 0 || (modes as unknown[]).length !== offered.length) throw malformed();
  return offered;
}

function tokenValue(name: string, given: unknown): string | null {
  if (given === null) return null;
  if (typeof given !== "string") throw malformed();
  const value = valueOf(given);
  const problem = valueProblem(given) ?? (value === undefined ? "it doesn't stay one value there" : undefined);
  if (problem) throw unfit(name, given, problem);
  return value!;
}

// Refuses changes which give a colour a value that can't be one.
export function requireColors({ tokens }: Catalogue, { tokens: changed }: Changes): void {
  for (const { name, holds } of tokens) {
    if (!Object.hasOwn(changed, name)) continue;
    for (const value of Object.values(changed[name])) {
      const problem = value === null ? undefined : tokenValueProblem(value, holds);
      if (problem) throw unfit(name, value!, problem);
    }
  }
}

function unfit(name: string, value: string, problem: string): Refused {
  return new Refused(`${JSON.stringify(value)} can't be the value of ${name}, since ${problem}.`, 400);
}

// The fields of an object, which has none but those named, when they are.
function fieldsOf(value: unknown, names?: string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw malformed();
  if (names && !Object.keys(value).every((name) => names.includes(name))) throw malformed();
  return value as Record<string, unknown>;
}

function malformed(): Refused {
  return new Refused("This isn't what the tuner's page sends.", 400);
}

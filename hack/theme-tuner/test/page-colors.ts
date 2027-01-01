// Works out the colour which a page shows for a custom property, apart from the
// tool's own code for that. It reads only the ways the tests write a colour.

type Channels = [red: number, green: number, blue: number];

// The value a page has for a custom property, or undefined for none.
type Values = (name: string) => string | undefined;

const named: Record<string, string> = { black: "#000", teal: "#008080" };

// The channels of a property's colour as a triplet has them, such as
// "13, 110, 253", or undefined when it has none or one that isn't read here.
export function tripletOf(name: string, values: Values): string | undefined {
  return channelsOf(`var(${name})`, values)?.map(Math.round).join(", ");
}

function channelsOf(value: string, values: Values): Channels | undefined {
  const text = replaced(value, values);
  return text === undefined ? undefined : read(text);
}

// The value with each var() in it replaced, or undefined when one can't be. A
// reference whose property has no value takes its fallback.
function replaced(value: string, values: Values): string | undefined {
  const start = value.indexOf("var(");
  if (start < 0) return value;
  const end = closing(value, start + 4);
  const [name, ...fallback] = splitAtCommas(value.slice(start + 4, end));
  // A property which leads back to itself has no value.
  const own = leadsTo(name, name, values) ? undefined : values(name);
  const given = own === undefined ? undefined : replaced(own, values);
  const used = given ?? (fallback.length > 0 ? replaced(fallback.join(", "), values) : undefined);
  return used === undefined ? undefined : replaced(value.slice(0, start) + used + value.slice(end + 1), values);
}

// Whether the value of a property refers to another, by itself or through others.
export function leadsTo(name: string, other: string, values: Values, seen = new Set<string>()): boolean {
  const references = [...(values(name) ?? "").matchAll(/var\( ?(--[\w-]+)/g)].map(([, each]) => each);
  return references.some((each) => {
    if (each === other) return true;
    if (seen.has(each)) return false;
    return leadsTo(each, other, values, seen.add(each));
  });
}

function read(value: string): Channels | undefined {
  const text = named[value] ?? value.toLowerCase();
  const [, short, long] = /^#(?:([\da-f]{3})|([\da-f]{6}))$/.exec(text) ?? [];
  const hex = long ?? short?.replace(/./g, "$&$&");
  if (hex) return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Channels;
  const [, channels] = /^rgb\((\d+[, ]+\d+[, ]+\d+)\)$/.exec(text) ?? [];
  if (channels) return channels.split(/[, ]+/).map(Number) as Channels;
  const [, mixed] = /^color-mix\(in srgb, (.*)\)$/.exec(text) ?? [];
  if (mixed === undefined) return undefined;
  const [first, second] = splitAtCommas(mixed);
  const [, color, share] = /^(.*) (\d+)%$/.exec(first) ?? [];
  const [one, other] = [read(color), read(second)];
  if (!one || !other) return undefined;
  return one.map((channel, at) => (channel * Number(share) + other[at] * (100 - Number(share))) / 100) as Channels;
}

// The offset of the bracket which closes the one before `from`.
function closing(text: string, from: number): number {
  let depth = 1;
  for (let at = from; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1;
    else if (text[at] === ")") depth -= 1;
    if (depth === 0) return at;
  }
  return text.length;
}

function splitAtCommas(text: string): string[] {
  const parts = [""];
  for (let at = 0; at < text.length; at += 1) {
    const end = text[at] === "(" ? closing(text, at + 1) : at;
    if (text[at] === ",") parts.push("");
    else parts[parts.length - 1] += text.slice(at, end + 1);
    at = end;
  }
  return parts.map((part) => part.trim());
}

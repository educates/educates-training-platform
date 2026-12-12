// The checks the readers of a fixture.json's keys, and of a 3.x install
// configuration, share. A reader returns what it checked, or throws an error
// naming where, in what it read, the value is wrong.

// isPlainObject reports whether value is a mapping, as JSON and YAML parse
// one: an object that is neither null nor a list.
export function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// readRegularExpression compiles text, the value at where, as a regular
// expression.
export function readRegularExpression(text, where) {
  if (typeof text !== "string") throw new Error(`${where} is not a regular expression: ${JSON.stringify(text)}`);
  try {
    return new RegExp(text);
  } catch (e) {
    throw new Error(`${where} is not a regular expression: ${e.message}`);
  }
}

// readPageSlug checks that value, the value at where, names an instruction
// page by its slug.
export function readPageSlug(value, where) {
  if (typeof value !== "string" || !value) {
    throw new Error(`${where} must be the slug of an instruction page, not ${JSON.stringify(value)}`);
  }
  return value;
}

// HTTP probes a fixture asks for in its fixture.json. A probe is sent from
// this host to the router address, naming its URL's host, after a named
// instruction page or at the end of the walk. It never follows a redirect,
// is retried until a deadline and is judged on its last answer: its status
// and, when the probe names one, a marker its body has to contain.

// The variables a probe's URL template can name, as $(name).
export const URL_VARIABLES = ["session_name", "session_namespace", "ingress_domain", "ingress_protocol"];

// Where a probe can be sent from.
const SOURCES = ["host"];

// Values a URL template is expanded with to check that it makes a URL.
const EXAMPLE_VALUES = {
  session_name: "workshop-w01-s001",
  session_namespace: "workshop-w01-s001",
  ingress_domain: "example.test",
  ingress_protocol: "https",
};

const VARIABLE = /\$\(([^)]*)\)/g;

// expandUrl replaces each $(name) in a URL template with its value.
export function expandUrl(template, values) {
  return template.replace(VARIABLE, (whole, name) => (URL_VARIABLES.includes(name) ? values[name] : whole));
}

// readProbeDefinitions checks the probes key of a fixture.json and returns
// its probes with their defaults, or throws naming what is wrong.
export function readProbeDefinitions(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("probes must be a list");
  return value.map((p, i) => readProbeDefinition(p, `probes[${i}]`));
}

function readProbeDefinition(p, where) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error(`${where} must be an object`);
  if (typeof p.url !== "string" || !p.url) {
    throw new Error(`${where}.url must be a URL template, as "http://blog-$(session_namespace).$(ingress_domain)/"`);
  }
  const unknown = [...p.url.matchAll(VARIABLE)].map((m) => m[1]).find((name) => !URL_VARIABLES.includes(name));
  if (unknown !== undefined) {
    throw new Error(`${where}.url names $(${unknown}), but a URL template can name only ${URL_VARIABLES.map((v) => `$(${v})`).join(", ")}`);
  }
  let url = null;
  try {
    url = new URL(expandUrl(p.url, EXAMPLE_VALUES));
  } catch {}
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new Error(`${where}.url must be an http or https URL, not ${p.url}`);
  const from = p.from ?? "host";
  if (!SOURCES.includes(from)) throw new Error(`${where}.from must be ${SOURCES.join(" or ")}, not ${JSON.stringify(p.from)}`);
  if (p.after !== undefined && (typeof p.after !== "string" || !p.after)) {
    throw new Error(`${where}.after must be the slug of an instruction page, not ${JSON.stringify(p.after)}`);
  }
  if (!Number.isInteger(p.status) || p.status < 100 || p.status > 599) {
    throw new Error(`${where}.status must be an HTTP status, as 200, not ${JSON.stringify(p.status)}`);
  }
  if (p.marker !== undefined && (typeof p.marker !== "string" || !p.marker)) {
    throw new Error(`${where}.marker must be text the body contains, not ${JSON.stringify(p.marker)}`);
  }
  return { url: p.url, from, after: p.after ?? null, status: p.status, marker: p.marker ?? null };
}

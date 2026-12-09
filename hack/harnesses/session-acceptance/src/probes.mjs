// HTTP probes a fixture asks for in its fixture.json. A probe is sent from
// this host to the router address, naming its URL's host, after a named
// instruction page or at the end of the walk. It never follows a redirect,
// is retried until a deadline and is judged on its last answer: its status
// and, when the probe names one, a marker its body has to contain.

import http from "node:http";
import https from "node:https";

// A probe is sent until it passes, every PROBE_INTERVAL_MS for up to
// PROBE_DEADLINE_MS, since an Ingress can take a moment to be served, and
// each request waits PROBE_TIMEOUT_MS for an answer.
const PROBE_DEADLINE_MS = 180_000;
const PROBE_INTERVAL_MS = 5000;
const PROBE_TIMEOUT_MS = 15_000;

// A probe's marker is looked for in the first MAX_BODY_BYTES of the body.
const MAX_BODY_BYTES = 1024 * 1024;

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

// fixtureProbes builds the probes of a fixture's definitions for a session,
// each with its URL expanded with the session's values and the protocol
// the URL names.
export function fixtureProbes(definitions, values) {
  return definitions.map((d) => {
    const url = expandUrl(d.url, values);
    return { url, protocol: new URL(url).protocol.replace(/:$/, ""), from: d.from, after: d.after, status: d.status, marker: d.marker };
  });
}

// observeAnswer reduces an answer to what a probe is judged on: its status,
// its Location header, and whether its body holds the probe's marker, null
// when the probe names none or nothing answered.
export function observeAnswer(probe, { status = null, location = null, body = "", error = null }) {
  const answered = status !== null;
  return {
    status,
    location: location ?? null,
    markerFound: probe.marker && answered ? (body ?? "").includes(probe.marker) : null,
    error: error ?? null,
  };
}

// judgeProbe says whether what a probe observed is what it expects: its
// status, and its marker when it names one.
export function judgeProbe(probe, observed) {
  return observed.status === probe.status && (!probe.marker || observed.markerFound === true);
}

export function describeProbeExpected(probe) {
  return `HTTP ${probe.status}${probe.marker ? ` with ${JSON.stringify(probe.marker)} in the body` : ""}`;
}

export function describeProbeObserved(probe, observed) {
  if (observed.status === null) return observed.error ?? "no answer";
  const parts = [`HTTP ${observed.status}`];
  if (observed.location) parts.push(`Location ${observed.location}`);
  if (probe.marker) parts.push(observed.markerFound ? "marker found" : "marker not found");
  return parts.join(", ");
}

// probeUntil sends a probe until an answer passes or the deadline passes,
// and returns the last answer as observed, whether it passed and how many
// requests were sent.
export async function probeUntil(probe, send, { deadlineMs = PROBE_DEADLINE_MS, intervalMs = PROBE_INTERVAL_MS, now = Date.now, sleep = realSleep } = {}) {
  const deadline = now() + deadlineMs;
  for (let attempts = 1; ; attempts++) {
    const observed = observeAnswer(probe, await send());
    const passed = judgeProbe(probe, observed);
    if (passed || now() >= deadline) return { observed, passed, attempts };
    await sleep(Math.min(intervalMs, deadline - now()));
  }
}

// Where each source sends a probe from, as the report says it.
const VIA = { host: "this host" };

// probeChecks sends a fixture's probes over its walk, each with send, and
// keeps their results in the order they were sent. afterPage sends those
// naming the page the walk has just done; afterWalk sends those naming no
// page, and reports as not sent, and failed, those naming a page the walk
// never finished.
export function probeChecks({ probes, send, log = () => {}, timing = {} }) {
  const results = [];
  const done = new Set();
  const record = (probe, outcome) => {
    done.add(probe);
    const result = {
      url: probe.url,
      protocol: probe.protocol,
      from: probe.from,
      via: VIA[probe.from],
      after: probe.after,
      expected: { status: probe.status, marker: probe.marker },
      ...outcome,
    };
    log("probe", result);
    results.push(result);
  };
  const sendEach = async (due) => {
    for (const probe of due) {
      const started = Date.now();
      const { observed, passed, attempts } = await probeUntil(probe, () => send(probe), timing);
      record(probe, { observed, attempts, seconds: Math.round((Date.now() - started) / 1000), passed });
    }
  };
  return {
    results,
    afterPage: (slug) => sendEach(probes.filter((p) => p.after === slug && !done.has(p))),
    afterWalk: async () => {
      await sendEach(probes.filter((p) => p.after === null));
      for (const probe of probes.filter((p) => !done.has(p))) {
        const observed = observeAnswer(probe, { error: `not sent: the walk did not finish the page ${probe.after}` });
        record(probe, { observed, attempts: 0, seconds: 0, passed: false });
      }
    },
  };
}

export function probeProblems(results) {
  return results
    .filter((r) => !r.passed)
    .map(
      (r) =>
        `probe: GET ${r.url} from ${r.via}${r.after ? ` after ${r.after}` : ""}: ` +
        `expected ${describeProbeExpected(r.expected)}, observed ${describeProbeObserved(r.expected, r.observed)}`,
    );
}

// sendFromHost sends a GET for the URL from this host to the router
// address, naming the URL's host in the TLS server name and the Host
// header, and resolves with the answer's status, Location header and the
// start of its body. It follows no redirect and doesn't verify the server's
// certificate, as the harness's Chrome accepts it.
export function sendFromHost(cluster, url, timeoutMs = PROBE_TIMEOUT_MS) {
  const target = new URL(url);
  const secure = target.protocol === "https:";
  return new Promise((resolve) => {
    let settled = false;
    const finish = (answer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      request.destroy();
      resolve(answer);
    };
    const request = (secure ? https : http).request({
      host: cluster.routerAddress,
      port: target.port || (secure ? 443 : 80),
      servername: secure ? target.hostname : undefined,
      rejectUnauthorized: false,
      agent: false,
      method: "GET",
      path: `${target.pathname}${target.search}`,
      headers: { Host: target.host, "User-Agent": "session-acceptance-harness" },
    });
    const timer = setTimeout(() => finish({ error: `no answer within ${timeoutMs / 1000}s` }), timeoutMs);
    request.on("response", (response) => {
      const chunks = [];
      let length = 0;
      const answer = () => ({ status: response.statusCode, location: response.headers.location ?? null, body: Buffer.concat(chunks).toString("utf8") });
      response.on("data", (chunk) => {
        if (length < MAX_BODY_BYTES) chunks.push(chunk);
        length += chunk.length;
      });
      response.on("end", () => finish(answer()));
      response.on("error", () => finish(answer()));
    });
    request.on("error", (e) => finish({ error: String(e.message || e) }));
    request.end();
  });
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

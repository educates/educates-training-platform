// HTTP probes a fixture asks for in its fixture.json. A probe is sent from
// this host to the ingress address, naming its URL's host, or from a page of
// the session in Chrome with the session's login, after a named instruction
// page or at the end of the walk. It never follows a redirect, is retried
// until a deadline and is judged on its last answer: its status and, when
// the probe names one, a marker its body has to contain.

import http from "node:http";
import https from "node:https";
import { pageChecks } from "./page-checks.mjs";
import { sleep as realSleep } from "./timing.mjs";
import { isPlainObject, readPageSlug } from "./validation.mjs";

// A probe is sent until it passes, every PROBE_INTERVAL_MS for up to
// PROBE_DEADLINE_MS, since an Ingress can take a moment to be served, and
// each request waits PROBE_TIMEOUT_MS for an answer.
const PROBE_DEADLINE_MS = 180_000;
const PROBE_INTERVAL_MS = 5000;
const PROBE_TIMEOUT_MS = 15_000;

// A probe's marker is looked for in the first MAX_BODY_BYTES of the body.
const MAX_BODY_BYTES = 1024 * 1024;

// The variables a probe's URL template can name, as $(name).
export const URL_VARIABLES = ["session_name", "session_namespace", "ingress_domain", "ingress_protocol"];

// Where a probe can be sent from: this host, or a page of the session in
// Chrome with the session's login.
const SOURCES = ["host", "session"];

// Values a URL template is expanded with to check that it makes a URL.
const EXAMPLE_VALUES = {
  session_name: "workshop-w01-s001",
  session_namespace: "workshop-w01-s001",
  ingress_domain: "example.test",
  ingress_protocol: "https",
};

const VARIABLE = /\$\(([^)]*)\)/g;

// expandUrl replaces each $(name) in a URL template with its value, and
// keeps one it is given no value for as the template has it.
export function expandUrl(template, values) {
  return template.replace(VARIABLE, (whole, name) => (URL_VARIABLES.includes(name) ? (values[name] ?? whole) : whole));
}

// fixtureProbes builds the probes of a fixture's definitions for a session,
// each with its URL expanded with the session's values and the protocol
// the URL names. Without the values of a session, as before one is
// requested, each URL keeps the session's variables.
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

// probeAnswerParts says what a probe observed of its last answer, part by
// part: its status, or what went wrong when nothing answered, its Location,
// and whether its body held the probe's marker, found or not found. A part
// the answer doesn't have is null.
export function probeAnswerParts(probe, observed) {
  if (observed.status === null) return { status: observed.error ?? "no answer", location: null, marker: null };
  return {
    status: `HTTP ${observed.status}`,
    location: observed.location || null,
    marker: probe.marker ? (observed.markerFound ? "found" : "not found") : null,
  };
}

export function describeProbeObserved(probe, observed) {
  const { status, location, marker } = probeAnswerParts(probe, observed);
  return [status, location && `Location ${location}`, marker && `marker ${marker}`].filter(Boolean).join(", ");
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
const VIA = { host: "this host", session: "Chrome, logged in" };

// probeSender returns the send of probeChecks, which sends each probe's URL
// with the sender of where the probe is sent from, as senders.host or
// senders.session. A probe naming no marker is judged on its status and
// Location alone, so its sender reads none of the body.
export function probeSender(senders) {
  return (probe) => senders[probe.from](probe.url, { maxBytes: probe.marker ? MAX_BODY_BYTES : 0 });
}

// probeChecks sends a fixture's probes over its walk, each with send, and
// keeps their results in the order they were recorded. afterPage sends
// those naming the page the walk has just done; afterWalk sends those naming
// no page, and records as not sent, and failed, those naming a page the walk
// never finished. abandon records as not sent, and failed, every probe a
// fixture that failed has not sent, so that each of its probes has a result.
export function probeChecks({ probes, send, log = () => {}, timing = {} }) {
  const results = [];
  const checks = pageChecks(probes);
  const record = (probe, outcome) => {
    const result = checks.settle(probe, {
      url: probe.url,
      protocol: probe.protocol,
      from: probe.from,
      via: VIA[probe.from],
      after: probe.after,
      expected: { status: probe.status, marker: probe.marker },
      ...outcome,
    });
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
  const recordUnsent = (why) => {
    for (const probe of checks.unsettled()) {
      record(probe, { observed: observeAnswer(probe, { error: `not sent: ${why(probe)}` }), attempts: 0, seconds: 0, passed: false });
    }
  };
  return {
    results,
    afterPage: (slug) => sendEach(checks.dueAfter(slug)),
    afterWalk: async () => {
      await sendEach(checks.dueAfter(null));
      recordUnsent((probe) => `the walk did not finish the page ${probe.after}`);
    },
    abandon: () => recordUnsent(() => "the fixture failed before the probe was due"),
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

// sendFromHost sends a GET for the URL from this host to the cluster's
// ingress address, naming the URL's host in the TLS server name and the Host
// header, and resolves with the answer's status, Location header and the
// first maxBytes of its body, once it has read them or the body ended.
// It follows no redirect and doesn't verify the server's certificate, as the
// harness's Chrome accepts it.
export function sendFromHost(cluster, url, { maxBytes = MAX_BODY_BYTES, timeoutMs = PROBE_TIMEOUT_MS } = {}) {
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
      host: cluster.ingressAddress,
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
        chunks.push(chunk);
        length += chunk.length;
        if (length >= maxBytes) finish(answer());
      });
      response.on("end", () => finish(answer()));
      response.on("error", () => finish(answer()));
      if (maxBytes === 0) finish(answer());
    });
    request.on("error", (e) => finish({ error: String(e.message || e) }));
    request.end();
  });
}

// pageAnswer reduces what a page's fetch read, and what Chrome's network
// reported for the request, to an answer as sendFromHost gives one. Chrome
// hides a redirect from the page, so its status and Location come from the
// network.
export function pageAnswer(fetched, network) {
  if (fetched.error) return { error: fetched.error };
  if (fetched.type === "opaqueredirect") {
    if (!network) return { error: "a redirect whose status Chrome did not report" };
    return { status: network.status, location: network.location ?? null, body: "" };
  }
  return { status: fetched.status, location: fetched.location ?? null, body: fetched.body };
}

// sendFromSession loads the URL in a new page of the fixture's Chrome,
// which logs in through the training portal as the dashboard's own frames
// and the websocket step's pages do. Once the page is on the URL's host,
// it sends a GET for the URL from the page with fetch, following no
// redirect, and resolves with the answer's status, Location header and the
// first maxBytes of its body, as sendFromHost does.
export async function sendFromSession(newPage, url, { maxBytes = MAX_BODY_BYTES, timeoutMs = PROBE_TIMEOUT_MS } = {}) {
  const target = new URL(url);
  const page = await newPage();
  try {
    // The page's fetch is the harness's own, which a Content-Security-Policy
    // of the answer the page loads, such as the default-src 'none' of the
    // workshop gateway's 404 page, would otherwise refuse.
    await page.setBypassCSP(true);
    await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (new URL(page.url()).hostname !== target.hostname) return { error: `the page landed on ${page.url().split("?")[0]}` };
    const redirect = await watchRedirect(page, target.href);
    const fetched = await page.evaluate(fetchFromPage, target.href, timeoutMs, maxBytes);
    return pageAnswer(fetched, fetched.type === "opaqueredirect" ? await redirect.answer() : null);
  } catch (e) {
    return { error: String(e.message || e).slice(0, 200) };
  } finally {
    await page.close().catch(() => {});
  }
}

// fetchFromPage runs in a page of the session: it sends a GET for the URL
// with fetch, following no redirect, and returns the answer's type, status,
// Location header and the first maxBytes of its body, or the error. An
// answer whose status has no body, as HTTP 204, 205 or 304, has an empty
// one. Chrome runs it from its source, so it names nothing outside itself.
export async function fetchFromPage(url, timeoutMs, maxBytes) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(url, { redirect: "manual", cache: "no-store", signal: controller.signal });
    if (r.type === "opaqueredirect") return { type: r.type, status: r.status, location: null, body: "" };
    if (r.body === null) return { type: r.type, status: r.status, location: r.headers.get("location"), body: "" };
    const reader = r.body.getReader();
    const chunks = [];
    for (let length = 0; length < maxBytes; ) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      length += value.length;
    }
    reader.cancel().catch(() => {});
    const body = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
    return { type: r.type, status: r.status, location: r.headers.get("location"), body };
  } catch (e) {
    return { error: controller.signal.aborted ? `no answer within ${timeoutMs / 1000}s` : String(e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

// watchRedirect watches Chrome's network, through the DevTools protocol,
// for the status and Location of the answer to the page's next fetch of the
// URL, which Chrome hides from the page when it is a redirect. Chrome
// reports a redirect both with the raw headers of the answer and with the
// request it would send next, which it doesn't send, so either will do.
async function watchRedirect(page, url) {
  const cdp = await page.createCDPSession();
  const header = (headers, name) => Object.entries(headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1] ?? null;
  const answers = new Map();
  let id = null;
  cdp.on("Network.requestWillBeSent", (e) => {
    if (e.redirectResponse) answers.set(e.requestId, { status: e.redirectResponse.status, location: header(e.redirectResponse.headers, "location") });
    else if (id === null && e.type === "Fetch" && e.request.url === url) id = e.requestId;
  });
  cdp.on("Network.responseReceivedExtraInfo", (e) => {
    if (!answers.has(e.requestId)) answers.set(e.requestId, { status: e.statusCode, location: header(e.headers, "location") });
  });
  await cdp.send("Network.enable");
  return {
    // answer waits up to 2 seconds for a report that comes after the
    // page's fetch has resolved.
    answer: async () => {
      for (let i = 0; i < 20 && !answers.has(id); i++) await realSleep(100);
      return answers.get(id) ?? null;
    },
  };
}

// readProbeDefinitions checks the probes key of a fixture.json and returns
// its probes with their defaults, or throws naming what is wrong.
export function readProbeDefinitions(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("probes must be a list");
  return value.map((p, i) => readProbeDefinition(p, `probes[${i}]`));
}

function readProbeDefinition(p, where) {
  if (!isPlainObject(p)) throw new Error(`${where} must be an object`);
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
  // The session's login, and Chrome's mapping of names to the cluster's
  // ingress address, hold only for hosts under the ingress domain.
  if (from === "session" && !url.hostname.endsWith(`.${EXAMPLE_VALUES.ingress_domain}`)) {
    throw new Error(`${where}.url must name a host under $(ingress_domain) for a probe from the session, not ${p.url}`);
  }
  const after = p.after === undefined ? null : readPageSlug(p.after, `${where}.after`);
  if (!Number.isInteger(p.status) || p.status < 100 || p.status > 599) {
    throw new Error(`${where}.status must be an HTTP status, as 200, not ${JSON.stringify(p.status)}`);
  }
  if (p.marker !== undefined && (typeof p.marker !== "string" || !p.marker)) {
    throw new Error(`${where}.marker must be text the body contains, not ${JSON.stringify(p.marker)}`);
  }
  return { url: p.url, from, after, status: p.status, marker: p.marker ?? null };
}

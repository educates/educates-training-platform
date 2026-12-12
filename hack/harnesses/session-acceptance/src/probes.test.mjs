import assert from "node:assert/strict";
import http from "node:http";
import { test } from "node:test";
import { fakeClock } from "./fake-clock.mjs";
import {
  describeProbeExpected,
  describeProbeObserved,
  expandUrl,
  fetchFromPage,
  fixtureProbes,
  judgeProbe,
  observeAnswer,
  probeAnswerParts,
  probeChecks,
  probeProblems,
  probeSender,
  probeUntil,
  pageAnswer,
  sendFromHost,
} from "./probes.mjs";

// serve starts a server on this host that answers each request with answer,
// and returns its port and a close that drops the connections it holds.
async function serve(answer) {
  const server = http.createServer(answer);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

const BLOG = { url: "http://blog-s-1.labs-dev.educates.test/", protocol: "http", from: "host", after: null, status: 200, marker: "Educates Blog" };
const LOGIN = { url: "https://s-1.labs-dev.educates.test/", protocol: "https", from: "host", after: null, status: 302, marker: null };

test("an answer with the expected status and the marker in its body passes", () => {
  const observed = observeAnswer(BLOG, { status: 200, location: null, body: "<html><title>Educates Blog</title></html>" });
  assert.deepEqual(observed, { status: 200, location: null, markerFound: true, error: null });
  assert.equal(judgeProbe(BLOG, observed), true);
});

test("an answer with the expected status but without the marker fails", () => {
  const observed = observeAnswer(BLOG, { status: 200, location: null, body: "no healthy upstream" });
  assert.equal(observed.markerFound, false);
  assert.equal(judgeProbe(BLOG, observed), false);
});

test("a redirect where a 200 was expected fails, and keeps where it pointed", () => {
  const observed = observeAnswer(BLOG, { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", body: "" });
  assert.deepEqual(observed, { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", markerFound: false, error: null });
  assert.equal(judgeProbe(BLOG, observed), false);
});

test("a probe naming no marker is judged on its status alone", () => {
  const observed = observeAnswer(LOGIN, { status: 302, location: "https://portal.labs-dev.educates.test/login", body: "" });
  assert.equal(observed.markerFound, null);
  assert.equal(judgeProbe(LOGIN, observed), true);
  assert.equal(judgeProbe(LOGIN, observeAnswer(LOGIN, { status: 200, location: null, body: "" })), false);
});

const SLIDES = {
  url: "https://s-1.labs-dev.educates.test/slides/",
  protocol: "https",
  from: "session",
  after: null,
  status: 200,
  marker: "<h2>Kubernetes Fundamentals</h2>",
};

test("an answer a page of the session read is judged as the page read it", () => {
  const answer = pageAnswer({ type: "basic", status: 200, location: null, body: "<section><h2>Kubernetes Fundamentals</h2></section>" }, null);
  const observed = observeAnswer(SLIDES, answer);
  assert.deepEqual(observed, { status: 200, location: null, markerFound: true, error: null });
  assert.equal(judgeProbe(SLIDES, observed), true);
});

test("a redirect, which Chrome hides from the page, is judged on the status and Location Chrome's network reported", () => {
  const answer = pageAnswer(
    { type: "opaqueredirect", status: 0, location: null, body: "" },
    { status: 302, location: "https://session-acceptance-ui.labs-dev.educates.test/oauth2/authorize/" },
  );
  const observed = observeAnswer(SLIDES, answer);
  assert.deepEqual(observed, { status: 302, location: "https://session-acceptance-ui.labs-dev.educates.test/oauth2/authorize/", markerFound: false, error: null });
  assert.equal(judgeProbe(SLIDES, observed), false);
  assert.equal(judgeProbe({ ...SLIDES, status: 302, marker: null }, observeAnswer({ ...SLIDES, marker: null }, answer)), true);
});

test("a page's request answered with a status that has no body, as HTTP 204, is judged on its status", async () => {
  const server = await serve((req, res) => {
    res.writeHead(Number(req.url.slice(1)));
    res.end();
  });
  try {
    for (const status of [204, 205, 304]) {
      const probe = { ...SLIDES, url: `http://127.0.0.1:${server.port}/${status}`, status, marker: null };
      const observed = observeAnswer(probe, pageAnswer(await fetchFromPage(probe.url, 2000, 1024), null));
      assert.deepEqual(observed, { status, location: null, markerFound: null, error: null });
      assert.equal(judgeProbe(probe, observed), true);
    }
  } finally {
    await server.close();
  }
});

test("a page's request that failed, or a redirect Chrome reported nothing for, is no answer", () => {
  assert.deepEqual(observeAnswer(SLIDES, pageAnswer({ error: "no answer within 15s" }, null)), { status: null, location: null, markerFound: null, error: "no answer within 15s" });
  assert.deepEqual(observeAnswer(SLIDES, pageAnswer({ type: "opaqueredirect", status: 0, location: null, body: "" }, null)), {
    status: null,
    location: null,
    markerFound: null,
    error: "a redirect whose status Chrome did not report",
  });
});

test("a probe from this host is judged on the first megabyte of a body that never ends", async () => {
  const server = await serve((req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.write("<html><title>Educates Blog</title>");
    res.write("x".repeat(2 * 1024 * 1024));
  });
  try {
    const answer = await sendFromHost({ ingressAddress: "127.0.0.1" }, `http://blog-s-1.labs-dev.educates.test:${server.port}/`, { timeoutMs: 3000 });
    assert.deepEqual(observeAnswer(BLOG, answer), { status: 200, location: null, markerFound: true, error: null });
  } finally {
    await server.close();
  }
});

test("a probe naming no marker is judged on its status once it arrives, without the body, from this host or a page", async () => {
  const server = await serve((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write("data: open\n\n");
  });
  try {
    const url = `http://s-1.labs-dev.educates.test:${server.port}/events`;
    const checks = probeChecks({
      probes: [{ ...LOGIN, url, protocol: "http", status: 200 }],
      send: probeSender({ host: (url, options) => sendFromHost({ ingressAddress: "127.0.0.1" }, url, { ...options, timeoutMs: 3000 }) }),
      timing: { deadlineMs: 0 },
    });
    await checks.afterWalk();
    assert.deepEqual(
      checks.results.map((r) => [r.passed, r.observed.status, r.observed.error]),
      [[true, 200, null]],
    );
    assert.deepEqual(await fetchFromPage(`http://127.0.0.1:${server.port}/events`, 3000, 0), { type: "basic", status: 200, location: null, body: "" });
  } finally {
    await server.close();
  }
});

test("no answer fails", () => {
  const observed = observeAnswer(BLOG, { error: "connect ECONNREFUSED 10.10.10.1:80" });
  assert.deepEqual(observed, { status: null, location: null, markerFound: null, error: "connect ECONNREFUSED 10.10.10.1:80" });
  assert.equal(judgeProbe(BLOG, observed), false);
});

test("a probe is retried until an answer passes", async () => {
  const answers = [{ error: "connect ECONNREFUSED 10.10.10.1:80" }, { status: 503, body: "no healthy upstream" }, { status: 200, body: "Educates Blog" }];
  const clock = fakeClock();
  const r = await probeUntil(BLOG, async () => answers.shift(), { deadlineMs: 60_000, intervalMs: 5000, now: clock.now, sleep: clock.sleep });
  assert.equal(r.passed, true);
  assert.equal(r.attempts, 3);
  assert.deepEqual(r.observed, { status: 200, location: null, markerFound: true, error: null });
});

test("a probe that never passes is judged on its last answer once the deadline passes", async () => {
  const clock = fakeClock();
  let sent = 0;
  const send = async () => {
    sent++;
    clock.advance(1000);
    return sent < 3 ? { error: "no answer within 15s" } : { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", body: "" };
  };
  const r = await probeUntil(BLOG, send, { deadlineMs: 60_000, intervalMs: 5000, now: clock.now, sleep: clock.sleep });
  assert.equal(r.passed, false);
  assert.equal(r.observed.status, 301);
  assert.equal(r.observed.location, "https://blog-s-1.labs-dev.educates.test/");
  assert.ok(clock.now() >= 60_000 && clock.now() < 60_000 + 5000 + 1000, `stopped at ${clock.now()}ms`);
  assert.equal(r.attempts, sent);
});

test("probes are sent after the page they name and the others after the walk, and one whose page never came is not sent", async () => {
  const probes = [
    { ...BLOG, url: "http://a.test/", after: "02-next" },
    { ...BLOG, url: "http://b.test/", after: null },
    { ...BLOG, url: "http://c.test/", after: "09-never" },
  ];
  const sent = [];
  const checks = probeChecks({
    probes,
    send: async (p) => {
      sent.push(p.url);
      return { status: 200, body: "<title>Educates Blog</title>" };
    },
  });
  await checks.afterPage("01-start");
  assert.deepEqual(sent, []);
  await checks.afterPage("02-next");
  assert.deepEqual(sent, ["http://a.test/"]);
  await checks.afterWalk();
  assert.deepEqual(sent, ["http://a.test/", "http://b.test/"]);
  assert.deepEqual(
    checks.results.map((r) => [r.url, r.after, r.passed, r.attempts, r.observed.status, r.observed.error]),
    [
      ["http://a.test/", "02-next", true, 1, 200, null],
      ["http://b.test/", null, true, 1, 200, null],
      ["http://c.test/", "09-never", false, 0, null, "not sent: the walk did not finish the page 09-never"],
    ],
  );
});

test("the probes a fixture that failed never sent are recorded as not sent, and failed, each once", async () => {
  const probes = [
    { ...BLOG, url: "http://a.test/", after: "02-next" },
    { ...BLOG, url: "http://b.test/", after: null },
    { ...BLOG, url: "http://c.test/", after: "09-never" },
  ];
  const sent = [];
  const checks = probeChecks({
    probes,
    send: async (p) => {
      sent.push(p.url);
      return { status: 200, body: "<title>Educates Blog</title>" };
    },
  });
  await checks.afterPage("02-next");
  checks.abandon();
  checks.abandon();
  assert.deepEqual(sent, ["http://a.test/"]);
  const notSent = "not sent: the fixture failed before the probe was due";
  assert.deepEqual(
    checks.results.map((r) => [r.url, r.passed, r.attempts, r.observed.error]),
    [
      ["http://a.test/", true, 1, null],
      ["http://b.test/", false, 0, notSent],
      ["http://c.test/", false, 0, notSent],
    ],
  );
  assert.deepEqual(probeProblems(checks.results), [
    `probe: GET http://b.test/ from this host: expected HTTP 200 with "Educates Blog" in the body, observed ${notSent}`,
    `probe: GET http://c.test/ from this host after 09-never: expected HTTP 200 with "Educates Blog" in the body, observed ${notSent}`,
  ]);
});

test("a failed probe is a problem of the fixture, naming what it expected and observed", async () => {
  const checks = probeChecks({
    probes: [BLOG, { ...LOGIN, after: "03-ingress" }],
    send: async (p) => (p === BLOG ? { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", body: "" } : { status: 302, location: "/login" }),
    timing: { deadlineMs: 0 },
  });
  await checks.afterPage("03-ingress");
  await checks.afterWalk();
  assert.deepEqual(probeProblems(checks.results), [
    'probe: GET http://blog-s-1.labs-dev.educates.test/ from this host: expected HTTP 200 with "Educates Blog" in the body, observed HTTP 301, Location https://blog-s-1.labs-dev.educates.test/, marker not found',
  ]);
});

test("what a probe expects and what it observed read as a status, a Location and the marker", () => {
  assert.equal(describeProbeExpected(BLOG), 'HTTP 200 with "Educates Blog" in the body');
  assert.equal(describeProbeExpected(LOGIN), "HTTP 302");
  assert.equal(describeProbeObserved(BLOG, { status: 200, location: null, markerFound: true, error: null }), "HTTP 200, marker found");
  assert.equal(
    describeProbeObserved(BLOG, { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", markerFound: false, error: null }),
    "HTTP 301, Location https://blog-s-1.labs-dev.educates.test/, marker not found",
  );
  assert.equal(describeProbeObserved(LOGIN, { status: 302, location: "/login", markerFound: null, error: null }), "HTTP 302, Location /login");
  assert.equal(describeProbeObserved(BLOG, { status: null, location: null, markerFound: null, error: "no answer within 15s" }), "no answer within 15s");
});

test("a probe's last answer reads part by part, as the report's table of probes shows it", () => {
  assert.deepEqual(probeAnswerParts(BLOG, { status: 301, location: "https://blog-s-1.labs-dev.educates.test/", markerFound: false, error: null }), {
    status: "HTTP 301",
    location: "https://blog-s-1.labs-dev.educates.test/",
    marker: "not found",
  });
  assert.deepEqual(probeAnswerParts(BLOG, { status: 200, location: null, markerFound: true, error: null }), { status: "HTTP 200", location: null, marker: "found" });
  assert.deepEqual(probeAnswerParts(LOGIN, { status: 302, location: "/login", markerFound: null, error: null }), { status: "HTTP 302", location: "/login", marker: null });
  assert.deepEqual(probeAnswerParts(BLOG, { status: null, location: null, markerFound: null, error: "no answer within 15s" }), {
    status: "no answer within 15s",
    location: null,
    marker: null,
  });
});

const VALUES = {
  session_name: "session-acceptance-w01-s001",
  session_namespace: "session-acceptance-w01-s001",
  ingress_domain: "labs-dev.educates.test",
  ingress_protocol: "https",
};

test("a URL template is expanded with the session's values", () => {
  assert.equal(
    expandUrl("$(ingress_protocol)://$(session_name).$(ingress_domain)/ns/$(session_namespace)?x=$(session_name)", VALUES),
    "https://session-acceptance-w01-s001.labs-dev.educates.test/ns/session-acceptance-w01-s001?x=session-acceptance-w01-s001",
  );
  assert.equal(expandUrl("http://example.test/", VALUES), "http://example.test/");
});

test("a URL template keeps the variables it is given no value for, as those of a session never requested", () => {
  const cluster = { ingress_domain: VALUES.ingress_domain, ingress_protocol: VALUES.ingress_protocol };
  assert.equal(expandUrl("$(ingress_protocol)://$(session_name).$(ingress_domain)/ns/$(session_namespace)", cluster), "https://$(session_name).labs-dev.educates.test/ns/$(session_namespace)");
  const [probe] = fixtureProbes([{ url: "http://blog-$(session_namespace).$(ingress_domain)/", from: "host", after: null, status: 200, marker: "Educates Blog" }], cluster);
  assert.equal(probe.url, "http://blog-$(session_namespace).labs-dev.educates.test/");
  assert.equal(probe.protocol, "http");
});

test("a fixture's probes are built from its definitions, each with its URL and protocol", () => {
  const probes = fixtureProbes(
    [
      { url: "http://blog-$(session_namespace).$(ingress_domain)/", from: "host", after: null, status: 200, marker: "Educates Blog" },
      { url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/", from: "host", after: "02-next", status: 302, marker: null },
    ],
    VALUES,
  );
  assert.deepEqual(probes, [
    { url: "http://blog-session-acceptance-w01-s001.labs-dev.educates.test/", protocol: "http", from: "host", after: null, status: 200, marker: "Educates Blog" },
    { url: "https://session-acceptance-w01-s001.labs-dev.educates.test/", protocol: "https", from: "host", after: "02-next", status: 302, marker: null },
  ]);
});

test("a fixture's session probes are sent from a page of the session, on the probe's own host, and reported as sent from Chrome, logged in", async () => {
  const probes = fixtureProbes(
    [
      { url: "http://blog-$(session_namespace).$(ingress_domain)/", from: "host", after: null, status: 200, marker: "Educates Blog" },
      { url: "$(ingress_protocol)://$(session_name).$(ingress_domain)/slides/", from: "session", after: null, status: 200, marker: "<h2>Kubernetes Fundamentals</h2>" },
      { url: "$(ingress_protocol)://$(session_name)-jupyterlab.$(ingress_domain)/lab", from: "session", after: null, status: 200, marker: null },
    ],
    VALUES,
  );
  const sent = [];
  const checks = probeChecks({
    probes,
    send: probeSender({
      host: async (url) => {
        sent.push(["host", url]);
        return { status: 200, body: "<title>Educates Blog</title>" };
      },
      session: async (url) => {
        sent.push(["session", url]);
        return url.endsWith("/slides/")
          ? { status: 302, location: "https://session-acceptance-ui.labs-dev.educates.test/oauth2/authorize/", body: "" }
          : { status: 200, body: "<title>JupyterLab</title>" };
      },
    }),
    timing: { deadlineMs: 0 },
  });
  await checks.afterWalk();
  assert.deepEqual(sent, [
    ["host", "http://blog-session-acceptance-w01-s001.labs-dev.educates.test/"],
    ["session", "https://session-acceptance-w01-s001.labs-dev.educates.test/slides/"],
    ["session", "https://session-acceptance-w01-s001-jupyterlab.labs-dev.educates.test/lab"],
  ]);
  assert.deepEqual(
    checks.results.map((r) => [r.from, r.via, r.passed]),
    [
      ["host", "this host", true],
      ["session", "Chrome, logged in", false],
      ["session", "Chrome, logged in", true],
    ],
  );
  assert.deepEqual(probeProblems(checks.results), [
    'probe: GET https://session-acceptance-w01-s001.labs-dev.educates.test/slides/ from Chrome, logged in: expected HTTP 200 with "<h2>Kubernetes Fundamentals</h2>" in the body, ' +
      "observed HTTP 302, Location https://session-acceptance-ui.labs-dev.educates.test/oauth2/authorize/, marker not found",
  ]);
});

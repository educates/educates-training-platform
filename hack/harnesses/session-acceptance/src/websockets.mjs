// Websocket connections through the workshop gateway, with and without the
// session's login. Each entry of the workshop's session.ingresses is taken
// to front a websocket echo server, as the gateway-websockets fixture's
// does. With the login, from a page of the entry's hostname in Chrome, every
// entry has to connect and echo. Without one, from this host with no cookie,
// an entry with the none authentication type has to connect and echo, while
// one with the session type, the editor and the terminal endpoint have to
// refuse the upgrade with HTTP 401.

import crypto from "node:crypto";
import http from "node:http";
import https from "node:https";

const PROBE_TIMEOUT_MS = 20_000;

// websocketProbes lists the probes for a session of the workshop: for each
// session.ingresses entry one with the login and one without, then the
// editor, when the workshop has it, and the terminal endpoint, without.
export function websocketProbes(session, workshop) {
  const spec = workshop?.spec?.session ?? {};
  const probes = [];
  for (const entry of spec.ingresses ?? []) {
    const type = entry.authentication?.type ?? "session";
    const host = `${entry.name}-${session}`;
    const path = entry.path ?? "/";
    probes.push({ label: `${entry.name} (${type}) with the login`, host, path, login: true, expect: "echo" });
    probes.push({ label: `${entry.name} (${type}) without a login`, host, path, login: false, expect: type === "none" ? "echo" : "refused" });
  }
  if (spec.applications?.editor?.enabled) {
    probes.push({ label: "editor without a login", host: `editor-${session}`, path: "/", login: false, expect: "refused" });
  }
  if (spec.applications?.terminal?.enabled !== false) {
    probes.push({ label: "terminal endpoint without a login", host: session, path: "/terminal/server", login: false, expect: "refused" });
  }
  return probes;
}

// judgeWebsocketProbe says whether what a probe observed is what it expects.
export function judgeWebsocketProbe(expect, observed) {
  if (expect === "echo") return observed.status === 101 && observed.echoed === true;
  return observed.status === 401;
}

export function describeWebsocketExpected(expect) {
  return expect === "echo" ? "connects and echoes" : "refused with HTTP 401";
}

export function describeWebsocketObserved(observed) {
  if (observed.status === 101 && observed.echoed === undefined) return "connected (HTTP 101)";
  if (observed.status === 101) return observed.echoed ? "connected and echoed" : `connected, no echo${observed.error ? ` (${observed.error})` : ""}`;
  if (observed.status) return `HTTP ${observed.status}`;
  return observed.error ?? "no answer";
}

// encodeTextFrame returns a client's text frame, masked as RFC 6455 requires
// of a client.
export function encodeTextFrame(text, mask = crypto.randomBytes(4)) {
  const payload = Buffer.from(text);
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, 0x80 | payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  return Buffer.concat([header, mask, masked]);
}

// decodeFrames splits a server's bytes into whole frames, returning them
// with the bytes of any frame not yet complete.
export function decodeFrames(buffer) {
  const frames = [];
  let offset = 0;
  for (;;) {
    if (buffer.length - offset < 2) break;
    const opcode = buffer[offset] & 0x0f;
    const masked = (buffer[offset + 1] & 0x80) !== 0;
    let length = buffer[offset + 1] & 0x7f;
    let start = offset + 2;
    if (length === 126) {
      if (buffer.length < start + 2) break;
      length = buffer.readUInt16BE(start);
      start += 2;
    } else if (length === 127) {
      if (buffer.length < start + 8) break;
      length = Number(buffer.readBigUInt64BE(start));
      start += 8;
    }
    const mask = masked ? buffer.subarray(start, start + 4) : null;
    if (masked) start += 4;
    if (buffer.length < start + length) break;
    let payload = buffer.subarray(start, start + length);
    if (mask) payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
    frames.push({ opcode, payload });
    offset = start + length;
  }
  return { frames, rest: buffer.subarray(offset) };
}

// probeWithoutLogin sends a websocket upgrade with no cookie from this host
// to the ingress address, naming the host in the TLS server name and the
// Host header, and resolves with the status it was answered with. For a 101
// to a probe expecting an echo, it also says whether a message came back. A
// probe expecting a refusal stops at the 101, since the service behind it,
// such as the editor, need not echo.
export function probeWithoutLogin(cluster, { host, path, expect }, timeoutMs = PROBE_TIMEOUT_MS) {
  const hostname = cluster.hostname(host);
  const secure = cluster.protocol === "https";
  const message = `session-acceptance-${crypto.randomBytes(6).toString("hex")}`;
  return new Promise((resolve) => {
    let settled = false;
    let socket = null;
    let upgraded = false;
    const finish = (observed) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      request.destroy();
      socket?.destroy();
      resolve({ via: "this host, no cookie", ...observed });
    };
    const request = (secure ? https : http).request({
      host: cluster.ingressAddress,
      port: secure ? 443 : 80,
      servername: secure ? hostname : undefined,
      rejectUnauthorized: false,
      agent: false,
      path,
      headers: {
        Host: hostname,
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"),
      },
    });
    const timer = setTimeout(
      () =>
        finish(
          upgraded
            ? { status: 101, echoed: false, error: `no echo within ${timeoutMs / 1000}s` }
            : { status: null, error: `no answer within ${timeoutMs / 1000}s` },
        ),
      timeoutMs,
    );
    request.on("response", (response) => {
      response.resume();
      finish({ status: response.statusCode });
    });
    request.on("upgrade", (response, connection, head) => {
      socket = connection;
      upgraded = true;
      if (expect !== "echo") return finish({ status: 101 });
      let buffer = Buffer.from(head ?? []);
      const check = () => {
        const { frames, rest } = decodeFrames(buffer);
        buffer = rest;
        if (frames.some((f) => f.opcode === 0x1 && f.payload.toString() === message)) finish({ status: 101, echoed: true });
      };
      connection.on("data", (data) => {
        buffer = Buffer.concat([buffer, data]);
        check();
      });
      connection.on("close", () => finish({ status: 101, echoed: false, error: "closed before an echo" }));
      connection.on("error", (e) => finish({ status: 101, echoed: false, error: String(e.message || e) }));
      connection.write(encodeTextFrame(message));
      check();
    });
    request.on("error", (e) => finish({ status: null, error: String(e.message || e) }));
    request.end();
  });
}

// probeWithLogin loads a page of the host in Chrome, which logs in through
// the training portal as the session's owner, as the dashboard's own frames
// do, then opens a websocket from that page to the same host and path. A
// browser hides the status of a refused upgrade, so only a connection is
// reported as 101.
export async function probeWithLogin(newPage, cluster, { host, path }, timeoutMs = PROBE_TIMEOUT_MS) {
  const hostname = cluster.hostname(host);
  const page = await newPage();
  try {
    await page.goto(`${cluster.protocol}://${hostname}${path}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
    const landed = new URL(page.url()).hostname;
    if (landed !== hostname) return { via: "Chrome, logged in", status: null, error: `the page landed on ${page.url().split("?")[0]}` };
    const message = `session-acceptance-${crypto.randomBytes(6).toString("hex")}`;
    const observed = await page.evaluate(
      (message, timeoutMs) =>
        new Promise((resolve) => {
          let opened = false;
          const ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}${location.pathname}`);
          const done = (o) => {
            clearTimeout(timer);
            resolve(o);
            try {
              ws.close();
            } catch {}
          };
          const timer = setTimeout(() => done({ opened, error: `no echo within ${timeoutMs / 1000}s` }), timeoutMs);
          ws.onopen = () => {
            opened = true;
            ws.send(message);
          };
          ws.onmessage = (e) => {
            if (e.data === message) done({ opened: true, echoed: true });
          };
          ws.onclose = (e) => done({ opened, error: `closed with code ${e.code}` });
        }),
      message,
      timeoutMs,
    );
    return { via: "Chrome, logged in", status: observed.opened ? 101 : null, echoed: !!observed.echoed, error: observed.error };
  } catch (e) {
    return { via: "Chrome, logged in", status: null, error: String(e.message || e).slice(0, 200) };
  } finally {
    await page.close().catch(() => {});
  }
}

// websocketChecks runs the session's probes, those with the login first.
export async function websocketChecks({ cluster, session, workshop, newPage, log }) {
  const probes = websocketProbes(session, workshop);
  const results = [];
  for (const probe of [...probes.filter((p) => p.login), ...probes.filter((p) => !p.login)]) {
    const observed = probe.login ? await probeWithLogin(newPage, cluster, probe) : await probeWithoutLogin(cluster, probe);
    const result = { ...probe, hostname: cluster.hostname(probe.host), observed, matches: judgeWebsocketProbe(probe.expect, observed) };
    log("websocket-probe", result);
    results.push(result);
  }
  return { probes: results };
}

export function websocketProblems(websockets) {
  return websockets.probes
    .filter((p) => !p.matches)
    .map((p) => `websockets: ${p.label} on ${p.hostname}${p.path}: expected ${describeWebsocketExpected(p.expect)}, observed ${describeWebsocketObserved(p.observed)}`);
}

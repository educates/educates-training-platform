import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeFrames, describeWebsocketObserved, encodeTextFrame, judgeWebsocketProbe, websocketProbes } from "./websockets.mjs";

const WORKSHOP = {
  spec: {
    session: {
      applications: { terminal: { enabled: true }, editor: { enabled: true } },
      ingresses: [
        { name: "ws-session", port: 8080, authentication: { type: "session" } },
        { name: "ws-open", port: 8080, authentication: { type: "none" } },
        { name: "ws-default", port: 8080, path: "/socket" },
      ],
    },
  },
};

test("each entry is probed with and without the login, then the editor and the terminal endpoint without", () => {
  const probes = websocketProbes("s-1", WORKSHOP).map((p) => [p.host, p.path, p.login, p.expect]);
  assert.deepEqual(probes, [
    ["ws-session-s-1", "/", true, "echo"],
    ["ws-session-s-1", "/", false, "refused"],
    ["ws-open-s-1", "/", true, "echo"],
    ["ws-open-s-1", "/", false, "echo"],
    ["ws-default-s-1", "/socket", true, "echo"],
    ["ws-default-s-1", "/socket", false, "refused"],
    ["editor-s-1", "/", false, "refused"],
    ["s-1", "/terminal/server", false, "refused"],
  ]);
});

test("a workshop without the editor or the terminal leaves out their probes", () => {
  const workshop = { spec: { session: { applications: { terminal: { enabled: false } }, ingresses: [] } } };
  assert.deepEqual(websocketProbes("s-1", workshop), []);
});

test("an echo is expected to connect and come back, a refusal to be a 401", () => {
  assert.equal(judgeWebsocketProbe("echo", { status: 101, echoed: true }), true);
  assert.equal(judgeWebsocketProbe("echo", { status: 101, echoed: false }), false);
  assert.equal(judgeWebsocketProbe("echo", { status: 401 }), false);
  assert.equal(judgeWebsocketProbe("refused", { status: 401 }), true);
  assert.equal(judgeWebsocketProbe("refused", { status: 101, echoed: true }), false);
  assert.equal(judgeWebsocketProbe("refused", { status: 302 }), false);
  assert.equal(judgeWebsocketProbe("refused", { status: null, error: "no answer within 20s" }), false);
});

test("what was observed reads as a status or an error", () => {
  assert.equal(describeWebsocketObserved({ status: 101 }), "connected (HTTP 101)");
  assert.equal(describeWebsocketObserved({ status: 101, echoed: true }), "connected and echoed");
  assert.equal(describeWebsocketObserved({ status: 101, echoed: false, error: "closed before an echo" }), "connected, no echo (closed before an echo)");
  assert.equal(describeWebsocketObserved({ status: 401 }), "HTTP 401");
  assert.equal(describeWebsocketObserved({ status: null, error: "closed with code 1006" }), "closed with code 1006");
});

// unmask turns a client's masked frame into the server's unmasked form, as
// an echo server sends the same payload back.
function unmask(frame) {
  const { frames } = decodeFrames(frame);
  assert.equal(frames.length, 1);
  const payload = frames[0].payload;
  const header = payload.length < 126 ? Buffer.from([0x81, payload.length]) : Buffer.from([0x81, 126, payload.length >> 8, payload.length & 0xff]);
  return Buffer.concat([header, payload]);
}

test("a masked text frame decodes to its text, short and with a 16 bit length", () => {
  for (const text of ["hello", "x".repeat(300)]) {
    const { frames, rest } = decodeFrames(encodeTextFrame(text));
    assert.equal(frames.length, 1);
    assert.equal(frames[0].opcode, 0x1);
    assert.equal(frames[0].payload.toString(), text);
    assert.equal(rest.length, 0);
  }
});

test("bytes of a frame not yet complete are kept for the next read", () => {
  const echoed = Buffer.concat([unmask(encodeTextFrame("first")), unmask(encodeTextFrame("x".repeat(200)))]);
  const split = echoed.length - 10;
  const first = decodeFrames(echoed.subarray(0, split));
  assert.deepEqual(first.frames.map((f) => f.payload.toString()), ["first"]);
  const second = decodeFrames(Buffer.concat([first.rest, echoed.subarray(split)]));
  assert.deepEqual(second.frames.map((f) => f.payload.toString()), ["x".repeat(200)]);
  assert.equal(second.rest.length, 0);
});

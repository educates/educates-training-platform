#!/usr/bin/env python3

"""Websocket echo server for the session acceptance harness.

Listens on 127.0.0.1 at the port given as the only argument, so that it is
reached only through the workshop gateway's ingress proxy. On any path, it
answers a plain GET with a short page and echoes each message of a websocket
connection back to the client.
"""

import base64
import hashlib
import http.server
import struct
import sys

WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

OPCODE_CLOSE = 0x8
OPCODE_PING = 0x9
OPCODE_PONG = 0xA


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        if self.headers.get("Upgrade", "").lower() != "websocket":
            body = b"<!DOCTYPE html><title>websocket echo</title><p>websocket echo</p>\n"
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        key = self.headers.get("Sec-WebSocket-Key", "")
        accept = base64.b64encode(hashlib.sha1((key + WEBSOCKET_GUID).encode()).digest()).decode()

        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        self.wfile.flush()

        self.close_connection = True
        self.echo()

    def echo(self):
        while True:
            frame = self.read_frame()
            if frame is None:
                return
            opcode, payload = frame
            if opcode == OPCODE_CLOSE:
                self.send_frame(OPCODE_CLOSE, payload[:2])
                return
            if opcode == OPCODE_PING:
                self.send_frame(OPCODE_PONG, payload)
            elif opcode != OPCODE_PONG:
                self.send_frame(opcode, payload)

    def read_exact(self, count):
        data = self.rfile.read(count) if count else b""
        return data if len(data) == count else None

    def read_frame(self):
        head = self.read_exact(2)
        if head is None:
            return None
        opcode = head[0] & 0x0F
        masked = head[1] & 0x80
        length = head[1] & 0x7F
        if length == 126:
            extended = self.read_exact(2)
            if extended is None:
                return None
            length = struct.unpack("!H", extended)[0]
        elif length == 127:
            extended = self.read_exact(8)
            if extended is None:
                return None
            length = struct.unpack("!Q", extended)[0]
        mask = self.read_exact(4) if masked else b"\0\0\0\0"
        payload = self.read_exact(length)
        if mask is None or payload is None:
            return None
        return opcode, bytes(b ^ mask[i % 4] for i, b in enumerate(payload))

    def send_frame(self, opcode, payload):
        header = bytes([0x80 | opcode])
        if len(payload) < 126:
            header += bytes([len(payload)])
        elif len(payload) < 65536:
            header += bytes([126]) + struct.pack("!H", len(payload))
        else:
            header += bytes([127]) + struct.pack("!Q", len(payload))
        self.wfile.write(header + payload)
        self.wfile.flush()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    server.serve_forever()


if __name__ == "__main__":
    main()

import { test, before, after } from "node:test"
import * as assert from "node:assert/strict"
import * as http from "http"
import * as net from "net"
import * as express from "express"

import WebSocket = require("ws")

import { config } from "../src/backend/modules/config"
import { setup_proxy } from "../src/backend/modules/proxy"
import { setup_workshop } from "../src/backend/modules/workshop"
import { UpgradeRoute, upgrade_handler } from "../src/backend/modules/upgrades"

// A gateway with an ingress of each authentication type and proxied
// workshop content, all in front of one websocket echo server. A request
// carrying the cookie "login=yes" counts as from a user who has logged in.

const LOGIN = "login=yes"

let backend: WebSocket.Server
let gateway: http.Server
let gateway_port: number

function hostname(name: string): string {
    return `${name}-${config.session_namespace}.${config.ingress_domain}`
}

before(async () => {
    backend = new WebSocket.Server({ host: "127.0.0.1", port: 0 })
    backend.on("connection", (ws) => ws.on("message", (data) => ws.send(data.toString())))
    await new Promise((resolve) => backend.on("listening", resolve))

    const backend_port = (backend.address() as net.AddressInfo).port

    config.ingresses = [
        { name: "secure", host: "127.0.0.1", port: backend_port, authentication: { type: "session" } },
        { name: "open", host: "127.0.0.1", port: backend_port, authentication: { type: "none" } },
    ]

    config.workshop_renderer = "proxy"
    config.workshop_proxy = {
        protocol: "http", host: "127.0.0.1", port: backend_port,
        headers: [], changeOrigin: true, pathRewrite: [],
    }

    const app = express()

    const routes: UpgradeRoute[] = [
        ...setup_proxy(app, "none"),
        ...setup_proxy(app, "session"),
        ...setup_workshop(app),
    ]

    // The login is known on a later turn of the event loop, as it is when
    // express-session looks up the session of a request carrying a session
    // cookie in its in-memory store.

    gateway = http.createServer(app)
    gateway.on("upgrade", upgrade_handler(routes, (req, done) => setImmediate(() => done(req.headers.cookie == LOGIN))))
    await new Promise<void>((resolve) => gateway.listen(0, "127.0.0.1", resolve))

    gateway_port = (gateway.address() as net.AddressInfo).port

    // A session's gateway serves normal requests before any websocket
    // connects. A proxy created to handle websockets itself subscribes to
    // the server's upgrade requests on the first request passing through it,
    // and would from then on take them without the login being checked.

    await new Promise((resolve) => {
        http.get({ host: "127.0.0.1", port: gateway_port, path: "/nowhere", headers: { Host: "workshop.example.com" } }, (res) => {
            res.resume()
            res.on("end", resolve)
        })
    })
})

after(() => {
    gateway.closeAllConnections()
    gateway.close()

    for (const client of backend.clients)
        client.terminate()

    backend.close()
})

// connect opens a websocket to the gateway for the host and path, and
// resolves with the status of the handshake and whether a message sent once
// it opened came back. It rejects when neither comes within 5 seconds.

function connect(host: string, path: string, cookie?: string): Promise<{ status: number, echoed?: boolean }> {
    return new Promise((resolve, reject) => {
        let headers = { Host: host }

        if (cookie)
            headers["Cookie"] = cookie

        const ws = new WebSocket(`ws://127.0.0.1:${gateway_port}${path}`, { headers })

        const timer = setTimeout(() => {
            ws.terminate()
            reject(new Error(`no answer from ${host}${path} within 5 seconds`))
        }, 5000)

        ws.on("close", () => clearTimeout(timer))

        ws.on("unexpected-response", (req, res) => {
            clearTimeout(timer)
            resolve({ status: res.statusCode })
            req.destroy()
        })

        ws.on("open", () => ws.send("ping"))

        ws.on("message", (data) => {
            clearTimeout(timer)
            resolve({ status: 101, echoed: data.toString() == "ping" })
            ws.close()
        })

        ws.on("error", (error) => {
            if (!error.message.startsWith("Unexpected server response"))
                reject(error)
        })
    })
}

test("no proxy takes upgrade requests itself once requests have passed through it", () => {
    assert.equal(gateway.listenerCount("upgrade"), 1)
})

test("a websocket through an ingress with session authentication is refused without the login", async () => {
    assert.deepEqual(await connect(hostname("secure"), "/socket"), { status: 401 })
})

test("a websocket through an ingress with session authentication connects with the login", async () => {
    assert.deepEqual(await connect(hostname("secure"), "/socket", LOGIN), { status: 101, echoed: true })
})

test("a websocket through an ingress with no authentication connects without a login", async () => {
    assert.deepEqual(await connect(hostname("open"), "/socket"), { status: 101, echoed: true })
})

test("a websocket to proxied workshop content needs the login", async () => {
    assert.deepEqual(await connect("workshop.example.com", "/workshop/content/socket"), { status: 401 })
    assert.deepEqual(await connect("workshop.example.com", "/workshop/content/socket", LOGIN), { status: 101, echoed: true })
})

// A socket which records what the handler did with it.

class FakeSocket {
    written: string[] = []
    destroyed = false

    write(data: string) {
        this.written.push(data)
        return true
    }

    destroy() {
        this.destroyed = true
    }
}

function upgrade_request(url: string): http.IncomingMessage {
    return <any>{ url, headers: {} }
}

test("the first route matching an upgrade handles it", () => {
    const handled: string[] = []

    const routes: UpgradeRoute[] = [
        { matches: (req) => req.url.startsWith("/a"), authenticate: false, handle: () => handled.push("first") },
        { matches: (req) => req.url.startsWith("/a/b"), authenticate: false, handle: () => handled.push("second") },
    ]

    const socket = new FakeSocket()

    upgrade_handler(routes, (req, done) => done(false))(upgrade_request("/a/b"), <any>socket, Buffer.alloc(0))

    assert.deepEqual(handled, ["first"])
    assert.deepEqual(socket.written, [])
})

test("an upgrade no route matches, or one whose route has no handler, is left alone", () => {
    const routes: UpgradeRoute[] = [
        { matches: (req) => req.url.startsWith("/elsewhere/"), authenticate: false },
    ]

    for (const url of ["/elsewhere/socket", "/unknown"]) {
        const socket = new FakeSocket()
        let asked = false

        upgrade_handler(routes, (req, done) => { asked = true; done(false) })(upgrade_request(url), <any>socket, Buffer.alloc(0))

        assert.equal(asked, false)
        assert.deepEqual(socket.written, [])
        assert.equal(socket.destroyed, false)
    }
})

test("an upgrade needing the login is refused with 401 and closed when the user has not logged in", () => {
    let handled = false

    const routes: UpgradeRoute[] = [
        { matches: () => true, authenticate: true, handle: () => { handled = true } },
    ]

    const socket = new FakeSocket()

    upgrade_handler(routes, (req, done) => done(false))(upgrade_request("/socket"), <any>socket, Buffer.alloc(0))

    assert.equal(handled, false)
    assert.deepEqual(socket.written, ["HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n"])
    assert.equal(socket.destroyed, true)
})

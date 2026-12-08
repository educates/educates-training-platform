import * as http from "http"
import * as stream from "stream"
import * as url from "url"

import { logger } from "./logger"

// WebSocket upgrade requests are delivered to the HTTP server's "upgrade"
// event and never pass through the Express middleware stack, so none of the
// authentication protecting HTTP routes applies to them. The gateway
// therefore handles every upgrade request in one place. Each endpoint
// accepting WebSocket connections supplies a route, and routes are listed in
// the order Express applies the matching HTTP routes, so an upgrade request
// goes where a normal request for the same URL would.

export type UpgradeHandler = (req: http.IncomingMessage, socket: stream.Duplex, head: Buffer) => void

export interface UpgradeRoute {
    // Whether the upgrade request is for this route.

    matches: (req: http.IncomingMessage) => boolean

    // Whether the user must have logged in to the workshop session.

    authenticate: boolean

    // Takes over the connection. A route without a handler leaves the
    // request to a handler registered on the server elsewhere.

    handle?: UpgradeHandler
}

// Determines whether the user making a request has logged in.

export type Authenticator = (req: http.IncomingMessage, done: (authenticated: boolean) => void) => void

export function request_pathname(req: http.IncomingMessage): string {
    return url.parse(req.url || "/").pathname || "/"
}

// Returns the listener for the server's "upgrade" event. The first route
// matching a request decides how it is handled. A request no route matches
// is left alone.

export function upgrade_handler(routes: UpgradeRoute[], authenticator: Authenticator): UpgradeHandler {
    return (req, socket, head) => {
        const route = routes.find((route) => route.matches(req))

        if (!route || !route.handle)
            return

        if (!route.authenticate)
            return route.handle(req, socket, head)

        // A WebSocket handshake cannot follow a redirect through the login,
        // so a request from a user who hasn't logged in is refused with a
        // 401 rather than redirected.

        authenticator(req, (authenticated) => {
            if (!authenticated) {
                logger.warn("Rejecting unauthenticated websocket upgrade", { url: req.url })

                socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n")
                socket.destroy()

                return
            }

            route.handle(req, socket, head)
        })
    }
}

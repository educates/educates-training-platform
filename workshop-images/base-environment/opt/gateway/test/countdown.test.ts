import { test } from "node:test"
import * as assert from "node:assert/strict"

import { CountdownDisplay, CountdownHost, SessionCountdown, SessionSchedule, format_countdown } from "../src/frontend/scripts/countdown"

// A training portal holding one workshop session, and the page showing its
// countdown, on a clock the test moves.

class FakeSession implements CountdownHost {
    // The time, in seconds, and when the session expires.

    time: number = 0
    expires_at: number

    // The portal says the session is ending soon once fewer seconds than the
    // threshold remain, and whether the workshop user can extend it then.

    threshold: number = 300
    extendable: boolean = true

    // How the portal answers a schedule request: with the schedule, with an
    // answer without an expiration, or with a failure. While holding, it
    // keeps each answer, computed when asked, until the test releases it.

    answer: "schedule" | "empty" | "failure" = "schedule"
    holding: boolean = false
    held: (() => void)[] = []

    // The times the schedule was requested, what the page shows and how
    // often it was told the session expired.

    requests: number[] = []
    display: CountdownDisplay | undefined
    expirations: number = 0

    constructor(expires_at: number) {
        this.expires_at = expires_at
    }

    schedule(): SessionSchedule {
        let countdown = Math.max(0, this.expires_at - this.now())
        let expiring = countdown < this.threshold

        return { expires: "2026-12-07T12:00:00Z", countdown, expiring, extendable: expiring && this.extendable }
    }

    extend(seconds: number): SessionSchedule {
        this.expires_at += seconds

        return this.schedule()
    }

    release() {
        this.held.forEach((release) => release())
        this.held = []
    }

    now() {
        return Math.floor(this.time)
    }

    request_schedule(): Promise<SessionSchedule> {
        this.requests.push(this.time)

        if (this.answer == "empty")
            return Promise.resolve({})

        if (this.answer == "failure")
            return Promise.reject(new Error("Error retrieving session schedule"))

        let schedule = this.schedule()

        if (!this.holding)
            return Promise.resolve(schedule)

        return new Promise((resolve) => this.held.push(() => resolve(schedule)))
    }

    show(display: CountdownDisplay | undefined) {
        this.display = display
    }

    async expired() {
        this.expirations++
    }
}

// Ticks the countdown every step seconds, from the session's time until the
// time given, as the dashboard ticks a step after the last tick returned.

async function run(countdown: SessionCountdown, session: FakeSession, until: number, step: number) {
    for (; session.time < until; session.time += step)
        await countdown.tick()
}

test("requests the schedule on the first tick and shows the countdown on the next", async () => {
    let session = new FakeSession(1000)
    let countdown = new SessionCountdown(session)

    await countdown.tick()

    assert.deepEqual(session.requests, [0])
    assert.equal(session.display, undefined)

    session.time = 0.5
    await countdown.tick()

    assert.deepEqual(session.display, { remaining: 1000, warning: "none" })
})

test("requests the schedule 2 seconds after each multiple of 15 seconds of countdown", async () => {
    let session = new FakeSession(1000)
    let countdown = new SessionCountdown(session)

    await run(countdown, session, 61, 0.5)

    let seconds = [...new Set(session.requests.map(Math.floor))]
    let countdowns = seconds.slice(1).map((second) => 1000 - second)

    assert.deepEqual(countdowns, [988, 973, 958, 943])
})

test("warns of a session ending soon, whether the workshop user can extend it or not", async () => {
    let extendable = new FakeSession(200)
    let ending = new FakeSession(200)
    ending.extendable = false

    for (let session of [extendable, ending])
        await run(new SessionCountdown(session), session, 1, 0.5)

    assert.deepEqual(extendable.display, { remaining: 200, warning: "extendable" })
    assert.deepEqual(ending.display, { remaining: 200, warning: "ending" })
})

test("requests the schedule on each tick of a hidden page whose ticks come a minute apart", async () => {
    let session = new FakeSession(700)
    let countdown = new SessionCountdown(session)

    // The portal says the session is ending soon after 400 seconds, which the
    // request at 420 seconds learns and the tick at 480 seconds shows.

    await run(countdown, session, 481, 60)

    assert.deepEqual(session.requests, [0, 60, 120, 180, 240, 300, 360, 420, 480])
    assert.equal(session.display.warning, "extendable")
})

test("requests the schedule on the first tick after the page is shown again", async () => {
    let session = new FakeSession(400)
    let countdown = new SessionCountdown(session)

    await countdown.tick()

    session.time = 90
    await countdown.tick()

    // The portal says the session is ending soon from 100 seconds, after the
    // hidden page's last request, and the page is shown again at 103 seconds,
    // before another request is due.

    session.time = 103
    countdown.shown()
    await countdown.tick()

    session.time = 103.5
    await countdown.tick()

    assert.deepEqual(session.requests, [0, 90, 103])
    assert.deepEqual(session.display, { remaining: 297, warning: "extendable" })
})

for (let answer of ["empty", "failure"] as const) {
    test(`requests every 15 seconds a schedule the portal answers with ${answer == "empty" ? "no expiration" : "a failure"}`, async () => {
        let session = new FakeSession(1000)
        session.answer = answer

        await run(new SessionCountdown(session), session, 31, 0.5)

        assert.deepEqual(session.requests, [0, 15, 30])
        assert.equal(session.display, undefined)
    })
}

test("shows an extension at once and ignores a schedule requested before it", async () => {
    let session = new FakeSession(200)
    let countdown = new SessionCountdown(session)

    await run(countdown, session, 1, 0.5)

    assert.deepEqual(session.display, { remaining: 200, warning: "extendable" })

    // The tick at 15 seconds requests the schedule, whose answer, saying the
    // session is ending soon, arrives after the extension's.

    session.time = 15
    session.holding = true
    let ticking = countdown.tick()

    session.time = 16
    countdown.extended(session.extend(600))

    assert.deepEqual(session.display, { remaining: 784, warning: "none" })

    session.release()
    await ticking

    session.time = 16.5
    await countdown.tick()

    assert.deepEqual(session.display, { remaining: 784, warning: "none" })
})

test("tells the workshop user the session expired once no time remains", async () => {
    let session = new FakeSession(10)
    let countdown = new SessionCountdown(session)

    await run(countdown, session, 10, 0.5)

    assert.equal(session.expirations, 0)

    await countdown.tick()

    assert.equal(session.display.remaining, 0)
    assert.equal(session.expirations, 1)
})

test("formats the time remaining as the countdown button shows it", () => {
    assert.equal(format_countdown(0), " 00:00")
    assert.equal(format_countdown(309), " 05:09")
    assert.equal(format_countdown(3909), " 1:05:09")
})

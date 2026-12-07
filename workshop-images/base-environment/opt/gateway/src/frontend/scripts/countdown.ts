// The countdown of the time remaining in a workshop session, which the
// countdown button of the workshop dashboard shows. It decides when to request
// the session's schedule from the training portal and what the button shows,
// and leaves the page and the requests to the functions it is given.

// Seconds between requests for the session schedule.

export const SCHEDULE_REQUEST_INTERVAL = 15

// A session's schedule, as the training portal answers a request for it or a
// request to extend the session. An answer without an expiration says nothing
// about the session.

export interface SessionSchedule {
    expires?: string
    countdown?: number
    expiring?: boolean
    extendable?: boolean
}

// What the countdown button warns of: nothing, a session ending soon which the
// workshop user can extend, or a session ending soon which they can't.

export type CountdownWarning = "none" | "extendable" | "ending"

export interface CountdownDisplay {
    remaining: number
    warning: CountdownWarning
}

export interface CountdownHost {
    // The current time, in seconds.
    now(): number

    // Requests the session schedule, rejecting when the request fails.
    request_schedule(): Promise<SessionSchedule>

    // Shows the countdown, or hides it while the schedule is not known.
    show(display: CountdownDisplay | undefined): void

    // Tells the workshop user that the session has expired. It is called on
    // every tick once no time remains.
    expired(): Promise<void>
}

export class SessionCountdown {
    private host: CountdownHost

    // When the session expires, in seconds, and what the portal last said of
    // it ending soon.

    private expiration: number | undefined
    private expiring: boolean = false
    private extendable: boolean = false

    // The time, in seconds, the schedule was last requested, or undefined
    // before the first request and once the page is shown again.

    private schedule_request_time: number | undefined

    // Number of extensions applied from the answer to a request to extend the
    // session. The answer to a schedule request sent before the latest of them
    // was applied may predate the extension, so it is ignored.

    private schedule_extensions: number = 0

    constructor(host: CountdownHost) {
        this.host = host
    }

    // Shows the countdown and requests the schedule when it is due, waiting
    // for the answer. The dashboard ticks half a second after the last tick
    // returns, less often while a browser throttles its timers.

    async tick() {
        let request = false

        if (this.expiration !== undefined) {
            let remaining = Math.max(0, this.expiration - this.host.now())

            this.host.show({ remaining: remaining, warning: this.warning() })

            // The portal's warning thresholds are multiples of 15 seconds
            // when the session's durations are given in minutes, so the
            // schedule is requested 2 seconds after each multiple of 15
            // seconds of countdown.

            if (remaining && !((remaining + 2) % SCHEDULE_REQUEST_INTERVAL))
                request = true

            if (remaining <= 0)
                await this.host.expired()
        }
        else {
            this.host.show(undefined)
        }

        // The schedule is also requested once the interval passes without a
        // request. This requests it on the first tick, and again while it is
        // not known, as after a failed request or an answer without an
        // expiration. It also requests it when a browser throttles the timers
        // of a page it doesn't show, Chrome to once a minute, which can skip
        // every tick above.

        if (this.schedule_request_time === undefined
            || this.host.now() - this.schedule_request_time >= SCHEDULE_REQUEST_INTERVAL)
            request = true

        if (request)
            await this.request_schedule()
    }

    // Has the next tick request the schedule at once, so that once the page
    // is shown again the button shows a warning the portal began while the
    // page was hidden.

    shown() {
        this.schedule_request_time = undefined
    }

    // Applies and shows the answer to a request to extend the session.

    extended(schedule: SessionSchedule) {
        if (!schedule.expires)
            return

        this.apply(schedule)

        this.schedule_extensions++

        this.host.show({
            remaining: Math.max(0, this.expiration - this.host.now()),
            warning: this.warning()
        })
    }

    private async request_schedule() {
        this.schedule_request_time = this.host.now()

        let extensions = this.schedule_extensions

        let schedule: SessionSchedule

        try {
            schedule = await this.host.request_schedule()
        }
        catch {
            return
        }

        if (schedule.expires && extensions == this.schedule_extensions)
            this.apply(schedule)
    }

    private apply(schedule: SessionSchedule) {
        this.expiration = this.host.now() + Math.max(0, Math.floor(schedule.countdown))
        this.expiring = !!schedule.expiring
        this.extendable = !!schedule.extendable
    }

    private warning(): CountdownWarning {
        if (!this.expiring)
            return "none"

        return this.extendable ? "extendable" : "ending"
    }
}

// Formats the seconds remaining as the countdown button shows them, after a
// space, as " 05:09", or " 1:05:09" from an hour.

export function format_countdown(remaining: number) {
    let text = " "

    let hours = Math.floor(remaining / (60 * 60))
    let minutes = Math.floor((remaining - (hours * 60 * 60)) / 60)
    let seconds = remaining % 60

    if (hours) {
        text = text + format_time_digits(hours, false)
        text = text + ":" + format_time_digits(minutes)
    }
    else {
        text = text + format_time_digits(minutes)
    }

    text = text + ":" + format_time_digits(seconds)

    return text
}

function format_time_digits(num: number, pad: boolean = true) {
    if (num < 10 && pad) {
        let s = "0" + num
        return s.substr(s.length - 2)
    }
    else {
        return num.toString()
    }
}

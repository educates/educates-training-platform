// What the tuner's server doesn't do for a request of its own page, with the
// reason, which the page shows.

export class Refused extends Error {
  readonly status: number;

  // The status is 409, Conflict, unless the request itself is wrong.
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

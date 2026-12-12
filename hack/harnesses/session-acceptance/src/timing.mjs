// Waiting, for every step of a run that pauses or polls.

// sleep resolves once ms milliseconds have passed.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

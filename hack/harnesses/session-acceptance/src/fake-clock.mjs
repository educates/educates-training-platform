// A clock for the tests of what waits.

// fakeClock returns a clock that moves only when what is under test sleeps
// on it, or when a test advances it, as for the time a request takes.
export function fakeClock() {
  let t = 0;
  return { now: () => t, sleep: async (ms) => void (t += ms), advance: (ms) => void (t += ms) };
}

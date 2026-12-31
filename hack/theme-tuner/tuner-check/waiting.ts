// The most that is waited for something to be done.

import { setTimeout as sleep } from "node:timers/promises";

// What `work` gives, or a rejection with `reason` once `seconds` have passed.
export async function within<Value>(seconds: number, work: Promise<Value>, reason: string): Promise<Value> {
  const stop = new AbortController();
  const late = sleep(seconds * 1000, undefined, stop).then(() => {
    throw new Error(reason);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    late.catch(() => {});
    stop.abort();
  }
}

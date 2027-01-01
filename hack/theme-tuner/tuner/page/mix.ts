// The share of the first of two colours in a color-mix().

import { splitAtCommas } from "../../lib/colors.ts";

export interface TwoColorMix {
  first: string;
  second: string;
  // In percent.
  share: number;
  // The same mix with another share, written the way this one is.
  withShare(share: number): string;
}

export function readMix(value: string): TwoColorMix | undefined {
  const [, args] = /^color-mix\((.*)\)$/i.exec(value.trim()) ?? [];
  const [space, ...mixed] = splitAtCommas(args ?? "");
  if (!/^in /i.test(space) || mixed.length !== 2) return undefined;
  const [first, second] = mixed.map(readShare);
  const share = first.share ?? 100 - (second.share ?? 50);
  return {
    first: first.color,
    second: second.color,
    share,
    // Only the second colour's share is written when only that one was.
    withShare: (share) =>
      first.share === undefined && second.share !== undefined
        ? `color-mix(${space}, ${first.color}, ${second.color} ${100 - share}%)`
        : `color-mix(${space}, ${first.color} ${share}%, ${second.color})`,
  };
}

function readShare(text: string): { color: string; share?: number } {
  const [, before, color, after] = /^(?:([\d.]+)%\s+)?(.*?)(?:\s+([\d.]+)%)?$/.exec(text)!;
  const share = before ?? after;
  return share === undefined ? { color } : { color, share: Number(share) };
}

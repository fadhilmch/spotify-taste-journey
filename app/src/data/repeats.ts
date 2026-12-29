import { DAY, type Facts } from '../dots/facts';

/** A repeat is counted over seven calendar days in a row, midnight to midnight in the chosen zone. */
export const REPEAT_DAYS = 7;

export interface Repeat {
  /** Index into the tracks. */
  track: number;
  /** Most plays inside seven days in a row. */
  count: number;
  /** First and last play of those seven days. */
  from: number;
  to: number;
  /** Every play of the track, oldest first. */
  plays: number[];
}

/** Each track's busiest seven days, for tracks that reach `least` plays in them, most plays first. */
export function repeats({ plays: { count, local, track, tracks } }: Facts, least = 5): Repeat[] {
  const total = new Uint32Array(tracks.length);
  for (let i = 0; i < count; i++) total[track[i]]++;
  const lists = new Map<number, number[]>();
  if (tracks.length)
    for (let i = 0; i < count; i++) {
      const t = track[i];
      if (total[t] < least) continue;
      const list = lists.get(t);
      if (list) list.push(i);
      else lists.set(t, [i]);
    }
  const out: Repeat[] = [];
  const dayOf = (i: number) => Math.floor(local[i] / DAY);
  for (const [t, list] of lists) {
    let best = { count: 0, from: 0, to: 0 };
    for (let lo = 0, hi = 0; hi < list.length; hi++) {
      while (dayOf(list[hi]) - dayOf(list[lo]) >= REPEAT_DAYS) lo++;
      if (hi - lo + 1 > best.count) best = { count: hi - lo + 1, from: list[lo], to: list[hi] };
    }
    if (best.count >= least) out.push({ track: t, ...best, plays: list });
  }
  return out.sort((a, b) => b.count - a.count || a.from - b.from);
}

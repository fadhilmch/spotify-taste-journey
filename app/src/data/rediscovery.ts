import type { PlayAggregate } from './types';

/**
 * Artists played a lot and then left. Arithmetic on plays only:
 * nothing here says why listening changed.
 */

const MIN = 60_000;

export interface Rediscovery {
  artist: string;
  minutes: number;
  /** Year with the most minutes for this artist. */
  peakYear: string;
  /** Last month (YYYY-MM) with any play. */
  lastMonth: string;
  /** Whole months between the last play and the end of the history. */
  monthsSince: number;
}

function monthIndex(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return y * 12 + (m - 1);
}

/**
 * Artists that were heavily played and then went quiet.
 * `quietMonths`: how long without a play counts as quiet, `minMinutes`: how much listening counts as heavy.
 */
export function rediscoveries(aggs: PlayAggregate[], quietMonths = 12, minMinutes = 120): Rediscovery[] {
  if (aggs.length === 0) return [];
  let end = 0;
  const by = new Map<string, { ms: number; last: string; years: Map<string, number> }>();
  for (const a of aggs) {
    end = Math.max(end, monthIndex(a.month));
    let e = by.get(a.artist);
    if (!e) by.set(a.artist, (e = { ms: 0, last: a.month, years: new Map() }));
    e.ms += a.ms;
    if (a.month > e.last) e.last = a.month;
    const y = a.month.slice(0, 4);
    e.years.set(y, (e.years.get(y) ?? 0) + a.ms);
  }
  const out: Rediscovery[] = [];
  for (const [artist, e] of by) {
    const since = end - monthIndex(e.last);
    if (since < quietMonths || e.ms / MIN < minMinutes) continue;
    const peak = [...e.years].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
    out.push({
      artist,
      minutes: Math.round(e.ms / MIN),
      peakYear: peak,
      lastMonth: e.last,
      monthsSince: since,
    });
  }
  return out.sort((a, b) => b.minutes - a.minutes || (a.artist < b.artist ? -1 : 1));
}

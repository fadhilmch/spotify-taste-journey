import type {
  ArtistGenre,
  ArtistTotal,
  Era,
  GenreMix,
  MonthBucket,
  PlayAggregate,
  PlayEvent,
  TrackTotal,
} from './types';
import { clockIn, tsMs } from './zone';

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function monthLabel(key: string): { label: string; short: string } {
  const [y, m] = key.split('-').map(Number);
  return { label: `${MONTH_NAMES[m - 1]} ${y}`, short: MONTH_NAMES[m - 1] };
}

/** Contiguous month buckets from first to last play, minutes rounded. */
export function buildMonths(aggs: PlayAggregate[]): MonthBucket[] {
  if (aggs.length === 0) return [];
  const keys = [...new Set(aggs.map((a) => a.month))].sort();
  const out: MonthBucket[] = [];
  let [y, m] = keys[0].split('-').map(Number);
  const [endY, endM] = keys[keys.length - 1].split('-').map(Number);
  const byMonth = new Map<string, number>();
  for (const a of aggs) byMonth.set(a.month, (byMonth.get(a.month) ?? 0) + a.ms);
  while (y < endY || (y === endY && m <= endM)) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const { label, short } = monthLabel(key);
    out.push({ key, label, short, minutes: Math.round((byMonth.get(key) ?? 0) / 60000) });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function filterToMonths(aggs: PlayAggregate[], keys: ReadonlySet<string>): PlayAggregate[] {
  return aggs.filter((a) => keys.has(a.month));
}

export function totalMinutes(aggs: PlayAggregate[]): number {
  return Math.round(aggs.reduce((s, a) => s + a.ms, 0) / 60000);
}

export function topArtists(aggs: PlayAggregate[], n: number): ArtistTotal[] {
  const by = new Map<string, number>();
  for (const a of aggs) by.set(a.artist, (by.get(a.artist) ?? 0) + a.ms);
  return [...by.entries()]
    .map(([name, ms]) => ({ name, minutes: Math.round(ms / 60000) }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name))
    .slice(0, n);
}

export function topTracks(aggs: PlayAggregate[], n: number): TrackTotal[] {
  const by = new Map<string, TrackTotal & { ms: number }>();
  for (const a of aggs) {
    const key = `${a.artist}${a.track}`;
    const cur = by.get(key) ?? { name: a.track, artist: a.artist, minutes: 0, ms: 0 };
    cur.ms += a.ms;
    by.set(key, cur);
  }
  return [...by.values()]
    .map((t) => ({ name: t.name, artist: t.artist, minutes: Math.round(t.ms / 60000) }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** Consecutive stretches of months led by the same top artist. */
export function artistEras(months: MonthBucket[], aggs: PlayAggregate[]): Era[] {
  const eras: Era[] = [];
  let cur: Era | null = null;
  const byMonth = new Map<string, PlayAggregate[]>();
  for (const a of aggs) {
    const list = byMonth.get(a.month);
    if (list) list.push(a);
    else byMonth.set(a.month, [a]);
  }
  for (const mo of months) {
    const top = topArtists(byMonth.get(mo.key) ?? [], 1)[0];
    if (!top) continue;
    if (cur && cur.artist === top.name) {
      cur.to = mo.key;
      cur.minutes += top.minutes;
    } else {
      if (cur) eras.push(cur);
      cur = { artist: top.name, from: mo.key, to: mo.key, minutes: top.minutes };
    }
  }
  if (cur) eras.push(cur);
  return eras;
}

export function uniqueArtists(aggs: PlayAggregate[]): string[] {
  return [...new Set(aggs.map((a) => a.artist))].sort((a, b) => a.localeCompare(b));
}

/**
 * Genre mix weighted by minutes. Artists with no matched genre contribute to
 * `uncategorized` - never guessed.
 */
export function genreMix(aggs: PlayAggregate[], genres: Record<string, ArtistGenre | undefined>): GenreMix {
  const byGroup = new Map<string, number>();
  let total = 0;
  let matched = 0;
  for (const a of aggs) {
    total += a.ms;
    const g = genres[a.artist];
    if (g && g.groups.length > 0) {
      matched += a.ms;
      byGroup.set(g.groups[0], (byGroup.get(g.groups[0]) ?? 0) + a.ms);
    }
  }
  const slices = [...byGroup.entries()]
    .map(([group, ms]) => ({ group, minutes: Math.round(ms / 60000) }))
    .sort((a, b) => b.minutes - a.minutes || a.group.localeCompare(b.group));
  return {
    slices,
    uncategorized: Math.round((total - matched) / 60000),
    total: Math.round(total / 60000),
  };
}

export function rangeMonthKeys(months: MonthBucket[], range: string): Set<string> {
  const len = range === '4w' ? 1 : range === '6m' ? 6 : range === '1y' ? 12 : months.length;
  return new Set(months.slice(Math.max(0, months.length - len)).map((m) => m.key));
}

/** Every duration in the app is in hours, so two figures in one list always share a unit. */
export function fmtHours(min: number): string {
  if (min === 0) return '0 h';
  const h = min / 60;
  if (h > 0 && h < 0.05) return '<0.1 h';
  return `${h < 100 ? h.toFixed(1) : Math.round(h).toLocaleString('en-US')} h`;
}

/* ---- Deeper stats over per-play events (extended exports) ---- */

export interface HourYear {
  year: string;
  minutes: number;
  /** Share (0..1) of the year's minutes in each hour of the day. */
  share: number[];
  /** Start hour of the quietest six hours in a row, or null when the year has no clear dip. */
  quietFrom: number | null;
}

export const QUIET_HOURS = 6;
/** Six even hours would hold 25% of a day. Above this share the year has no clear quiet stretch. */
const QUIET_MAX_SHARE = 0.15;

function quietStart(share: number[]): number | null {
  let from = 0;
  let least = Infinity;
  for (let h = 0; h < 24; h += 1) {
    let sum = 0;
    for (let k = 0; k < QUIET_HOURS; k += 1) sum += share[(h + k) % 24];
    if (sum < least) [least, from] = [sum, h];
  }
  return least <= QUIET_MAX_SHARE ? from : null;
}

/**
 * Hour of day by year, read in `zone`. The export has no time zone, so one average over all years can
 * blend rows that do not line up; each year stays its own row. Years with under 100 plays are left out.
 */
export function hoursByYear(events: PlayEvent[], zone: string): HourYear[] {
  const at = clockIn(zone);
  const by = new Map<string, { plays: number; ms: number[] }>();
  for (const e of events) {
    const t = tsMs(e.ts);
    if (Number.isNaN(t)) continue;
    const y = e.ts.slice(0, 4);
    let row = by.get(y);
    if (!row) by.set(y, (row = { plays: 0, ms: new Array<number>(24).fill(0) }));
    row.plays += 1;
    row.ms[at(t).hour] += e.ms;
  }
  return [...by.entries()]
    .filter(([, r]) => r.plays >= 100)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, r]) => {
      const total = r.ms.reduce((a, b) => a + b, 0);
      const share = r.ms.map((v) => v / total);
      return { year, minutes: Math.round(total / 60000), share, quietFrom: quietStart(share) };
    });
}

/** Hours between two times of day, the short way round the clock. */
export function hoursApart(a: number, b: number): number {
  const d = Math.abs(a - b) % 24;
  return Math.min(d, 24 - d);
}

/** Minutes per weekday in `zone`, Monday-first. */
export function weekdayHistogram(events: PlayEvent[], zone: string): number[] {
  const at = clockIn(zone);
  const w = new Array<number>(7).fill(0);
  for (const e of events) {
    const t = tsMs(e.ts);
    if (!Number.isNaN(t)) w[at(t).weekday] += e.ms / 60000;
  }
  return w.map((v) => Math.round(v));
}

export interface SkipStats {
  /** False when no play carries how it ended (older exports), so nothing is guessed. */
  hasEnds: boolean;
  /** Share of plays whose recorded ending is the forward button, 0..1. */
  rate: number;
  byArtist: Array<{ artist: string; plays: number; skipRate: number }>;
}

/** A play "moved on" when its recorded ending is the forward button. This is not Spotify's skipped flag. */
export function endedOnForward(e: PlayEvent): boolean {
  return e.reasonEnd === 'fwdbtn';
}

export function skipStats(events: PlayEvent[]): SkipStats {
  const known = events.filter((e) => e.reasonEnd !== null);
  if (known.length === 0) return { hasEnds: false, rate: 0, byArtist: [] };
  let moved = 0;
  const by = new Map<string, { plays: number; skips: number }>();
  for (const e of known) {
    const cur = by.get(e.artist) ?? { plays: 0, skips: 0 };
    cur.plays += 1;
    if (endedOnForward(e)) {
      cur.skips += 1;
      moved += 1;
    }
    by.set(e.artist, cur);
  }
  const byArtist = [...by.entries()]
    .filter(([, v]) => v.plays >= 20)
    .map(([artist, v]) => ({ artist, plays: v.plays, skipRate: v.skips / v.plays }))
    .sort((a, b) => b.skipRate - a.skipRate || b.plays - a.plays || a.artist.localeCompare(b.artist));
  return { hasEnds: true, rate: moved / known.length, byArtist };
}

/** Forward-button share per calendar year; years with under 100 plays that carry an ending are left out. */
export function forwardByYear(events: PlayEvent[]): Array<{ year: string; plays: number; rate: number }> {
  const by = new Map<string, { plays: number; fwd: number }>();
  for (const e of events) {
    if (e.reasonEnd === null) continue;
    const y = e.ts.slice(0, 4);
    const cur = by.get(y) ?? { plays: 0, fwd: 0 };
    cur.plays += 1;
    if (endedOnForward(e)) cur.fwd += 1;
    by.set(y, cur);
  }
  return [...by.entries()]
    .filter(([, v]) => v.plays >= 100)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, v]) => ({ year, plays: v.plays, rate: v.fwd / v.plays }));
}

/**
 * Years where Spotify's own skipped flag is present on 100+ plays but never true, while the same plays
 * do record forward-button endings. The flag and the endings disagree there, so the flag is not used.
 */
export function skipFlagGapYears(events: PlayEvent[]): string[] {
  const by = new Map<string, { flagged: number; flagTrue: number; fwd: number }>();
  for (const e of events) {
    if (e.skipped === null) continue;
    const y = e.ts.slice(0, 4);
    const cur = by.get(y) ?? { flagged: 0, flagTrue: 0, fwd: 0 };
    cur.flagged += 1;
    if (e.skipped) cur.flagTrue += 1;
    if (endedOnForward(e)) cur.fwd += 1;
    by.set(y, cur);
  }
  return [...by.entries()]
    .filter(([, v]) => v.flagged >= 100 && v.flagTrue === 0 && v.fwd > 0)
    .map(([y]) => y)
    .sort();
}

export interface DiscoveryStats {
  /** New artists heard for the first time, per month. */
  byMonth: Array<{ month: string; count: number }>;
  /** Artists first heard in each month, most-played first (capped). */
  byMonthArtists: Array<{ month: string; artists: string[] }>;
  totalArtists: number;
  /** Artists heard in exactly one month. */
  oneMonthWonders: number;
  /** Artists heard in at least three distinct months. */
  keepers: number;
  /** Most recent first-listens. */
  latest: Array<{ artist: string; month: string }>;
}

export function discoveries(aggs: PlayAggregate[]): DiscoveryStats {
  const firstMonth = new Map<string, string>();
  const months = new Map<string, Set<string>>();
  for (const a of aggs) {
    const cur = firstMonth.get(a.artist);
    if (!cur || a.month < cur) firstMonth.set(a.artist, a.month);
    const set = months.get(a.artist) ?? new Set<string>();
    set.add(a.month);
    months.set(a.artist, set);
  }
  const byMonthMap = new Map<string, number>();
  for (const m of firstMonth.values()) byMonthMap.set(m, (byMonthMap.get(m) ?? 0) + 1);
  const byMonth = [...byMonthMap.entries()]
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => a.month.localeCompare(b.month));
  let oneMonthWonders = 0;
  let keepers = 0;
  for (const set of months.values()) {
    if (set.size === 1) oneMonthWonders += 1;
    if (set.size >= 3) keepers += 1;
  }
  const latest = [...firstMonth.entries()]
    .map(([artist, month]) => ({ artist, month }))
    .sort((a, b) => b.month.localeCompare(a.month) || a.artist.localeCompare(b.artist))
    .slice(0, 5);
  const totalMs = new Map<string, number>();
  for (const a of aggs) totalMs.set(a.artist, (totalMs.get(a.artist) ?? 0) + a.ms);
  const byMonthArtists = [...byMonthMap.keys()].sort().map((month) => ({
    month,
    artists: [...firstMonth.entries()]
      .filter(([, m]) => m === month)
      .map(([artist]) => artist)
      .sort((a, b) => (totalMs.get(b) ?? 0) - (totalMs.get(a) ?? 0) || a.localeCompare(b))
      .slice(0, 8),
  }));
  return { byMonth, byMonthArtists, totalArtists: firstMonth.size, oneMonthWonders, keepers, latest };
}

export interface SessionStats {
  count: number;
  longestMin: number;
  activeDays: number;
}

/** Gap-based sessions: a new session starts after 30+ minutes of silence. Days are counted in `zone`. */
export function sessions(events: PlayEvent[], zone: string, gapMin = 30): SessionStats {
  const at = clockIn(zone);
  const times = events
    .map((e) => tsMs(e.ts))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);
  if (times.length === 0) return { count: 0, longestMin: 0, activeDays: 0 };
  let count = 1;
  let longest = 0;
  let sessionStart = times[0];
  let prev = times[0];
  const days = new Set<number>();
  for (const t of times) {
    days.add(at(t).day);
    if (t - prev > gapMin * 60000) {
      longest = Math.max(longest, prev - sessionStart);
      count += 1;
      sessionStart = t;
    }
    prev = t;
  }
  longest = Math.max(longest, prev - sessionStart);
  return { count, longestMin: Math.round(longest / 60000), activeDays: days.size };
}

export interface MixStats {
  shuffleShare: number | null;
  offlineShare: number | null;
  platforms: Array<{ name: string; share: number }>;
}

function platformName(raw: string): string {
  const p = raw.toLowerCase();
  if (p.includes('android')) return 'Android';
  if (p.includes('ios') || p.includes('iphone') || p.includes('ipad')) return 'iOS';
  if (p.includes('windows')) return 'Windows';
  if (p.includes('mac') || p.includes('os x')) return 'Mac';
  if (p.includes('linux')) return 'Linux';
  if (p.includes('web')) return 'Web player';
  return 'Other';
}

export function mixStats(events: PlayEvent[]): MixStats {
  const shuffled = events.filter((e) => e.shuffle !== null);
  const shuffleShare =
    shuffled.length > 0 ? shuffled.filter((e) => e.shuffle).length / shuffled.length : null;
  const off = events.filter((e) => e.offline !== null);
  const offlineShare = off.length > 0 ? off.filter((e) => e.offline).length / off.length : null;
  const byMs = new Map<string, number>();
  let total = 0;
  for (const e of events) {
    if (!e.platform) continue;
    const name = platformName(e.platform);
    byMs.set(name, (byMs.get(name) ?? 0) + e.ms);
    total += e.ms;
  }
  const platforms =
    total > 0
      ? [...byMs.entries()]
          .map(([name, ms]) => ({ name, share: ms / total }))
          .sort((a, b) => b.share - a.share || a.name.localeCompare(b.name))
      : [];
  return { shuffleShare, offlineShare, platforms };
}

const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** "2024-03-05T..." -> "March 2024" without any time zone shift. */
export function monthYearOf(ts: string): string {
  const m = Number(ts.slice(5, 7));
  return `${LONG_MONTHS[m - 1] ?? ts.slice(5, 7)} ${ts.slice(0, 4)}`;
}

const byTime = (a: PlayEvent, b: PlayEvent) => tsMs(a.ts) - tsMs(b.ts);

export interface LoopStats {
  /** Runs of the same track played back to back, `minRun` plays or more, each within `gapMin` of the last. */
  runs: number;
  longest: { count: number; artist: string; track: string; endMonth: string } | null;
  byYear: Array<{ year: string; runs: number }>;
}

export function loopStats(events: PlayEvent[], minRun = 5, gapMin = 30): LoopStats {
  const sorted = events.filter((e) => !Number.isNaN(tsMs(e.ts))).sort(byTime);
  const byYear = new Map<string, number>();
  let runs = 0;
  let longest: LoopStats['longest'] = null;
  let start = 0;
  const close = (end: number) => {
    const count = end - start;
    if (count < minRun) return;
    runs += 1;
    const first = sorted[start];
    const last = sorted[end - 1];
    const y = first.ts.slice(0, 4);
    byYear.set(y, (byYear.get(y) ?? 0) + 1);
    if (!longest || count > longest.count) {
      longest = { count, artist: first.artist, track: first.track, endMonth: monthYearOf(last.ts) };
    }
  };
  for (let i = 1; i <= sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const same =
      cur !== undefined &&
      cur.artist === prev.artist &&
      cur.track === prev.track &&
      tsMs(cur.ts) - tsMs(prev.ts) <= gapMin * 60000;
    if (!same) {
      close(i);
      start = i;
    }
  }
  // Every year of the history, so a year without a run shows as zero.
  const filled: Array<{ year: string; runs: number }> = [];
  if (runs > 0) {
    const lastYear = Number(sorted[sorted.length - 1].ts.slice(0, 4));
    for (let y = Number(sorted[0].ts.slice(0, 4)); y <= lastYear; y += 1) {
      filled.push({ year: String(y), runs: byYear.get(String(y)) ?? 0 });
    }
  }
  return { runs, longest, byYear: filled };
}

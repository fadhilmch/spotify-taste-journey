import type { Plays } from './plays';

export const DAY = 86400;
/** A spell is a run of months with at least this many hours of one artist: about an hour a week. */
export const SPELL_HOURS = 4;
export const WINDOW_HOURS = 5;
export const HANDFUL = 10;
export const TAIL_FROM = 1000;

export interface Month {
  year: number;
  /** 0 to 11. */
  month: number;
  /** First play of the month and one past its last. */
  from: number;
  to: number;
  hours: number;
  /** Artist with the most time, -1 in an empty month. */
  top: number;
}

export interface Quarter {
  year: number;
  quarter: number;
  startSec: number;
  endSec: number;
  plays: number;
  /** UTC hour at which the quietest window starts. */
  quiet: number;
  quietPlays: number;
}

export interface Spell {
  from: number;
  to: number;
  peak: number;
  hours: number;
}

export interface Facts {
  plays: Plays;
  months: Month[];
  /** Month index of every play. */
  monthOf: Uint8Array;
  artistPlays: Uint32Array;
  artistHours: Float64Array;
  /** 0 for an artist's first play, 1 for the next, and so on. */
  nthOfArtist: Uint32Array;
  hours: number;
  /** Whole calendar quarters only; the first and last are cut short by the data. */
  quarters: Quarter[];
}

const HOUR_MS = 3_600_000;
const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / 1000;
export const hourOf = (sec: number) => Math.floor((sec % DAY) / 3600);

export function computeFacts(plays: Plays): Facts {
  const { count, sec, ms, artist, artists } = plays;
  const first = new Date(sec[0] * 1000);
  const monthOf = new Uint8Array(count);
  const months: Month[] = [];
  const artistPlays = new Uint32Array(artists.length);
  const artistMs = new Float64Array(artists.length);
  const nthOfArtist = new Uint32Array(count);

  let i = 0;
  for (let k = first.getUTCFullYear() * 12 + first.getUTCMonth(); i < count; k++) {
    const year = Math.floor(k / 12);
    const month = k % 12;
    const end = monthStart(year, month + 1);
    const from = i;
    const byArtist = new Map<number, number>();
    let total = 0;
    for (; i < count && sec[i] < end; i++) {
      const a = artist[i];
      monthOf[i] = months.length;
      nthOfArtist[i] = artistPlays[a]++;
      artistMs[a] += ms[i];
      total += ms[i];
      byArtist.set(a, (byArtist.get(a) ?? 0) + ms[i]);
    }
    let top = -1;
    for (const [a, v] of byArtist) if (top < 0 || v > byArtist.get(top)!) top = a;
    months.push({ year, month, from, to: i, hours: total / HOUR_MS, top });
  }

  const artistHours = artistMs.map((v) => v / HOUR_MS);
  return {
    plays,
    months,
    monthOf,
    artistPlays,
    artistHours,
    nthOfArtist,
    hours: artistHours.reduce((a, b) => a + b, 0),
    quarters: quietQuarters(plays, months),
  };
}

function quietQuarters({ sec, count }: Plays, months: Month[]): Quarter[] {
  const out: Quarter[] = [];
  for (let m = 0; m + 2 < months.length; m++) {
    const { year, month } = months[m];
    const startSec = monthStart(year, month);
    const endSec = monthStart(year, month + 3);
    if (month % 3 !== 0 || startSec < sec[0] || endSec > sec[count - 1]) continue;
    const byHour = new Array<number>(24).fill(0);
    for (let i = months[m].from; i < months[m + 2].to; i++) byHour[hourOf(sec[i])]++;
    const { start, sum } = quietWindow(byHour);
    out.push({
      year,
      quarter: month / 3 + 1,
      startSec,
      endSec,
      plays: months[m + 2].to - months[m].from,
      quiet: start,
      quietPlays: sum,
    });
  }
  return out;
}

/** The five consecutive hours (wrapping past midnight) with the fewest plays; the earliest start wins a tie. */
export function quietWindow(byHour: number[]): { start: number; sum: number } {
  let best = { start: 0, sum: Infinity };
  for (let start = 0; start < 24; start++) {
    let sum = 0;
    for (let j = 0; j < WINDOW_HOURS; j++) sum += byHour[(start + j) % 24];
    if (sum < best.sum) best = { start, sum };
  }
  return best;
}

/** Longest run of quarters whose windows all start within `spread` hours of each other on the clock. */
export function steadiestRun(quarters: Quarter[], spread = 3) {
  let best = { from: 0, to: 0, early: quarters[0].quiet, late: quarters[0].quiet };
  for (let from = 0; from < quarters.length; from++) {
    let lo = 0;
    let hi = 0;
    for (let to = from; to < quarters.length; to++) {
      const d = ((quarters[to].quiet - quarters[from].quiet + 36) % 24) - 12;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
      if (hi - lo > spread) break;
      if (to - from > best.to - best.from) {
        const at = (x: number) => (quarters[from].quiet + x + 24) % 24;
        best = { from, to, early: at(lo), late: at(hi) };
      }
    }
  }
  return best;
}

/** The shortest stretch of the clock that holds all these hours. */
export function clockSpan(hours: number[]): { early: number; late: number } {
  const reach = (from: number) => Math.max(...hours.map((h) => (h - from + 24) % 24));
  const early = hours.reduce((best, h) => (reach(h) < reach(best) ? h : best));
  return { early, late: (early + reach(early)) % 24 };
}

/** Index of the largest value. */
export const argMax = <T>(xs: T[], value: (x: T) => number) =>
  xs.reduce((best, x, i) => (value(x) > value(xs[best]) ? i : best), 0);

export const playsIn = (m: Month) => m.to - m.from;

/** Hours of one artist per month. */
export function artistMonths({ plays, months, monthOf }: Facts, a: number): number[] {
  const out = new Array<number>(months.length).fill(0);
  for (let i = 0; i < plays.count; i++) if (plays.artist[i] === a) out[monthOf[i]] += plays.ms[i] / HOUR_MS;
  return out;
}

/** An artist's spells, most hours first. */
export function spells(f: Facts, a: number): Spell[] {
  const byMonth = artistMonths(f, a);
  const out: Spell[] = [];
  for (let from = 0; from < byMonth.length; from++) {
    if (byMonth[from] < SPELL_HOURS) continue;
    let to = from;
    while (byMonth[to + 1] >= SPELL_HOURS) to++;
    const run = byMonth.slice(from, to + 1);
    out.push({ from, to, peak: from + argMax(run, (h) => h), hours: run.reduce((x, y) => x + y, 0) });
    from = to;
  }
  return out.sort((x, y) => y.hours - x.hours);
}

export function tail(f: Facts) {
  const share = (from: number, to: number) => {
    let h = 0;
    for (let a = from; a < to; a++) h += f.artistHours[a];
    return h / f.hours;
  };
  const n = f.artistHours.length;
  let half = 0;
  for (let h = 0; h < f.hours / 2; half++) h += f.artistHours[half];
  return {
    handfulShare: share(0, HANDFUL),
    middleShare: share(HANDFUL, TAIL_FROM),
    tailShare: share(TAIL_FROM, n),
    tailArtists: n - TAIL_FROM,
    /** How many of the top artists make up half of all hours. */
    half,
    once: f.artistPlays.filter((p) => p === 1).length,
  };
}

export interface Year {
  year: number;
  hours: number;
  plays: number;
}

/** Years covered from 1 January to 31 December. Partial years are never compared with these. */
export function fullYears({ plays, months }: Facts): Year[] {
  const last = plays.sec[plays.count - 1];
  const years = [...new Set(months.map((m) => m.year))];
  return years
    .filter((y) => monthStart(y, 0) >= plays.sec[0] && monthStart(y + 1, 0) <= last)
    .map((year) => {
      const ms = months.filter((m) => m.year === year);
      return {
        year,
        hours: ms.reduce((s, m) => s + m.hours, 0),
        plays: ms.reduce((s, m) => s + playsIn(m), 0),
      };
    });
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Artists whose name contains the text, names starting with it first, then by hours. */
export function searchArtists(artists: string[], text: string, limit = 7): number[] {
  const q = fold(text.trim());
  if (!q) return [];
  const starts: number[] = [];
  const contains: number[] = [];
  for (let a = 0; a < artists.length && starts.length < limit; a++) {
    const at = fold(artists[a]).indexOf(q);
    if (at === 0) starts.push(a);
    else if (at > 0 && contains.length < limit) contains.push(a);
  }
  return [...starts, ...contains].slice(0, limit);
}

const MONTHS = 'January February March April May June July August September October November December'.split(
  ' ',
);
export const monthName = (m: Pick<Month, 'year' | 'month'>) => `${MONTHS[m.month]} ${m.year}`;
export const shortMonth = (m: Pick<Month, 'year' | 'month'>) => `${MONTHS[m.month].slice(0, 3)} ${m.year}`;
/** "June to October 2018", or "October 2019 to March 2020", or one month. */
export const monthRange = (a: Month, b: Month, name = monthName) => {
  if (a === b) return name(a);
  return `${a.year === b.year ? name(a).slice(0, -5) : name(a)} to ${name(b)}`;
};
export const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;
export const duration = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};
export const moment = (sec: number) => {
  const d = new Date(sec * 1000);
  return `${d.getUTCDate()} ${shortMonth({ year: d.getUTCFullYear(), month: d.getUTCMonth() })}, ${d.toISOString().slice(11, 16)} UTC`;
};

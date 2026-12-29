import { END, type Plays } from './plays';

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
  /** Hour at which the quietest window starts. */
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
  monthOf: Uint16Array;
  artistPlays: Uint32Array;
  artistHours: Float64Array;
  /** Each artist's first and last play. */
  firstPlay: Uint32Array;
  lastPlay: Uint32Array;
  hours: number;
  /** Whole calendar quarters only; the first and last are cut short by the data. */
  quarters: Quarter[];
}

const HOUR_MS = 3_600_000;
const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / 1000;
export const hourOf = (local: number) => Math.floor((local % DAY) / 3600);

export function computeFacts(plays: Plays): Facts {
  const { count, local, ms, artist, artists } = plays;
  const first = new Date(local[0] * 1000);
  const monthOf = new Uint16Array(count);
  const months: Month[] = [];
  const artistPlays = new Uint32Array(artists.length);
  const artistMs = new Float64Array(artists.length);
  const firstPlay = new Uint32Array(artists.length);
  const lastPlay = new Uint32Array(artists.length);

  let i = 0;
  for (let k = first.getUTCFullYear() * 12 + first.getUTCMonth(); i < count; k++) {
    const year = Math.floor(k / 12);
    const month = k % 12;
    const end = monthStart(year, month + 1);
    const from = i;
    const byArtist = new Map<number, number>();
    let total = 0;
    for (; i < count && local[i] < end; i++) {
      const a = artist[i];
      monthOf[i] = months.length;
      if (artistPlays[a]++ === 0) firstPlay[a] = i;
      lastPlay[a] = i;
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
    firstPlay,
    lastPlay,
    hours: artistHours.reduce((a, b) => a + b, 0),
    quarters: quietQuarters(plays, months),
  };
}

function quietQuarters({ local, count }: Plays, months: Month[]): Quarter[] {
  const out: Quarter[] = [];
  for (let m = 0; m + 2 < months.length; m++) {
    const { year, month } = months[m];
    const startSec = monthStart(year, month);
    const endSec = monthStart(year, month + 3);
    if (month % 3 !== 0 || startSec < local[0] || endSec > local[count - 1]) continue;
    const byHour = new Array<number>(24).fill(0);
    for (let i = months[m].from; i < months[m + 2].to; i++) byHour[hourOf(local[i])]++;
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
export const spells = (f: Facts, a: number) => spellsIn(artistMonths(f, a));

export function spellsIn(byMonth: ArrayLike<number>): Spell[] {
  const out: Spell[] = [];
  for (let from = 0; from < byMonth.length; from++) {
    if (byMonth[from] < SPELL_HOURS) continue;
    let to = from;
    while (byMonth[to + 1] >= SPELL_HOURS) to++;
    const run = Array.from({ length: to + 1 - from }, (_, k) => byMonth[from + k]);
    out.push({ from, to, peak: from + argMax(run, (h) => h), hours: run.reduce((x, y) => x + y, 0) });
    from = to;
  }
  return out.sort((x, y) => y.hours - x.hours);
}

export interface Block {
  /** Artists from this rank up to, not including, `to`; ranks start at 0. */
  from: number;
  to: number;
  /** Share of all hours. */
  share: number;
}

/** The top ten, the next few hundred, and everyone after. A small library has fewer blocks. */
export function artistBlocks(f: Facts): Block[] {
  const n = f.artistHours.length;
  const edges = [0, HANDFUL, TAIL_FROM].filter((e) => e < n);
  return edges.map((from, k) => {
    const to = edges[k + 1] ?? n;
    return { from, to, share: f.artistHours.slice(from, to).reduce((a, b) => a + b, 0) / f.hours };
  });
}

/** How many of the top artists make up half of all hours. */
export function artistsInHalf(f: Facts): number {
  let half = 0;
  for (let h = 0; h < f.hours / 2; half++) h += f.artistHours[half];
  return half;
}

export interface Year {
  year: number;
  hours: number;
  plays: number;
}

/** Years covered from 1 January to 31 December. Partial years are never compared with these. */
export function fullYears({ plays, months }: Facts): Year[] {
  const last = plays.local[plays.count - 1];
  const years = [...new Set(months.map((m) => m.year))];
  return years
    .filter((y) => monthStart(y, 0) >= plays.local[0] && monthStart(y + 1, 0) <= last)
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
export const share = (x: number) => (x > 0 && x < 0.01 ? 'under 1%' : pct(x));
export const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
/** Whole hours, or minutes below one hour. */
export const hoursText = (h: number) =>
  h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${num(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}`;
/** Every ranked list uses hours, so two figures in one list always share a unit. */
export function fmtHours(min: number): string {
  if (min === 0) return '0 h';
  const h = min / 60;
  if (h < 0.05) return '<0.1 h';
  return `${h < 100 ? h.toFixed(1) : num(h)} h`;
}
export const duration = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};
/** "3 Mar 2019, 21:05": what the clock showed. */
export const moment = (local: number) =>
  `${dayText(local)}, ${new Date(local * 1000).toISOString().slice(11, 16)}`;
export const dayText = (local: number) => {
  const d = new Date(local * 1000);
  return `${d.getUTCDate()} ${shortMonth({ year: d.getUTCFullYear(), month: d.getUTCMonth() })}`;
};

/* ---------- What each play is, for colouring dots ---------- */

/** An artist counts as new for this many days after the first play, and as back after a break of a year. */
export const NEW_DAYS = 30;
export const AWAY_DAYS = 365;
export const KNOWN = { known: 0, fresh: 1, back: 2 } as const;

/** For every play: is the artist new, back after a year or more away, or already known? */
export function acquaintance({ plays: { count, sec, artist, artists } }: Facts): Uint8Array {
  const out = new Uint8Array(count);
  const last = new Float64Array(artists.length).fill(-1);
  const since = new Float64Array(artists.length);
  const state = new Uint8Array(artists.length);
  for (let i = 0; i < count; i++) {
    const a = artist[i];
    const t = sec[i];
    if (last[a] < 0) [state[a], since[a]] = [KNOWN.fresh, t];
    else if (t - last[a] >= AWAY_DAYS * DAY) [state[a], since[a]] = [KNOWN.back, t];
    else if (t - since[a] > NEW_DAYS * DAY) state[a] = KNOWN.known;
    last[a] = t;
    out[i] = state[a];
  }
  return out;
}

/** Plays that ended on the forward button, out of the plays that record an ending. */
export function forwardShare({ plays: { end, count } }: Facts, from = 0, to = count) {
  let known = 0;
  let forward = 0;
  for (let i = from; i < to; i++) {
    if (end[i] !== END.unknown) known++;
    if (end[i] === END.forward) forward++;
  }
  return { known, share: known ? forward / known : 0 };
}

/** Monday is 0. 1 January 1970 was a Thursday. */
export const weekdayOf = (local: number) => (Math.floor(local / DAY) + 3) % 7;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

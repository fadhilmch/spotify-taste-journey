import { DAY, dayText, type Facts } from '../dots/facts';

/** A session ends when nothing plays for this long. */
export const SESSION_GAP = 30 * 60;

export interface Day {
  /** Days since the epoch, on the clock of the chosen zone. */
  day: number;
  /** First play of the day and one past its last. */
  from: number;
  to: number;
  ms: number;
}

/** Every day with a play. A play belongs to the day it ended on. */
export function listDays({ plays: { count, local, ms } }: Facts): Day[] {
  const out: Day[] = [];
  for (let i = 0; i < count; i++) {
    const day = Math.floor(local[i] / DAY);
    let d = out[out.length - 1];
    // When the clocks go back at midnight, a play can seem to fall on the day before; it stays with its neighbours.
    if (!d || day > d.day) out.push((d = { day, from: i, to: i, ms: 0 }));
    d.to = i + 1;
    d.ms += ms[i];
  }
  return out;
}

export interface Piece {
  play: number;
  /** Seconds since midnight. */
  start: number;
  end: number;
}
export interface DayThread {
  /** One list per session, oldest first. */
  sessions: Piece[][];
}

/** The plays of one day on the clock. Export times mark the end of a play; its start is worked out from the time played. */
export function dayThread({ plays: { sec, local, ms } }: Facts, { day, from, to }: Day): DayThread {
  const sessions: Piece[][] = [];
  let before = 0;
  for (let i = from; i < to; i++) {
    const end = Math.max(before, Math.min(DAY, local[i] - day * DAY));
    // Rounded export times can make two plays overlap a little; the later one gives way.
    const start = Math.max(before, Math.min(end, end - ms[i] / 1000));
    const piece = { play: i, start, end };
    const last = sessions[sessions.length - 1];
    // The gap is real time, so a clock change neither splits a session nor joins two.
    if (last && sec[i] - ms[i] / 1000 - sec[i - 1] < SESSION_GAP) last.push(piece);
    else sessions.push([piece]);
    before = end;
  }
  return { sessions };
}

export interface Notable {
  what: string;
  day: Day;
}

/** Days worth opening first, each a plain superlative. */
export function notableDays(f: Facts, days: Day[]): Notable[] {
  const { artist, track, tracks } = f.plays;
  const best = { hours: days[0], plays: days[0], fresh: days[0], one: days[0] };
  const top = { fresh: 0, one: 0 };
  // Nearly every artist is new while a history begins, so the first 90 days do not count.
  const settled = days[0].day + 90;
  for (const d of days) {
    if (d.ms > best.hours.ms) best.hours = d;
    if (d.to - d.from > best.plays.to - best.plays.from) best.plays = d;
    let fresh = 0;
    const by = new Map<number, number>();
    for (let i = d.from; i < d.to; i++) {
      if (f.firstPlay[artist[i]] === i) fresh++;
      by.set(track[i], (by.get(track[i]) ?? 0) + 1);
    }
    const one = Math.max(...by.values());
    if (d.day >= settled && fresh > top.fresh) [top.fresh, best.fresh] = [fresh, d];
    if (one > top.one) [top.one, best.one] = [one, d];
  }
  const out: Notable[] = [
    { what: 'Most hours', day: best.hours },
    { what: 'Most plays', day: best.plays },
  ];
  if (top.fresh >= 3) out.push({ what: 'Most new artists', day: best.fresh });
  if (top.one >= 5 && tracks.length) out.push({ what: 'One track most often', day: best.one });
  return out.filter((n, k) => out.findIndex((o) => o.day === n.day) === k);
}

/** "2019-03-04" for a date field, and back. */
export const isoDay = (day: number) => new Date(day * DAY * 1000).toISOString().slice(0, 10);
export const dayFromIso = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 1000 / DAY);
export const dayLabel = (day: number) => dayText(day * DAY);

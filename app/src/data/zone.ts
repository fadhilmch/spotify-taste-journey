/**
 * Export times are UTC and carry no time zone. Everything that depends on the clock (hour, weekday,
 * day) is read in one zone the user can change; it says nothing about where they were.
 */

export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** Every zone the browser knows, plus UTC and the current one, sorted. */
export function zoneList(current: string): string[] {
  return [...new Set(['UTC', current, ...Intl.supportedValuesOf('timeZone')])].sort();
}

/** Milliseconds since the epoch. Legacy stamps ("2019-03-04T21:05") are UTC too but do not say so. */
export function tsMs(ts: string): number {
  return Date.parse(/[Zz]$|[+-]\d\d:?\d\d$/.test(ts) ? ts : `${ts}Z`);
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface ClockTime {
  /** 0-23 */
  hour: number;
  /** 0 = Monday */
  weekday: number;
  /** Days since the epoch, on the zone's calendar. */
  day: number;
}

/** Reads clock times in `zone`. Offsets are looked up once per UTC day, so 100k+ plays stay fast. */
export function clockIn(zone: string): (utcMs: number) => ClockTime {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const offsetAt = (ms: number): number => {
    const p: Record<string, number> = {};
    for (const { type, value } of fmt.formatToParts(ms)) p[type] = Number(value);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  };
  const atMidnight = new Map<number, number>();
  const midnightOffset = (day: number): number => {
    let o = atMidnight.get(day);
    if (o === undefined) atMidnight.set(day, (o = offsetAt(day * DAY)));
    return o;
  };
  return (utcMs) => {
    const utcDay = Math.floor(utcMs / DAY);
    const start = midnightOffset(utcDay);
    // The clocks changed during this UTC day: ask for the exact moment.
    const local = utcMs + (start === midnightOffset(utcDay + 1) ? start : offsetAt(utcMs));
    const day = Math.floor(local / DAY);
    // 1 Jan 1970 was a Thursday.
    return { hour: Math.floor((local - day * DAY) / HOUR), weekday: (((day + 3) % 7) + 7) % 7, day };
  };
}

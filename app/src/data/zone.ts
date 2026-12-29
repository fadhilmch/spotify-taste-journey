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

const DAY = 86_400_000;

/**
 * Turns a UTC moment into what a clock in `zone` showed, as milliseconds that can be read like UTC.
 * Offsets are looked up once per UTC day, so 100k+ plays stay fast.
 */
export function localIn(zone: string): (utcMs: number) => number {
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
    const day = Math.floor(utcMs / DAY);
    const start = midnightOffset(day);
    // The clocks changed during this UTC day: ask for the exact moment.
    return utcMs + (start === midnightOffset(day + 1) ? start : offsetAt(utcMs));
  };
}

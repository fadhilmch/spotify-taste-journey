import { describe, expect, it } from 'vitest';
import { localIn, tsMs, zoneList } from '../data/zone';

/** What a clock in the zone showed, as an ISO stamp without a zone. */
const shown = (zone: string, utc: string) =>
  new Date(localIn(zone)(Date.parse(utc))).toISOString().slice(0, 16);

describe('localIn', () => {
  it('reads the clock in the zone', () => {
    const t = '2025-03-10T20:30:00Z';
    expect(shown('UTC', t)).toBe('2025-03-10T20:30');
    expect(shown('Asia/Tokyo', t)).toBe('2025-03-11T05:30');
    expect(shown('Asia/Kolkata', t)).toBe('2025-03-11T02:00'); // half-hour offset
    expect(shown('America/New_York', t)).toBe('2025-03-10T16:30');
  });
  it('is exact on the day the clocks change', () => {
    // Summer time starts on 30 March 2025 at 01:00 UTC and ends on 26 October.
    expect(shown('Europe/Berlin', '2025-03-30T00:59:00Z')).toBe('2025-03-30T01:59');
    expect(shown('Europe/Berlin', '2025-03-30T01:00:00Z')).toBe('2025-03-30T03:00');
    expect(shown('Europe/Berlin', '2025-10-26T00:59:00Z')).toBe('2025-10-26T02:59');
    expect(shown('Europe/Berlin', '2025-10-26T01:00:00Z')).toBe('2025-10-26T02:00');
  });
});

describe('tsMs', () => {
  it('reads legacy stamps without a zone as UTC', () => {
    expect(tsMs('2019-03-04T21:05')).toBe(Date.parse('2019-03-04T21:05:00Z'));
    expect(tsMs('2019-03-04T21:05:00Z')).toBe(Date.parse('2019-03-04T21:05:00Z'));
  });
});

describe('zoneList', () => {
  it('always holds UTC and the current zone, once each', () => {
    const list = zoneList('Europe/Berlin');
    expect(list.filter((z) => z === 'UTC')).toHaveLength(1);
    expect(list.filter((z) => z === 'Europe/Berlin')).toHaveLength(1);
  });
});

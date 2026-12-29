import { describe, expect, it } from 'vitest';
import { clockIn, tsMs, zoneList } from '../data/zone';

describe('clockIn', () => {
  it('reads hour and weekday in the zone', () => {
    const t = Date.parse('2025-03-10T20:30:00Z'); // Monday
    expect(clockIn('UTC')(t)).toMatchObject({ hour: 20, weekday: 0 });
    expect(clockIn('Asia/Tokyo')(t)).toMatchObject({ hour: 5, weekday: 1 });
    expect(clockIn('Asia/Kolkata')(t).hour).toBe(2); // half-hour offset
    expect(clockIn('America/New_York')(t).hour).toBe(16);
  });
  it('is exact on the day the clocks change', () => {
    const at = clockIn('Europe/Berlin'); // summer time starts 30 March 2025 at 01:00 UTC
    expect(at(Date.parse('2025-03-30T00:59:00Z')).hour).toBe(1);
    expect(at(Date.parse('2025-03-30T01:00:00Z')).hour).toBe(3);
    expect(at(Date.parse('2025-10-26T00:59:00Z')).hour).toBe(2);
    expect(at(Date.parse('2025-10-26T01:00:00Z')).hour).toBe(2);
  });
  it('gives plays either side of local midnight different days', () => {
    const at = clockIn('Asia/Jakarta');
    const before = at(Date.parse('2025-03-10T16:59:00Z'));
    const after = at(Date.parse('2025-03-10T17:00:00Z'));
    expect([before.hour, after.hour]).toEqual([23, 0]);
    expect(after.day - before.day).toBe(1);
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

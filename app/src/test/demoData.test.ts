import { DEMO_GENRES, buildDemoEvents } from '../data/demoData';
import { listDays } from '../data/days';
import { factsOf } from './histories';

describe('demo history', () => {
  const events = buildDemoEvents();
  const f = factsOf(events);

  it('runs from March 2012 to November 2022 without an empty month', () => {
    expect(f.months).toHaveLength(129);
    expect(f.months[0]).toMatchObject({ year: 2012, month: 2 });
    expect(f.months.every((m) => m.to > m.from)).toBe(true);
    // Real month lengths, so the date field has no gaps at the end of each month.
    expect(listDays(f).some(({ day }) => new Date(day * 86_400_000).getUTCDate() === 31)).toBe(true);
  });

  it('is the same for everyone, with invented artists and origins', () => {
    expect(buildDemoEvents()).toEqual(events);
    expect(events.length).toBeGreaterThan(40_000);
    expect(f.plays.artists.length).toBeGreaterThanOrEqual(90);
    expect(new Set(Object.values(DEMO_GENRES).map((g) => g.origin?.country)).size).toBeGreaterThanOrEqual(8);
  });

  it('never plays two songs at once', () => {
    const { sec, ms, count } = f.plays;
    let overlaps = 0;
    for (let i = 1; i < count; i++) if (sec[i] - ms[i] / 1000 < sec[i - 1] - 2) overlaps++;
    expect(overlaps).toBe(0);
  });
});

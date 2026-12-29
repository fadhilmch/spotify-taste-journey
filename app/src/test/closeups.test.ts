import { dayFromIso, dayThread, isoDay, listDays, notableDays } from '../data/days';
import { genreMix } from '../data/genreMix';
import { placesOf, ranking } from '../data/ranks';
import { repeats } from '../data/repeats';
import { EDGES, event, factsOf, history } from './histories';

describe.each(EDGES)('close-ups of %s', (_, events) => {
  const f = factsOf(events);
  it('ranks, days, repeats and genres hold together', () => {
    const { columns } = ranking(f, 8);
    expect(columns.length).toBeGreaterThan(0);
    for (const c of columns)
      c.ranks.forEach((r, k) => {
        expect(r.rank).toBe(k + 1);
        if (k) expect(r.hours).toBeLessThanOrEqual(c.ranks[k - 1].hours);
      });

    const days = listDays(f);
    expect(days.reduce((s, d) => s + d.to - d.from, 0)).toBe(f.plays.count);
    for (const { day } of notableDays(f, days)) {
      const pieces = dayThread(f, day).sessions.flat();
      expect(pieces).toHaveLength(day.to - day.from);
      pieces.forEach((p, i) => {
        expect(p.start).toBeGreaterThanOrEqual(i ? pieces[i - 1].end : 0);
        expect(p.end).toBeGreaterThanOrEqual(p.start);
        expect(p.end).toBeLessThanOrEqual(86_400);
      });
    }

    for (const r of repeats(f)) {
      expect(r.count).toBeLessThanOrEqual(r.plays.length);
      const day = (i: number) => Math.floor(f.plays.local[i] / 86_400);
      // The count is what the view highlights: every play of those seven calendar days.
      const inWeek = r.plays.filter((i) => day(i) >= day(r.from) && day(i) < day(r.from) + 7);
      expect(r.count).toBe(inWeek.length);
    }

    const { rows, steps } = genreMix(f, (a) => (a.endsWith('0') ? 'Rock' : null));
    steps.forEach((_, s) => {
      const sum = rows.reduce((t, r) => t + r.shares[s], 0);
      expect(sum === 0 || Math.abs(sum - 1) < 1e-9).toBe(true);
    });
  });
});

describe('ranking', () => {
  it('ranks years, or shorter periods when there are few, and names partial ones', () => {
    const long = ranking(factsOf(history({ plays: 3000, days: 1100, start: '2019-05-10' })), 5);
    expect(long.unit).toBe('year');
    expect(long.columns.map((c) => [c.label, c.part])).toEqual([
      ['2019', 'from May'],
      ['2020', null],
      ['2021', null],
      ['2022', 'to May'],
    ]);
    expect(ranking(factsOf(history({ plays: 900, days: 260 })), 5).unit).toBe('quarter');
    expect(ranking(factsOf(history({ plays: 90, days: 40 })), 5).unit).toBe('month');
  });

  it('follows one artist through the columns', () => {
    const f = factsOf([
      event('2020-01-01T10:00:00Z', 'A', 'a', 300_000),
      event('2021-01-01T10:00:00Z', 'B', 'b', 200_000),
      event('2021-01-02T10:00:00Z', 'A', 'a', 100_000),
      event('2022-01-02T10:00:00Z', 'B', 'b', 100_000),
    ]);
    const a = f.plays.artists.indexOf('A');
    expect(placesOf(ranking(f, 3), a).map((p) => [p.label, p.rank])).toEqual([
      ['2020', 1],
      ['2021', 2],
    ]);
  });
});

describe('a single day', () => {
  it('works out starts from the time played and splits sessions at 30 minutes', () => {
    const f = factsOf([
      event('2024-05-01T10:10:00Z', 'A', 'a', 600_000),
      event('2024-05-01T10:14:00Z', 'A', 'b', 300_000), // overlaps by a minute
      event('2024-05-01T10:50:00Z', 'A', 'c', 300_000), // 31 minutes after the last end
      event('2024-05-02T00:02:00Z', 'A', 'd', 300_000), // belongs to the day it ended on
    ]);
    const [first, second] = listDays(f);
    const { sessions } = dayThread(f, first);
    expect(sessions.map((s) => s.length)).toEqual([2, 1]);
    expect(sessions[0].map((p) => [p.start / 60, p.end / 60])).toEqual([
      [600, 610],
      [610, 614],
    ]);
    expect(dayThread(f, second).sessions[0][0]).toMatchObject({ start: 0, end: 120 });
    expect(isoDay(first.day)).toBe('2024-05-01');
    expect(dayFromIso('2024-05-01')).toBe(first.day);
  });
});

describe('a day when the clocks change', () => {
  it('splits sessions by real time', () => {
    // Stockholm, 29 March 2020: 01:59 is followed by 03:00.
    const spring = factsOf(
      [
        event('2020-03-29T00:55:00Z', 'A', 'a', 300_000),
        event('2020-03-29T01:10:00Z', 'A', 'b', 300_000), // 10 minutes later, 70 on the clock
      ],
      'Europe/Stockholm',
    );
    expect(dayThread(spring, listDays(spring)[0]).sessions).toHaveLength(1);
    // 25 October 2020: 02:59 is followed by 02:00.
    const autumn = factsOf(
      [
        event('2020-10-25T00:50:00Z', 'A', 'a', 300_000),
        event('2020-10-25T01:55:00Z', 'A', 'b', 300_000), // an hour later, 5 minutes on the clock
      ],
      'Europe/Stockholm',
    );
    expect(dayThread(autumn, listDays(autumn)[0]).sessions).toHaveLength(2);
  });
});

describe('repeats', () => {
  it('counts calendar days, not 168 hours', () => {
    // Late on day 1 to early on day 8: under 168 hours, but eight dates.
    const at = ['01T23:00', '03T10:00', '04T10:00', '05T10:00', '08T01:00'].map((t) =>
      event(`2024-03-${t}:00Z`, 'A', 'Loop'),
    );
    expect(repeats(factsOf(at), 2)[0]).toMatchObject({ count: 4, from: 0, to: 3 });
  });

  it('finds the busiest seven days of a track', () => {
    const plays = [1, 2, 9, 10, 11, 12, 13, 14, 15, 30].map((d) =>
      event(`2024-03-${String(d).padStart(2, '0')}T10:00:00Z`, 'A', 'Loop'),
    );
    const [r] = repeats(factsOf(plays));
    expect([r.count, r.from, r.to]).toEqual([7, 2, 8]);
    expect(repeats(factsOf(plays), 8)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { artistFacts } from '../data/artistFacts';
import { buildHabitBeats, buildReturnedBeat } from '../data/habits';
import type { PlayAggregate, PlayEvent } from '../data/types';

const ev = (ts: string, minutes: number): PlayEvent => ({
  ts,
  artist: 'A',
  track: 't',
  ms: minutes * 60_000,
  skipped: null,
  reasonEnd: null,
  reasonStart: null,
  album: null,
  shuffle: null,
  offline: null,
  platform: null,
});

describe('buildHabitBeats', () => {
  const at = (day: number, hour: number) =>
    `2026-03-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`;
  const aggs: PlayAggregate[] = [{ month: '2026-03', artist: 'A', track: 't', ms: 1 }];

  it('returns nothing without events', () => {
    expect(buildHabitBeats([], [], 'UTC')).toEqual([]);
  });
  it('adds new names when aggregates are given, but no skips without endings', () => {
    const events = [ev(at(2, 21), 10), ev(at(2, 21), 10), ev(at(5, 9), 10)];
    expect(buildHabitBeats(events, [], 'UTC').map((b) => b.id)).not.toContain('habit-new');
    const ids = buildHabitBeats(events, aggs, 'UTC').map((b) => b.id);
    expect(ids).toContain('habit-new');
    expect(ids).not.toContain('habit-skips');
  });
  it('adds a forward-button chapter by hour when only one year is covered', () => {
    const events = Array.from({ length: 30 }, (_, i) => ({
      ...ev(at(2, 21), 1),
      reasonEnd: i < 15 ? 'fwdbtn' : 'trackdone',
    }));
    const b = buildHabitBeats(events, [], 'UTC').find((x) => x.id === 'habit-skips')!;
    expect(b.big).toBe('50%');
    expect(b.values[21]).toBe(50);
    expect(b.caption).toContain('hours of the day in UTC');
    // The bars follow the chosen zone: 21:00 UTC is 04:00 the next day in Jakarta.
    expect(buildHabitBeats(events, [], 'Asia/Jakarta').find((x) => x.id === 'habit-skips')!.values[4]).toBe(
      50,
    );
  });
  it('tells the forward-button story by year and explains an unreliable skipped flag', () => {
    const mk = (y: string, n: number, fwd: number, flagged: boolean) =>
      Array.from({ length: n }, (_, i) => ({
        ...ev(at(2, 21), 1),
        ts: `${y}-05-02T21:00:00Z`,
        reasonEnd: i < fwd ? 'fwdbtn' : 'trackdone',
        skipped: flagged ? i < fwd : false,
      }));
    const events = [...mk('2019', 200, 20, false), ...mk('2024', 200, 100, true)];
    const b = buildHabitBeats(events, [], 'UTC').find((x) => x.id === 'habit-skips')!;
    expect(b.title).toBe('When you press forward');
    expect(b.values).toEqual([10, 50]);
    expect(b.labels).toEqual(['19', '24']);
    expect(b.caption).toContain('10% in 2019 to 50% in 2024');
    expect(b.caption).toContain('skipped flag reads zero for 2019 in this file');
  });
});

describe('artistFacts', () => {
  const aggs: PlayAggregate[] = [
    { month: '2019-01', artist: 'X', track: 'a', ms: 600_000 },
    { month: '2019-02', artist: 'X', track: 'b', ms: 1_200_000 },
    { month: '2020-05', artist: 'X', track: 'a', ms: 600_000 },
    { month: '2020-05', artist: 'Y', track: 'c', ms: 60_000 },
  ];
  it('counts minutes, first and last month and the peak year', () => {
    const f = artistFacts(aggs, 'X')!;
    expect(f).toMatchObject({ minutes: 40, firstMonth: '2019-01', lastMonth: '2020-05', peakYear: '2019' });
    expect(f.peakYearMinutes).toBe(30);
    expect(f.ledYears).toEqual(['2019', '2020']);
    expect(f.monthly.map((m) => m.month)).toEqual(['2019-01', '2019-02', '2020-05']);
  });
  it('returns null for an unknown artist', () => {
    expect(artistFacts(aggs, 'Nobody')).toBeNull();
  });
});

describe('buildReturnedBeat', () => {
  const mk = (month: string, artist: string, minutes: number): PlayAggregate => ({
    month,
    artist,
    track: 't',
    ms: minutes * 60_000,
  });
  it('is null when nobody has gone quiet', () => {
    expect(buildReturnedBeat([mk('2025-01', 'A', 500), mk('2026-01', 'A', 500)])).toBeNull();
  });
  it('counts a heavily played artist that went quiet for a year or more', () => {
    const aggs = [mk('2019-03', 'Old', 300), mk('2019-04', 'Old', 300), mk('2026-01', 'New', 600)];
    const b = buildReturnedBeat(aggs)!;
    expect(b.kind).toBe('returned');
    expect(b.big).toBe('1');
    expect(b.caption).toContain('Old (peak 2019)');
    expect(b.gone![0]).toMatchObject({ artist: 'Old', lastMonth: '2019-04', total: 600 });
    // One value per month of the whole history, so the rows share a time axis.
    expect(b.gone![0].minutes).toHaveLength(83);
    expect(b.gone![0].minutes.slice(0, 3)).toEqual([300, 300, 0]);
  });
});

describe('forward-button story arc', () => {
  it('names the peak year when it is neither the first nor the last', () => {
    const mk = (y: string, fwd: number) =>
      Array.from({ length: 200 }, (_, i) => ({
        ...ev('2020-01-01T21:00:00Z', 1),
        ts: `${y}-05-02T21:00:00Z`,
        reasonEnd: i < fwd ? 'fwdbtn' : 'trackdone',
      }));
    const b = buildHabitBeats([...mk('2018', 20), ...mk('2022', 120), ...mk('2025', 40)], [], 'UTC').find(
      (x) => x.id === 'habit-skips',
    )!;
    expect(b.caption).toContain('It was 10% in 2018, highest in 2022 at 60%, and 20% in 2025.');
  });
});

describe('hours chapter', () => {
  /** 240 plays in a year, spread evenly over every hour except the six from `quiet` (UTC). */
  const year = (y: string, quiet: number, loud = -1) =>
    Array.from({ length: 24 }, (_, h) => h)
      .filter((h) => (h - quiet + 24) % 24 >= 6)
      .flatMap((h) =>
        Array.from({ length: h === loud ? 40 : 12 }, (_, i) =>
          ev(`${y}-05-${String((i % 28) + 1).padStart(2, '0')}T${String(h).padStart(2, '0')}:10:00Z`, 3),
        ),
      );
  const hours = (events: PlayEvent[], zone = 'UTC') =>
    buildHabitBeats(events, [], zone).find((b) => b.id === 'habit-hours')!;

  it('names the busiest hour only when the quiet hours hold still', () => {
    const b = hours([...year('2021', 2, 21), ...year('2022', 3, 21)]);
    expect(b.title).toBe('Your quiet hours stay put');
    expect(b.big).toBe('02:00 to 08:00');
    expect(b.caption).toContain('moves by one hour at most');
    expect(b.caption).toContain('The busiest hour starts at 21:00');
    expect(b.caption).toContain('one zone: UTC');
  });
  it('reports a shift between the two years furthest apart, and no busiest hour', () => {
    const b = hours([...year('2020', 18), ...year('2021', 20), ...year('2022', 1)]);
    expect(b.title).toBe('Your quiet hours moved');
    expect(b.big).toBe('7 h');
    expect(b.unit).toBe('between the quietest hours of 2020 and 2022');
    expect(b.caption).toContain('In 2020 the quietest six hours ran from 18:00 to 00:00');
    expect(b.caption).toContain('in 2022, from 01:00 to 07:00');
    expect(b.caption).not.toMatch(/busiest hour starts/);
    expect(b.caption).not.toMatch(/travel|relocat|jet|country|you moved/i);
  });
  it('reads every row in the chosen zone', () => {
    const events = year('2021', 18);
    expect(hours(events).big).toBe('18:00 to 00:00');
    expect(hours(events, 'Asia/Jakarta').big).toBe('01:00 to 07:00');
    expect(hours(events, 'Asia/Jakarta').caption).toContain('Asia/Jakarta');
  });
  it('claims nothing when no year has a clear dip', () => {
    const flat = Array.from({ length: 240 }, (_, i) =>
      ev(`2021-05-02T${String(i % 24).padStart(2, '0')}:10:00Z`, 3),
    );
    expect(hours(flat).title).toBe('Music at every hour');
  });
});

describe('loop chapter', () => {
  it('appears only when a track was repeated', () => {
    const plain = buildHabitBeats([ev('2024-01-01T10:00:00Z', 3)], [], 'UTC').map((b) => b.id);
    expect(plain).not.toContain('habit-loops');
  });
  it('names the longest run', () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({
      ...ev(`2023-05-02T10:${String(i * 2).padStart(2, '0')}:00Z`, 3),
      track: 'Same',
    }));
    const loops = buildHabitBeats(rows, [], 'UTC').find((b) => b.id === 'habit-loops')!;
    expect(loops.big).toBe('1');
    expect(loops.caption).toContain('9 plays of "Same" by A, ending in May 2023');
  });
});

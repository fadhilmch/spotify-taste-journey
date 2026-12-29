import { describe, expect, it } from 'vitest';
import {
  artistEras,
  buildMonths,
  fmtHours,
  genreMix,
  hoursApart,
  hoursByYear,
  topArtists,
  topTracks,
} from '../data/stats';
import type { ArtistGenre, PlayAggregate, PlayEvent } from '../data/types';

const aggs: PlayAggregate[] = [
  { month: '2024-01', artist: 'A', track: 't1', ms: 60000 },
  { month: '2024-01', artist: 'B', track: 't2', ms: 120000 },
  { month: '2024-03', artist: 'A', track: 't3', ms: 60000 },
  { month: '2024-03', artist: 'A', track: 't1', ms: 60000 },
];

describe('buildMonths', () => {
  it('fills gaps and keeps chronological order', () => {
    const months = buildMonths(aggs);
    expect(months.map((m) => m.key)).toEqual(['2024-01', '2024-02', '2024-03']);
    expect(months[0].minutes).toBe(3);
    expect(months[1].minutes).toBe(0);
    expect(months[0].label).toBe('Jan 2024');
  });
});

describe('top lists', () => {
  it('ranks artists and tracks by minutes', () => {
    expect(topArtists(aggs, 2).map((a) => a.name)).toEqual(['A', 'B']);
    expect(topArtists(aggs, 2)[0].minutes).toBe(3);
    expect(topTracks(aggs, 2)[0]).toMatchObject({ name: 't1', artist: 'A', minutes: 2 });
  });
});

describe('artistEras', () => {
  it('merges consecutive months with the same leader', () => {
    const months = buildMonths(aggs);
    const eras = artistEras(months, aggs);
    expect(eras).toHaveLength(2);
    expect(eras[0]).toMatchObject({ artist: 'B', from: '2024-01', to: '2024-01' });
    expect(eras[1]).toMatchObject({ artist: 'A', from: '2024-03', to: '2024-03' });
  });
});

describe('genreMix', () => {
  const genres: Record<string, ArtistGenre> = {
    A: { groups: ['Rock'], tags: ['rock'], source: 'musicbrainz', matchedName: 'A' },
  };
  it('weights by minutes and never guesses unmatched artists', () => {
    const mix = genreMix(aggs, genres);
    expect(mix.slices).toEqual([{ group: 'Rock', minutes: 3 }]);
    expect(mix.uncategorized).toBe(2);
    expect(mix.total).toBe(5);
  });
});

describe('fmtHours', () => {
  it('always prints hours, so one list never mixes units', () => {
    expect([0, 6, 90, 5994, 6000, 90000].map(fmtHours)).toEqual([
      '0 h',
      '0.1 h',
      '1.5 h',
      '99.9 h',
      '100 h',
      '1,500 h',
    ]);
  });
});

describe('hoursByYear', () => {
  const plays = (year: string, n: number, hour: number) =>
    Array.from(
      { length: n },
      () => ({ ts: `${year}-06-01T${String(hour).padStart(2, '0')}:30:00Z`, ms: 60000 }) as PlayEvent,
    );
  it('keeps one row per year and leaves out years with under 100 plays', () => {
    const rows = hoursByYear([...plays('2020', 100, 9), ...plays('2021', 99, 9)], 'UTC');
    expect(rows.map((r) => r.year)).toEqual(['2020']);
    expect(rows[0].minutes).toBe(100);
    expect(rows[0].share[9]).toBe(1);
  });
  it('reads the hour in the chosen zone', () => {
    const rows = hoursByYear(plays('2020', 100, 9), 'Asia/Tokyo');
    expect(rows[0].share[18]).toBe(1);
  });
  it('measures clock distance the short way round', () => {
    expect(hoursApart(23, 2)).toBe(3);
    expect(hoursApart(2, 23)).toBe(3);
    expect(hoursApart(6, 6)).toBe(0);
  });
});

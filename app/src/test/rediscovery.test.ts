import { describe, expect, it } from 'vitest';
import { rediscoveries } from '../data/rediscovery';
import type { PlayAggregate } from '../data/types';

const mk = (month: string, artist: string, minutes: number): PlayAggregate => ({
  month,
  artist,
  track: 't',
  ms: minutes * 60_000,
});

const aggs = [
  mk('2019-03', 'Old', 300),
  mk('2019-04', 'Old', 100),
  mk('2020-01', 'Steady', 200),
  mk('2021-01', 'Steady', 200),
  mk('2021-02', 'Brief', 10),
  mk('2022-06', 'Steady', 50),
  mk('2022-06', 'New', 80),
];

describe('rediscoveries', () => {
  it('lists heavy artists that went quiet, with the peak year and months since', () => {
    const r = rediscoveries(aggs, 12, 120);
    expect(r.map((x) => x.artist)).toEqual(['Old']);
    expect(r[0]).toMatchObject({ minutes: 400, peakYear: '2019', lastMonth: '2019-04', monthsSince: 38 });
  });
  it('ignores light listening and returns nothing for no data', () => {
    expect(rediscoveries(aggs, 12, 1000)).toEqual([]);
    expect(rediscoveries([])).toEqual([]);
  });
});

import {
  KNOWN,
  WINDOW_HOURS,
  acquaintance,
  artistBlocks,
  artistsInHalf,
  clockSpan,
  fullYears,
  hourOf,
  playsIn,
  quietWindow,
  searchArtists,
  spells,
  steadiestRun,
} from '../dots/facts';
import { END, packPlays } from '../dots/plays';
import { EDGES, event, factsOf, history } from './histories';

describe('packPlays', () => {
  it('puts plays in time order and artists by time played', () => {
    const p = packPlays(
      [
        event('2024-01-02T10:00:00Z', 'B', 'b', 60_000),
        event('2024-01-01T10:00:00Z', 'A', 'a', 90_000),
        event('2024-01-03T10:00:00Z', 'B', 'b', 60_000),
      ],
      'UTC',
    );
    expect(p.artists).toEqual(['B', 'A']);
    expect([...p.artist]).toEqual([1, 0, 0]);
    expect(p.tracks.map((t) => t.name).sort()).toEqual(['a', 'b']);
  });

  it('reads the clock in the chosen zone', () => {
    const at = [event('2024-01-01T20:30:00Z', 'A')];
    expect(hourOf(packPlays(at, 'Asia/Tokyo').local[0])).toBe(5);
    expect(factsOf(at, 'Asia/Tokyo').months[0]).toMatchObject({ year: 2024, month: 0 });
    // A new year starts on the local clock, not on UTC.
    expect(factsOf([event('2023-12-31T23:30:00Z', 'A')], 'Asia/Tokyo').months[0]).toMatchObject({
      year: 2024,
    });
  });

  it('keeps an unrecorded ending apart from the others', () => {
    const p = packPlays(
      [null, 'fwdbtn', 'trackdone', 'logout'].map((reasonEnd, i) => ({
        ...event(`2024-01-0${i + 1}T10:00:00Z`, 'A'),
        reasonEnd,
      })),
      'UTC',
    );
    expect([...p.end]).toEqual([END.unknown, END.forward, END.finished, END.other]);
  });
});

describe('facts', () => {
  it.each(EDGES)('counts every play once: %s', (_, events) => {
    const f = factsOf(events);
    expect(f.months.reduce((n, m) => n + playsIn(m), 0)).toBe(events.length);
    expect(f.hours).toBeCloseTo(events.reduce((s, e) => s + e.ms, 0) / 3_600_000, 3);
    const blocks = artistBlocks(f);
    expect(blocks.reduce((s, b) => s + b.share, 0)).toBeCloseTo(1, 9);
    expect(blocks.at(-1)!.to).toBe(f.artistHours.length);
    const upTo = (n: number) => f.artistHours.slice(0, n).reduce((a, b) => a + b, 0);
    expect(upTo(artistsInHalf(f))).toBeGreaterThanOrEqual(f.hours / 2 - 1e-9);
  });

  it('keeps empty months inside a history', () => {
    const f = factsOf([event('2024-01-05T10:00:00Z', 'A'), event('2024-04-05T10:00:00Z', 'A')]);
    expect(f.months.map(playsIn)).toEqual([1, 0, 0, 1]);
  });

  it('finds the quietest window and the shortest stretch of the clock, also across midnight', () => {
    const hours = new Array<number>(24).fill(9);
    for (const h of [22, 23, 0, 1, 2]) hours[h] = 1;
    expect(quietWindow(hours)).toEqual({ start: 22, sum: 5 });
    expect(clockSpan([21, 23, 0, 2, 0])).toEqual({ early: 21, late: 2 });
  });

  it('measures quiet hours on whole quarters only', () => {
    const f = factsOf(history({ plays: 4000, days: 400, start: '2020-02-10' }));
    expect(f.quarters.map((q) => `${q.year} Q${q.quarter}`)).toEqual(['2020 Q2', '2020 Q3', '2020 Q4']);
    const q = f.quarters[1];
    const inWindow = f.plays.local.filter(
      (s) => s >= q.startSec && s < q.endSec && (hourOf(s) - q.quiet + 24) % 24 < WINDOW_HOURS,
    );
    expect(inWindow.length).toBe(q.quietPlays);
  });

  it('keeps the steadiest run within its spread, wrapping past midnight', () => {
    const [q] = factsOf(history({ plays: 2000, days: 300, start: '2020-01-01' })).quarters;
    const quarters = [10, 23, 0, 2, 9].map((quiet) => ({ ...q, quiet }));
    expect(steadiestRun(quarters)).toEqual({ from: 1, to: 3, early: 23, late: 2 });
  });

  it('only calls a year full when the history covers all of it', () => {
    const f = factsOf(history({ plays: 4000, days: 1000, start: '2019-06-01' }));
    expect(fullYears(f).map((y) => y.year)).toEqual([2020, 2021]);
  });

  it('finds the stretches in which an artist had four hours or more a month', () => {
    const month = (m: string, n: number) =>
      Array.from({ length: n }, (_, i) =>
        event(`2024-${m}-${String((i % 28) + 1).padStart(2, '0')}T10:00:00Z`, 'A', 'S', 3_600_000),
      );
    const f = factsOf([...month('01', 5), ...month('02', 6), ...month('04', 1), ...month('06', 4)]);
    expect(spells(f, 0).map(({ from, to, hours }) => [from, to, Math.round(hours)])).toEqual([
      [0, 1, 11],
      [5, 5, 4],
    ]);
  });

  it('tells new, known and returning artists apart', () => {
    const f = factsOf(
      ['2020-01-01', '2020-01-20', '2020-03-01', '2021-06-01', '2021-09-01'].map((d) =>
        event(`${d}T10:00:00Z`, 'A'),
      ),
    );
    expect([...acquaintance(f)]).toEqual([KNOWN.fresh, KNOWN.fresh, KNOWN.known, KNOWN.back, KNOWN.known]);
  });

  it('searches without accents or case, name starts first', () => {
    const names = ['The Örtlich', 'Ortlich', 'Sélune'];
    expect(searchArtists(names, 'ORTL')).toEqual([1, 0]);
    expect(searchArtists(names, 'selune')).toEqual([2]);
    expect(searchArtists(names, ' ')).toEqual([]);
  });
});

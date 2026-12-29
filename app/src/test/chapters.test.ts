import { DEMO_GENRES, buildDemoEvents } from '../data/demoData';
import type { PlayEvent } from '../data/types';
import { RULES, byline, storyChapters } from '../story/chapters';
import { findHomes } from '../ui/useHistory';
import { EDGES, event, factsOf, history } from './histories';

const kinds = (events: PlayEvent[]) => storyChapters(factsOf(events)).map((c) => c.scene.kind);
const lifted = (events: PlayEvent[]) =>
  storyChapters(factsOf(events)).filter((c) => c.scene.kind === 'lifted');
/** n plays of ten minutes in one month, spread over its days. */
const block = (month: string, artist: string, n: number, track = 'Song'): PlayEvent[] =>
  Array.from({ length: n }, (_, i) =>
    event(
      `${month}-${String((i % 28) + 1).padStart(2, '0')}T${String(10 + Math.floor(i / 28)).padStart(2, '0')}:00:00Z`,
      artist,
      `${track} ${i % 28}`,
      600_000,
    ),
  );
const months = (year: number) =>
  Array.from({ length: 12 }, (_, m) => `${year}-${String(m + 1).padStart(2, '0')}`);

describe('story chapters', () => {
  it.each(EDGES)('reads well for %s', (_, events) => {
    const f = factsOf(events);
    const chapters = storyChapters(f);
    expect(chapters[0].scene.kind).toBe('field');
    const text = JSON.stringify([chapters, byline(f)]);
    expect(text).not.toMatch(/NaN|undefined|Infinity|null|—|–/);
    expect(new Set(chapters.map((c) => c.title + c.figure)).size).toBe(chapters.length);
  });

  it('tells a tiny history with the field alone', () => {
    expect(kinds(history({ plays: 8, days: 5, artists: 4 }))).toEqual(['field']);
  });

  it('gives the demo a full story', () => {
    const f = factsOf(buildDemoEvents());
    const found = storyChapters(f, findHomes(f.plays.artists, {}, DEMO_GENRES)).map((c) => c.scene.kind);
    for (const kind of [
      'window',
      'week',
      'months',
      'lifted',
      'lifelines',
      'artists',
      'length',
      'map',
      'years',
    ])
      expect(found, kind).toContain(kind);
  });

  it('tells about endings only when most plays record one', () => {
    const plays = history({ plays: 1000, days: 200 });
    expect(kinds(plays)).toContain('length');
    expect(kinds(plays.map((e, i) => (i % 5 < 3 ? { ...e, reasonEnd: null } : e)))).not.toContain('length');
  });

  it('needs three months for a biggest month, and a year for lifelines', () => {
    expect(kinds(history({ plays: 900, days: 58 }))).not.toContain('months');
    expect(kinds(history({ plays: 900, days: 80 }))).toContain('months');
    expect(kinds(history({ plays: 3000, days: 360 }))).not.toContain('lifelines');
    expect(kinds(history({ plays: 3000, days: 400 }))).toContain('lifelines');
  });

  it('compares years only when two are full and they differ enough', () => {
    const year = (y: number, n: number) => months(y).flatMap((m) => block(m, 'A', n));
    // One play on the last day closes the year.
    const end = [event('2023-01-01T00:00:01Z', 'A')];
    const start = [event('2021-01-01T00:00:00Z', 'A')];
    expect(kinds([...start, ...year(2021, 20), ...year(2022, 40), ...end])).toContain('years');
    expect(kinds([...start, ...year(2021, 40), ...year(2022, 41), ...end])).not.toContain('years');
    expect(kinds([...year(2021, 20), ...block('2022-01', 'A', 40)])).not.toContain('years');
  });

  it('finds a season only when it holds most of the artist', () => {
    const top = months(2022).flatMap((m) => block(m, 'Top', 90));
    const season = [...block('2022-03', 'Season', 60), ...block('2022-04', 'Season', 60)];
    const told = lifted([...top, ...season]);
    expect(told.map((c) => c.figure)).toEqual(['Top', 'Season']);
    expect(told[1].title).toBe('20 hours, March to April 2022');
    // The same hours spread over the year are no season.
    expect(
      lifted([...top, ...months(2022).flatMap((m) => block(m, 'Even', 10))]).map((c) => c.figure),
    ).toEqual(['Top']);
  });

  it('finds a return after half a year or more', () => {
    const top = [...months(2021), ...months(2022)].flatMap((m) => block(m, 'Top', 90));
    const back = (m: string) => [...block('2021-02', 'Back', 60), ...block(m, 'Back', 60)];
    const titles = (m: string) => lifted([...top, ...back(m)]).map((c) => c.title);
    expect(titles('2022-02')).toContain('One artist, two seasons');
    expect(titles('2021-07')).not.toContain('One artist, two seasons');
  });

  it('counts a repeat over seven days in a row', () => {
    const rest = months(2022).flatMap((m) => block(m, 'Top', 20));
    const loop = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        event(`2022-05-0${3 + (i % 6)}T2${i % 4}:00:0${i % 10}Z`, 'Loop', 'Again'),
      );
    const told = (n: number) => lifted([...rest, ...loop(n)]).find((c) => c.scene.track !== undefined);
    expect(told(RULES.repeatPlays)).toMatchObject({ figure: '15 times' });
    expect(told(RULES.repeatPlays - 1)).toBeUndefined();
  });

  it('shows the map only when enough plays have a country', () => {
    const f = factsOf(history({ plays: 1000, days: 100, artists: 5 }));
    const homes = (codes: Record<string, string>) =>
      findHomes(
        f.plays.artists,
        Object.fromEntries(
          Object.entries(codes).map(([k, country]) => [k.toLowerCase(), { country, area: null }]),
        ),
        {},
      );
    const has = (codes: Record<string, string>) =>
      storyChapters(f, homes(codes)).some((c) => c.scene.kind === 'map');
    expect(has({ 'Artist 0': 'SE', 'Artist 1': 'BR', 'Artist 2': 'JP' })).toBe(true);
    expect(has({ 'Artist 0': 'SE', 'Artist 1': 'BR' })).toBe(false);
    expect(has({ 'Artist 3': 'SE', 'Artist 4': 'BR' })).toBe(false);
  });

  it('names what the forward share is a share of, when some plays have no ending', () => {
    const plays = history({ plays: 1000, days: 200 }).map((e, i) => ({
      ...e,
      reasonEnd: i < 400 ? null : i < 880 ? 'fwdbtn' : 'trackdone',
    }));
    const told = (events: PlayEvent[]) =>
      storyChapters(factsOf(events)).find((c) => c.scene.kind === 'length')!;
    expect(told(plays)).toMatchObject({
      figure: '80%',
      title: 'of the plays with a recorded ending ended on the forward button',
    });
    expect(told(plays).body[0]).toContain('600 of your 1,000 plays have a recorded ending.');
    expect(told(plays.slice(400)).title).toBe('of your plays ended on the forward button');
  });

  it('does not say that a month with as many plays has fewer', () => {
    const longer = block('2022-02', 'A', 30).map((e) => ({ ...e, ms: 900_000 }));
    const plays = [...block('2022-01', 'A', 30), ...longer, ...block('2022-03', 'A', 5)];
    const month = storyChapters(factsOf(plays)).find((c) => c.scene.kind === 'months')!;
    expect(month.body[1]).toContain('Both have the same number of plays');
  });

  it('says how many quarters the quiet hours cover, and nothing about the others', () => {
    // Five quarters that start their quiet hours early, then a jump to the afternoon for two.
    const at = (day: number, quiet: number) =>
      Array.from({ length: 24 }, (_, h) => h)
        .filter((h) => (h - quiet + 24) % 24 >= 5)
        .map((h) => event(new Date(Date.UTC(2020, 0, 1 + day, h, 5)).toISOString().replace('.000', ''), 'A'));
    const plays = Array.from({ length: 640 }, (_, d) => at(d, d < 456 ? 2 : 13)).flat();
    const quiet = storyChapters(factsOf(plays)).find((c) => c.scene.kind === 'window')!;
    expect(quiet.body[1]).toMatch(/That run covers \d of your \d full quarters\.$/);
    expect(quiet.body[1]).not.toMatch(/further away/);
  });
});

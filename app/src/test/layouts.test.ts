import { DEMO_GENRES, buildDemoEvents } from '../data/demoData';
import { playsIn } from '../dots/facts';
import {
  ARRANGE,
  TONE,
  dotFinder,
  packing,
  type Arrangement,
  type Homes,
  type Layout,
  type Size,
} from '../dots/layouts';
import { coloursFor, paint } from '../dots/paint';
import { progress } from '../dots/renderer';
import { layoutScene } from '../dots/scenes';
import { storyChapters } from '../story/chapters';
import { findHomes } from '../ui/useHistory';
import { EDGES, factsOf, history } from './histories';

const SIZES: Size[] = [
  { w: 1280, h: 800, dpr: 2, openingH: 500 },
  { w: 375, h: 413, dpr: 2, openingH: 413 },
];
const ALL = Object.keys(ARRANGE) as Arrangement[];
const none = { artist: null, months: null, key: null };
const noHomes = (n: number): Homes => ({ countries: [], of: new Int16Array(n).fill(-1) });

/** Dots that are not a number, or lie outside the stage. */
function lost({ xy }: Layout, { w, h }: Size) {
  let n = 0;
  for (let i = 0; i < xy.length; i += 2)
    if (!(xy[i] >= -1 && xy[i] <= w + 1 && xy[i + 1] >= -1 && xy[i + 1] <= h + 1)) n++;
  return n;
}
const arrange = (
  f: ReturnType<typeof factsOf>,
  id: Arrangement,
  { w, h, dpr }: Size,
  tone = paint(f, 'none', none).tone,
) =>
  ARRANGE[id](
    f,
    {
      plot: { x: 48, y: 12, w: w - 64, h: h - 40 },
      dpr,
      narrow: w < 600,
      homes: noHomes(f.artistPlays.length),
    },
    tone,
  );

describe('arrangements', () => {
  describe.each(EDGES)('%s', (_, events) => {
    const f = factsOf(events);
    it.each(ALL)('%s keeps every play on the stage and in one group', (id) => {
      for (const size of SIZES) {
        const l = arrange(f, id, size);
        expect(lost(l, size)).toBe(0);
        expect(l.dot).toBeGreaterThan(0);
        let stray = 0;
        for (let i = 0; i < f.plays.count; i++) {
          const g = l.groups.of(i);
          if (!(g >= 0 && g < l.groups.n)) stray++;
        }
        expect(stray).toBe(0);
        expect(l.groups.name(l.groups.n - 1)).toBeTruthy();
      }
    });

    it('every story chapter keeps every play on the stage', () => {
      for (const { scene } of storyChapters(f))
        for (const size of SIZES) expect(lost(layoutScene(f, scene, size, null), size), scene.kind).toBe(0);
    });
  });

  it('puts the origins map on the stage, unknown countries included', () => {
    const f = factsOf(buildDemoEvents());
    const homes = findHomes(f.plays.artists, {}, DEMO_GENRES);
    for (const size of SIZES) {
      const l = layoutScene(f, { kind: 'map' }, size, null, homes);
      expect(lost(l, size)).toBe(0);
      expect(l.groups.name(l.groups.n - 1)).toBe('No country known');
    }
  });

  it('makes stack height proportional to plays', () => {
    const f = factsOf(history({ plays: 60_000, days: 700 }));
    const { groups } = arrange(f, 'months', SIZES[0]);
    const perPlay = f.months
      .filter((m) => playsIn(m) > 500)
      .map((m) => groups.rect(f.months.indexOf(m)).h / playsIn(m));
    expect(Math.max(...perPlay) / Math.min(...perPlay)).toBeLessThan(1.03);
  });

  it('fits a column even with fewer pixels than plays', () => {
    const { cols, px, py } = packing(4, 300, 3000);
    expect(cols * px).toBeLessThanOrEqual(4);
    expect(Math.ceil(3000 / cols) * py).toBeLessThanOrEqual(300.001);
  });

  it('finds the dot under the pointer', () => {
    const l = arrange(factsOf(history({ plays: 9000, days: 900 })), 'field', SIZES[0]);
    const find = dotFinder(l, 1280, 800);
    const [x, y] = [l.xy[8000], l.xy[8001]];
    const hit = find(x, y);
    expect(Math.hypot(l.xy[hit * 2] - x, l.xy[hit * 2 + 1] - y)).toBeLessThan(0.01);
    expect(find(2, 2)).toBe(-1);
  });

  it('starts and ends every move exactly on the layouts', () => {
    for (const i of [0, 500, 999]) {
      expect(progress(0, i, 1000)).toBe(0);
      expect(progress(1, i, 1000)).toBe(1);
    }
  });
});

describe('colour and light', () => {
  const f = factsOf(history({ plays: 4000, days: 900 }));

  it('offers only what the data has', () => {
    expect(coloursFor(f, false)).toEqual(['none', 'ending', 'known']);
    expect(coloursFor(f, true)).toContain('genre');
    const legacy = factsOf(history({ plays: 50, days: 90, legacy: true }));
    expect(coloursFor(legacy, false)).toEqual(['none', 'known']);
  });

  it.each(['ending', 'known', 'genre'] as const)('counts every play in one kind: %s', (colour) => {
    const { key, tone } = paint(f, colour, none, (a) => (a === 'Artist 0' ? 'Rock' : null));
    expect(key.reduce((s, k) => s + k.count, 0)).toBe(f.plays.count);
    for (const k of key) expect(tone.filter((t) => t === k.tone).length).toBe(k.count);
  });

  it('lights an artist inside a period and dims the rest, the same in every arrangement', () => {
    const { tone, lit } = paint(f, 'none', { artist: 1, months: [3, 8], key: null });
    const wanted = (i: number) => f.plays.artist[i] === 1 && f.monthOf[i] >= 3 && f.monthOf[i] <= 8;
    expect(tone.every((t, i) => (t === TONE.hot) === wanted(i))).toBe(true);
    expect(lit).toBe(tone.filter((t) => t === TONE.hot).length);
    expect(lit).toBeGreaterThan(0);
    for (const id of ALL) expect(arrange(f, id, SIZES[0], tone).tone).toBe(tone);
  });

  it('lights one entry of the key together with an artist', () => {
    const { tone, lit } = paint(f, 'ending', { artist: 0, months: null, key: 'Forward button' });
    expect(tone.every((t, i) => t === TONE.dim || (f.plays.artist[i] === 0 && f.plays.end[i] === 1))).toBe(
      true,
    );
    expect(lit).toBeGreaterThan(0);
  });

  it('lights only the searched artist in every chapter', () => {
    for (const { scene } of storyChapters(f)) {
      const { tone } = layoutScene(f, scene, SIZES[0], 2);
      expect(
        tone.every((t, i) => (t === TONE.hot) === (f.plays.artist[i] === 2)),
        scene.kind,
      ).toBe(true);
    }
  });
});

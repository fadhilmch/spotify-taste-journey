import { readFileSync } from 'node:fs';
import { captions, byline, madeOf } from '../exhibit/captions';
import {
  WINDOW_HOURS,
  computeFacts,
  fullYears,
  hourOf,
  playsIn,
  clockSpan,
  quietWindow,
  searchArtists,
  spells,
  steadiestRun,
  tail,
} from '../exhibit/facts';
import { TONE, dotFinder, layoutScene, packing, type Scene, type Size } from '../exhibit/layouts';
import { decodePlays, type PlaysMeta } from '../exhibit/plays';
import { progress } from '../exhibit/renderer';

const file = (name: string) => readFileSync(`${process.cwd()}/public/exhibit/${name}`);
const meta = JSON.parse(file('meta.json').toString()) as PlaysMeta;
const plays = decodePlays(new Uint8Array(file('plays.bin')).buffer, meta);
const f = computeFacts(plays);
const artist = (name: string) => plays.artists.indexOf(name);
const span = (name: string) =>
  spells(f, artist(name)).map(({ from, to }) =>
    [from, to].map((m) => `${f.months[m].year}-${f.months[m].month + 1}`).join('..'),
  );

describe('exhibit facts', () => {
  it('splits every play into calendar months', () => {
    expect(f.months.reduce((n, m) => n + playsIn(m), 0)).toBe(plays.count);
    for (const i of [0, 50_000, 120_000, plays.count - 1]) {
      const d = new Date(plays.sec[i] * 1000);
      expect(f.months[f.monthOf[i]]).toMatchObject({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
    }
    expect(f.hours).toBeCloseTo(plays.ms.reduce((a, b) => a + b, 0) / 3_600_000, 3);
  });

  it('finds the quietest window, also across midnight', () => {
    const hours = new Array<number>(24).fill(9);
    for (const h of [22, 23, 0, 1, 2]) hours[h] = 1;
    expect(quietWindow(hours)).toEqual({ start: 22, sum: 5 });
  });

  it('finds the shortest stretch of the clock, also across midnight', () => {
    expect(clockSpan([21, 23, 0, 2, 0])).toEqual({ early: 21, late: 2 });
    expect(clockSpan([5])).toEqual({ early: 5, late: 5 });
  });

  it('measures quiet hours on whole quarters only', () => {
    expect(f.quarters[0]).toMatchObject({ year: 2016, quarter: 3 });
    expect(f.quarters.at(-1)).toMatchObject({ year: 2026, quarter: 3 });
    const q = f.quarters[10];
    const inWindow = plays.sec.filter(
      (s) => s >= q.startSec && s < q.endSec && (hourOf(s) - q.quiet + 24) % 24 < WINDOW_HOURS,
    );
    expect(inWindow.length).toBe(q.quietPlays);
  });

  it('keeps the steadiest run within its spread, wrapping past midnight', () => {
    const quarters = [10, 23, 0, 2, 9].map((quiet) => ({ ...f.quarters[0], quiet }));
    expect(steadiestRun(quarters)).toEqual({ from: 1, to: 3, early: 23, late: 2 });
  });

  it('finds the seasons the story tells', () => {
    expect(span('Tom Misch')[0]).toBe('2018-6..2018-10');
    expect(span('Boney James')[0]).toBe('2019-10..2020-3');
    expect(span('Tulus')).toEqual(['2019-11..2020-1', '2022-3..2022-4']);
  });

  it('never treats 2016 or 2026 as a full year', () => {
    expect(fullYears(f).map((y) => y.year)).toEqual([2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
  });

  it('splits all hours between the top, the middle and the tail', () => {
    const t = tail(f);
    expect(t.handfulShare + t.middleShare + t.tailShare).toBeCloseTo(1, 9);
    const upTo = (n: number) => f.artistHours.slice(0, n).reduce((a, b) => a + b, 0);
    expect(upTo(t.half)).toBeGreaterThanOrEqual(f.hours / 2);
    expect(upTo(t.half - 1)).toBeLessThan(f.hours / 2);
  });

  it('searches without accents or case, name starts first', () => {
    const names = ['The Beyond', 'Beyoncé', 'Sigur Rós'];
    expect(searchArtists(names, 'beyonce')).toEqual([1]);
    expect(searchArtists(names, 'BEYON')).toEqual([1, 0]);
    expect(searchArtists(names, ' ')).toEqual([]);
  });
});

describe('exhibit layouts', () => {
  const scenes: Scene[] = captions(f).map((c) => c.scene);
  const sizes: Size[] = [
    { w: 1280, h: 800, dpr: 2, openingH: 500 },
    { w: 375, h: 413, dpr: 2, openingH: 413 },
  ];

  it.each(sizes)('keeps every play inside the chart at $w px', (size) => {
    for (const scene of scenes) {
      const { xy, plot } = layoutScene(f, scene, size, null);
      let outside = 0;
      for (let i = 0; i < plays.count; i++) {
        const dx = xy[i * 2] - plot.x;
        const dy = xy[i * 2 + 1] - plot.y;
        if (!(dx >= -1 && dx <= plot.w + 2 && dy >= -1 && dy <= plot.h + 1)) outside++;
      }
      expect(outside, scene.kind).toBe(0);
    }
  });

  it('makes stack height proportional to plays', () => {
    const { mark } = layoutScene(f, { kind: 'peak' }, sizes[0], null);
    const perPlay = f.months
      .filter((m) => playsIn(m) > 500)
      .map((m) => mark(f.months.indexOf(m)).h / playsIn(m));
    expect(Math.max(...perPlay) / Math.min(...perPlay)).toBeLessThan(1.02);
  });

  it('fits a column even with fewer pixels than plays', () => {
    const { cols, px, py } = packing(4, 300, 3000);
    expect(cols * px).toBeLessThanOrEqual(4);
    expect(Math.ceil(3000 / cols) * py).toBeLessThanOrEqual(300.001);
  });

  it('lights only the searched artist, in every scene', () => {
    const a = artist('Coldplay');
    for (const scene of scenes) {
      const { tone } = layoutScene(f, scene, sizes[0], a);
      expect(tone.every((t, i) => (t === TONE.hot) === (plays.artist[i] === a))).toBe(true);
    }
  });

  it('finds the dot under the pointer', () => {
    const layout = layoutScene(f, { kind: 'field' }, sizes[0], null);
    const find = dotFinder(layout, 1280, 800);
    const i = 90_000;
    const [x, y] = [layout.xy[i * 2], layout.xy[i * 2 + 1]];
    const hit = find(x, y);
    expect(Math.hypot(layout.xy[hit * 2] - x, layout.xy[hit * 2 + 1] - y)).toBeLessThan(0.01);
    expect(find(5, 5)).toBe(-1);
  });

  it('starts and ends every morph exactly on the layouts', () => {
    for (const i of [0, 500, 999]) {
      expect(progress(0, i, 1000)).toBe(0);
      expect(progress(1, i, 1000)).toBe(1);
    }
  });
});

describe('exhibit copy', () => {
  it('has no gaps in its numbers and no em dashes', () => {
    const text = JSON.stringify([captions(f), byline(f), madeOf(f)]);
    expect(text).not.toMatch(/NaN|undefined|Infinity|—/);
  });
});

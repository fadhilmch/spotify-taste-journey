import { readFileSync } from 'node:fs';
import { computeFacts } from '../dots/facts';
import { layoutScene } from '../dots/scenes';
import { byline, captions, madeOf } from '../exhibit/captions';
import { decodePlays, type PlaysMeta } from '../exhibit/loadPlays';

const file = (name: string) => readFileSync(`${process.cwd()}/public/exhibit/${name}`);
const meta = JSON.parse(file('meta.json').toString()) as PlaysMeta & { firstTs: string; lastTs: string };
const buf = new Uint8Array(file('plays.bin')).buffer;
const plays = decodePlays(buf, meta);
const f = computeFacts(plays);

describe('exhibition dataset', () => {
  it('is in time order and matches its stated range', () => {
    expect(plays.sec.every((s, i) => i === 0 || s >= plays.sec[i - 1])).toBe(true);
    expect(plays.sec[0]).toBe(Date.parse(meta.firstTs) / 1000);
    expect(plays.sec[plays.count - 1]).toBe(Date.parse(meta.lastTs) / 1000);
  });

  it('names artists most listened first', () => {
    expect(f.artistHours.every((v, i) => v > 0 && (i === 0 || v <= f.artistHours[i - 1]))).toBe(true);
  });

  it('rejects data that does not match its index', () => {
    expect(() => decodePlays(buf, { ...meta, count: meta.count - 1 })).toThrow('does not match');
  });

  it('has no gaps in its text, and a finite place for every dot', () => {
    expect(JSON.stringify([captions(f), byline(f), madeOf(f)])).not.toMatch(/NaN|undefined|Infinity|—/);
    for (const { scene } of captions(f)) {
      const { xy } = layoutScene(f, scene, { w: 1280, h: 800, dpr: 2, openingH: 500 }, null);
      expect(xy.every(Number.isFinite), scene.kind).toBe(true);
    }
  });
});

import { readFileSync } from 'node:fs';
import { decodePlays, type PlaysMeta } from '../exhibit/plays';

const file = (name: string) => readFileSync(`${process.cwd()}/public/exhibit/${name}`);

describe('exhibition dataset', () => {
  const bytes = file('plays.bin');
  const meta = JSON.parse(file('meta.json').toString()) as PlaysMeta;
  const buf = new Uint8Array(bytes).buffer;
  const plays = decodePlays(buf, meta);

  it('is in time order and matches its stated range', () => {
    expect(plays.sec.every((s, i) => i === 0 || s >= plays.sec[i - 1])).toBe(true);
    expect(plays.sec[0]).toBe(Date.parse(meta.firstTs) / 1000);
    expect(plays.sec[plays.count - 1]).toBe(Date.parse(meta.lastTs) / 1000);
  });

  it('points every play at a named artist, most listened first', () => {
    const ms = new Float64Array(meta.artists.length);
    plays.artist.forEach((a, i) => (ms[a] += plays.ms[i]));
    expect(ms.every((v, i) => v > 0 && (i === 0 || v <= ms[i - 1]))).toBe(true);
  });

  it('rejects data that does not match its index', () => {
    expect(() => decodePlays(buf, { ...meta, count: meta.count - 1 })).toThrow('does not match');
  });
});

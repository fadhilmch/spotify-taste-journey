import { describe, expect, it, vi } from 'vitest';
import { lookupArtistGenre, matchArtists, normalizeArtistName } from '../data/genreService';

function mockFetch(payload: unknown, status = 200): typeof fetch {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  })) as unknown as typeof fetch;
}

const noDelay = async () => {};

describe('normalizeArtistName', () => {
  it('normalizes case, curly apostrophes and whitespace', () => {
    expect(normalizeArtistName('Maliq & D’Essentials')).toBe(normalizeArtistName("maliq  &  d'essentials"));
  });
});

describe('lookupArtistGenre', () => {
  it('returns grouped tags on an exact name match', async () => {
    const g = await lookupArtistGenre(
      'Tom Misch',
      mockFetch({
        artists: [
          {
            name: 'Tom Misch',
            score: 100,
            tags: [
              { name: 'neo soul', count: 10 },
              { name: 'jazz-funk', count: 5 },
            ],
          },
        ],
      }),
    );
    expect(g).toMatchObject({
      groups: ['R&B & soul', 'Jazz'],
      source: 'musicbrainz',
      matchedName: 'Tom Misch',
    });
  });
  it('rejects a fuzzy name mismatch', async () => {
    const g = await lookupArtistGenre(
      'HONNE',
      mockFetch({ artists: [{ name: 'Lb Honne', score: 100, tags: [{ name: 'electronic', count: 3 }] }] }),
    );
    expect(g).toBeNull();
  });
  it('returns null when no usable tags exist', async () => {
    const g = await lookupArtistGenre('X', mockFetch({ artists: [{ name: 'X', score: 100, tags: [] }] }));
    expect(g).toBeNull();
  });
  it('rejects a same-name hit below score 100, and a tie at 100', async () => {
    const rock = [{ name: 'rock', count: 1 }];
    const low = { name: 'X', score: 40, country: 'DE', tags: rock };
    const top = { name: 'X', score: 100, country: 'SE', tags: rock };
    expect(await lookupArtistGenre('X', mockFetch({ artists: [low] }))).toBeNull();
    expect(await lookupArtistGenre('X', mockFetch({ artists: [top, { ...top, country: 'US' }] }))).toBeNull();
    expect((await lookupArtistGenre('X', mockFetch({ artists: [top, low] })))?.origin?.country).toBe('SE');
  });
  it('accepts an alias', async () => {
    const hit = { name: 'Prince', score: 100, country: 'US', aliases: [{ name: 'TAFKAP' }], tags: [] };
    expect((await lookupArtistGenre('TAFKAP', mockFetch({ artists: [hit] })))?.matchedName).toBe('Prince');
  });
  it('keeps the country when no tag maps to a genre', async () => {
    const hit = { name: 'X', score: 100, country: 'ID', tags: [] };
    expect(await lookupArtistGenre('X', mockFetch({ artists: [hit] }))).toMatchObject({
      groups: [],
      origin: { country: 'ID' },
    });
  });
  it('throws on server errors', async () => {
    await expect(lookupArtistGenre('X', mockFetch({}, 500))).rejects.toThrow('500');
  });
});

describe('matchArtists', () => {
  it('uses the cache on the second run and reports progress', async () => {
    const store = new Map<string, unknown>();
    const cache = {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown) => {
        store.set(k, v);
        return v;
      },
    };
    const fetcher = mockFetch({ artists: [{ name: 'A', score: 100, tags: [{ name: 'rock', count: 1 }] }] });
    const progress: number[] = [];
    const opts = { cache, fetcher, rateMs: 0, sleepFn: noDelay, onProgress: (d: number) => progress.push(d) };
    const first = await matchArtists(['A', 'Missing'], opts);
    expect(first.A.groups).toEqual(['Rock']);
    expect(progress).toEqual([1, 2]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const second = await matchArtists(['A', 'Missing'], opts);
    expect(second.A.groups).toEqual(['Rock']);
    expect(fetcher).toHaveBeenCalledTimes(2); // both served from cache
  });
  it('does not cache an artist as a miss when stopped before the lookup', async () => {
    const set = vi.fn(async () => undefined);
    const stop = new AbortController();
    const fetcher = mockFetch({ artists: [] });
    await matchArtists(['A', 'B'], {
      cache: { get: async () => undefined, set },
      fetcher,
      rateMs: 60_000,
      signal: stop.signal,
      sleepFn: async () => stop.abort(),
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
  it('retries on 503 then succeeds', async () => {
    const store = new Map<string, unknown>();
    const cache = {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown) => {
        store.set(k, v);
        return v;
      },
    };
    let calls = 0;
    const fetcher = vi.fn(async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 503, json: async () => ({}) };
      return {
        ok: true,
        status: 200,
        json: async () => ({ artists: [{ name: 'A', score: 100, tags: [{ name: 'pop', count: 1 }] }] }),
      };
    }) as unknown as typeof fetch;
    const out = await matchArtists(['A'], { cache, fetcher, rateMs: 0, sleepFn: noDelay });
    expect(out.A.groups).toEqual(['Pop']);
    expect(calls).toBe(2);
  });
});

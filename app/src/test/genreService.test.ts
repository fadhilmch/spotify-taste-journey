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
    expect(normalizeArtistName('Rhoda & D’Arcy')).toBe(normalizeArtistName("rhoda  &  d'arcy"));
  });
});

describe('lookupArtistGenre', () => {
  it('returns grouped tags on an exact name match', async () => {
    const g = await lookupArtistGenre(
      'Arla Finch',
      mockFetch({
        artists: [
          {
            name: 'Arla Finch',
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
      matchedName: 'Arla Finch',
    });
  });
  it('rejects a fuzzy name mismatch', async () => {
    const g = await lookupArtistGenre(
      'NORRA',
      mockFetch({ artists: [{ name: 'Lb Norra', score: 100, tags: [{ name: 'electronic', count: 3 }] }] }),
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
    const hit = { name: 'Norvane', score: 100, country: 'US', aliases: [{ name: 'NRVN' }], tags: [] };
    expect((await lookupArtistGenre('NRVN', mockFetch({ artists: [hit] })))?.matchedName).toBe('Norvane');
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
      getMany: async (keys: string[]) => keys.map((k) => store.get(k)),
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
    expect(progress).toEqual([1, 2, 2]); // and in one step
  });
  it('reads a large cache in one go and asks once for two spellings of a name', async () => {
    const names = Array.from({ length: 3000 }, (_, i) => `Artist ${i}`);
    const getMany = vi.fn(async (keys: string[]) =>
      keys.map((_, i) => (i < 3000 ? { genre: null } : undefined)),
    );
    const fetcher = mockFetch({ artists: [] });
    const onProgress = vi.fn();
    await matchArtists([...names, 'New', 'NEW'], {
      cache: { getMany, set: async () => undefined },
      fetcher,
      rateMs: 0,
      sleepFn: noDelay,
      onProgress,
    });
    expect(getMany).toHaveBeenCalledTimes(1);
    expect(onProgress.mock.calls.map(([done]) => done)).toEqual([3000, 3001, 3002]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('does not cache an artist as a miss when stopped before the lookup', async () => {
    const set = vi.fn(async () => undefined);
    const stop = new AbortController();
    const fetcher = mockFetch({ artists: [] });
    await matchArtists(['A', 'B'], {
      cache: { getMany: async (keys: string[]) => keys.map(() => undefined), set },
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
      getMany: async (keys: string[]) => keys.map((k) => store.get(k)),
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

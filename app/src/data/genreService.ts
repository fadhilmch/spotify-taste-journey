import { getMany as idbGetMany, set as idbSet } from 'idb-keyval';
import { groupsForTags } from './genreGroups';
import type { ArtistGenre } from './types';

/**
 * Genre lookup against the MusicBrainz live API.
 *
 * Constraints honored here (see app/README.md):
 * - About 1 request/second, sequential, with backoff on 503 (their rate rule).
 * - Results cached persistently in IndexedDB (including misses), so a second
 *   visit makes no repeat calls.
 * - Only artist name -> tags + origin area is read; tags are CC BY-NC-SA
 *   metadata shown with credit inside the app. No dataset is bundled or
 *   republished.
 * - iTunes is deliberately NOT queried: its published terms do not clearly
 *   cover bulk metadata reuse.
 *
 * Note: browsers cannot set a custom User-Agent header; MusicBrainz answers
 * browser-originated calls (CORS enabled), and we keep well under the limits.
 */

const MB_ENDPOINT = 'https://musicbrainz.org/ws/2/artist/';
const RATE_MS = 1100;
const MAX_RETRIES = 3;
/** Shared by all runs, so stopping one and starting the next keeps the pace. */
let lastCall = 0;

export interface CacheStore {
  getMany(keys: string[]): Promise<unknown[]>;
  set(key: string, value: unknown): Promise<unknown>;
}

const idbCache: CacheStore = {
  getMany: (keys) => idbGetMany(keys),
  set: (k, v) => idbSet(k, v),
};

interface CachedEntry {
  genre: ArtistGenre | null;
}

export function normalizeArtistName(name: string): string {
  return name.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
}

/**
 * The one accepted candidate for a name: the only one scoring 100, with its name or an alias equal to
 * the artist name. Anything less is left unmatched instead of guessed.
 */
export function strictMatch<T extends { name?: unknown; score?: unknown }>(
  name: string,
  cands: T[],
  aliasesOf: (c: T) => unknown[],
): T | 'none' | 'ambiguous' {
  const key = normalizeArtistName(name);
  const same = (v: unknown) => typeof v === 'string' && normalizeArtistName(v) === key;
  const top = cands.filter((c) => c.score === 100);
  const exact = top.find((c) => same(c.name) || aliasesOf(c).some(same));
  if (!exact) return 'none';
  return top.length > 1 ? 'ambiguous' : exact;
}

interface MbArtistHit {
  name?: string;
  score?: number;
  aliases?: Array<{ name?: string }>;
  tags?: Array<{ name: string; count: number }>;
  country?: string;
  area?: { name?: string };
}

export async function lookupArtistGenre(
  name: string,
  fetcher: typeof fetch = fetch,
): Promise<ArtistGenre | null> {
  const q = encodeURIComponent(`artist:"${name.replace(/"/g, '')}"`);
  const res = await fetcher(`${MB_ENDPOINT}?query=${q}&fmt=json&limit=5`);
  if (!res.ok) throw new Error(`MusicBrainz responded ${res.status}`);
  const data = (await res.json()) as { artists?: MbArtistHit[] };
  const top = strictMatch(name, data.artists ?? [], (c) => (c.aliases ?? []).map((a) => a.name));
  if (typeof top === 'string' || !top.name) return null;
  const tags = (top.tags ?? [])
    .slice()
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((t) => t.name);
  const groups = groupsForTags(tags);
  // An artist can have a country and no usable tags: keep the country, leave the genre uncategorized.
  if (groups.length === 0 && !top.country) return null;
  const origin = { country: top.country ?? null, area: top.area?.name ?? null };
  return { groups, tags, source: 'musicbrainz', matchedName: top.name, origin };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface MatcherOptions {
  cache?: CacheStore;
  fetcher?: typeof fetch;
  /** Called once for everything the cache holds, then after every looked-up artist, with the new matches. */
  onProgress?: (done: number, total: number, found: Record<string, ArtistGenre>) => void;
  signal?: AbortSignal;
  /** Override for tests. */
  rateMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

/** Match a list of artist names sequentially, paced under the rate limit. */
export async function matchArtists(
  names: string[],
  opts: MatcherOptions = {},
): Promise<Record<string, ArtistGenre>> {
  const cache = opts.cache ?? idbCache;
  const fetcher = opts.fetcher ?? fetch;
  const rateMs = opts.rateMs ?? RATE_MS;
  const sleepFn = opts.sleepFn ?? sleep;
  const out: Record<string, ArtistGenre> = {};
  const keyOf = (name: string) => `mb-artist-v3:${normalizeArtistName(name)}`;
  let stored: unknown[] = [];
  try {
    stored = await cache.getMany(names.map(keyOf));
  } catch {
    /* cache read failure is not fatal */
  }
  if (opts.signal?.aborted) return out;
  /** Everything known so far. Two spellings can share a key, and the second needs no request. */
  const known = new Map<string, CachedEntry>();
  names.forEach((name, i) => stored[i] && known.set(keyOf(name), stored[i] as CachedEntry));

  const waiting: string[] = [];
  for (const name of names) {
    const entry = known.get(keyOf(name));
    if (!entry) waiting.push(name);
    else if (entry.genre) out[name] = entry.genre;
  }
  let done = names.length - waiting.length;
  if (done > 0) opts.onProgress?.(done, names.length, { ...out });

  for (const name of waiting) {
    if (opts.signal?.aborted) break;
    const key = keyOf(name);
    let entry = known.get(key);
    if (!entry) {
      let genre: ArtistGenre | null = null;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        const wait = Math.max(0, rateMs - (Date.now() - lastCall));
        if (wait > 0) await sleepFn(wait);
        // Not looked up, so it must not be cached as a miss.
        if (opts.signal?.aborted) return out;
        lastCall = Date.now();
        try {
          genre = await lookupArtistGenre(name, fetcher);
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('503') && attempt < MAX_RETRIES) {
            await sleepFn(rateMs * (attempt + 1) * 2);
            continue;
          }
          throw err;
        }
      }
      entry = { genre };
      known.set(key, entry);
      try {
        await cache.set(key, entry);
      } catch {
        /* cache write failure is not fatal */
      }
    }
    if (entry.genre) out[name] = entry.genre;
    done += 1;
    opts.onProgress?.(done, names.length, entry.genre ? { [name]: entry.genre } : {});
  }
  return out;
}

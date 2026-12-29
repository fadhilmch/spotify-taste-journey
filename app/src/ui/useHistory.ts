import React from 'react';
import { countryForAlpha2 } from '../data/geo';
import { normalizeArtistName } from '../data/genreService';
import type { ArtistGenre, ArtistOrigin } from '../data/types';
import { computeFacts, type Facts } from '../dots/facts';
import type { Homes } from '../dots/layouts';
import type { Light } from '../dots/paint';
import { packPlays } from '../dots/plays';
import { useAppStore, type Look } from '../state/store';

/** The loaded history, ready for dots: every page reads the same plays, months and totals. */
export function useFacts(): Facts | null {
  const events = useAppStore((s) => s.events);
  const zone = useAppStore((s) => s.zone);
  return React.useMemo(() => (events.length ? computeFacts(packPlays(events, zone)) : null), [events, zone]);
}

/** Country per artist: a collection file first, then the lookup or the demo. */
export function findHomes(
  artists: string[],
  origins: Record<string, ArtistOrigin>,
  genres: Record<string, ArtistGenre>,
): Homes {
  const countries: Homes['countries'] = [];
  const at = new Map<string, number>();
  const of = Int16Array.from(artists, (name) => {
    const origin = origins[normalizeArtistName(name)] ?? genres[name]?.origin;
    const shape = countryForAlpha2(origin?.country);
    if (!shape) return -1;
    let k = at.get(shape.id);
    if (k === undefined) at.set(shape.id, (k = countries.push(shape) - 1));
    return k;
  });
  return { countries, of };
}

export function useHomes(f: Facts): Homes {
  const origins = useAppStore((s) => s.origins);
  const genres = useAppStore((s) => s.genres);
  return React.useMemo(() => findHomes(f.plays.artists, origins, genres), [f, origins, genres]);
}

/** Primary genre group of an artist, or null. */
export function useGenreOf(): (artist: string) => string | null {
  const genres = useAppStore((s) => s.genres);
  return React.useCallback((artist: string) => genres[artist]?.groups[0] ?? null, [genres]);
}

const monthKey = (m: { year: number; month: number }) => `${m.year}-${String(m.month + 1).padStart(2, '0')}`;

/** The chosen period as month indexes; null for all time or when none of it is in this history. */
export function periodMonths(f: Facts, period: Look['period']): readonly [number, number] | null {
  if (!period) return null;
  const keys = f.months.map(monthKey);
  const from = keys.findIndex((k) => k >= period[0]);
  let to = keys.length - 1;
  while (to >= 0 && keys[to] > period[1]) to--;
  return from >= 0 && from <= to ? [from, to] : null;
}
export const periodOf = (f: Facts, [from, to]: readonly [number, number]): Look['period'] => [
  monthKey(f.months[from]),
  monthKey(f.months[to]),
];

/** What is lit, as indexes into this history. */
export function useLight(f: Facts): Light {
  const { artist, period, key } = useAppStore((s) => s.look);
  return React.useMemo(() => {
    const a = artist === null ? -1 : f.plays.artists.indexOf(artist);
    return { artist: a < 0 ? null : a, months: periodMonths(f, period), key };
  }, [f, artist, period, key]);
}

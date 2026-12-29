import { GENRES, GROUP_COLORS, OTHER_COLOR } from '../ui/theme';
import { KNOWN, acquaintance, type Facts } from './facts';
import { TONE } from './layouts';
import { END } from './plays';

/** What a dot's colour can mean. */
export type Colour = 'none' | 'ending' | 'known' | 'genre';

/** What the person has lit. Everything that is set has to match; the rest of the dots step back. */
export interface Light {
  artist: number | null;
  /** First and last month, as indexes into the months. */
  months: readonly [number, number] | null;
  /** One entry of the colour key. */
  key: string | null;
}

export interface KeyEntry {
  id: string;
  tone: number;
  /** Plays of this kind, whatever is lit. */
  count: number;
}
export interface Paint {
  tone: Uint8Array;
  /** What the colours mean; empty when colour carries nothing. */
  key: KeyEntry[];
  /** Plays and hours that are lit; all of them when nothing is picked. */
  lit: number;
  litHours: number;
}

export const UNCATEGORIZED = 'No genre known';
export const ENDING_UNKNOWN = 'Ending not recorded';
const OTHER_TONE = TONE.slots + GENRES.length;

/** The kind of every play in a colour mode, and the colour of each kind. */
function kinds(
  f: Facts,
  colour: Colour,
  genreOf: (artist: string) => string | null,
): { ids: string[]; tones: number[]; of: ArrayLike<number> } {
  const { plays } = f;
  if (colour === 'ending') {
    // END: unknown, forward, finished, other.
    const ids = [ENDING_UNKNOWN, 'Forward button', 'Played to the end', 'Ended another way'];
    const tones: number[] = [];
    tones[END.unknown] = OTHER_TONE;
    tones[END.forward] = TONE.hot;
    tones[END.finished] = TONE.base;
    tones[END.other] = TONE.second;
    return { ids, tones, of: plays.end };
  }
  if (colour === 'known') {
    const tones: number[] = [];
    tones[KNOWN.known] = TONE.base;
    tones[KNOWN.fresh] = TONE.hot;
    tones[KNOWN.back] = TONE.second;
    return { ids: ['Already known', 'New artist', 'Back after a year or more'], tones, of: acquaintance(f) };
  }
  const ids = [...GENRES, UNCATEGORIZED];
  const byArtist = plays.artists.map((a) => {
    const at = GENRES.indexOf(genreOf(a) ?? '');
    return at < 0 ? GENRES.length : at;
  });
  return {
    ids,
    tones: ids.map((_, k) => TONE.slots + k),
    of: Uint8Array.from(plays.artist, (a) => byArtist[a]),
  };
}

/** Which colour modes this history can carry: the ending needs the extended export, genres need the lookup. */
export function coloursFor({ plays }: Facts, hasGenres: boolean): Colour[] {
  const out: Colour[] = ['none'];
  if (plays.end.some((e) => e !== END.unknown)) out.push('ending');
  out.push('known');
  if (hasGenres) out.push('genre');
  return out;
}

/** Gives every play its colour from what the person chose to see and to light. */
export function paint(
  f: Facts,
  colour: Colour,
  light: Light,
  genreOf: (artist: string) => string | null = () => null,
): Paint {
  const { count, artist, ms } = f.plays;
  const kind = colour === 'none' ? null : kinds(f, colour, genreOf);
  const only = kind && light.key !== null ? kind.ids.indexOf(light.key) : -1;
  const [from, to] = light.months ?? [0, Infinity];
  const picked = light.artist !== null || light.months !== null || only >= 0;
  const tone = new Uint8Array(count);
  const counts = new Uint32Array(kind?.ids.length ?? 0);
  let lit = 0;
  let litMs = 0;
  for (let i = 0; i < count; i++) {
    const k = kind ? kind.of[i] : -1;
    if (kind) counts[k]++;
    const m = f.monthOf[i];
    const on =
      (light.artist === null || artist[i] === light.artist) &&
      m >= from &&
      m <= to &&
      (only < 0 || k === only);
    if (!on) continue;
    lit++;
    litMs += ms[i];
    tone[i] = kind ? kind.tones[k] : picked ? TONE.hot : TONE.base;
  }
  const key = kind
    ? kind.ids
        .map((id, k) => ({ id, tone: kind.tones[k], count: counts[k] }))
        .filter((e) => e.count > 0)
        .sort((a, b) => b.count - a.count)
    : [];
  return { tone, key, lit, litHours: litMs / 3_600_000 };
}

/** The colour of each tone, in order; the renderer and the key read the same list. */
export const TONE_COLORS: string[] = [
  'var(--ink)', // dim; the renderer thins it with paper
  'var(--ink)',
  'var(--cobalt)',
  'var(--signal)',
  ...GENRES.map((g) => GROUP_COLORS[g]),
  OTHER_COLOR,
];

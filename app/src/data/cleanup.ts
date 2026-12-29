import type { PlayEvent } from './types';

/**
 * Suggests plays a listener may want to leave out: children's music, and sleep or background sound.
 *
 * A Spotify export has no genre, kids or explicit column, so names are all there is to go on. Each entry
 * below is a whole word or phrase looked for in the artist, track and album name. The lists favour
 * precision: "baby", "sleep", "lullaby" and "white noise" are ordinary song and band names, so they only
 * appear inside longer phrases. Case, accents and punctuation are ignored.
 */
const WORDS = {
  kids: [
    // English
    'nursery rhyme',
    'nursery rhymes',
    'kids song',
    'kids songs',
    'kids music',
    'toddler songs',
    'preschool songs',
    "children's song",
    "children's songs",
    'childrens songs',
    "children's music",
    'songs for kids',
    'songs for children',
    'songs for toddlers',
    'songs for babies',
    'music for kids',
    'music for babies',
    'baby lullaby',
    'baby lullabies',
    'lullabies for babies',
    'lullabies for kids',
    'lullaby renditions',
    // Songs
    'baby shark',
    'wheels on the bus',
    'twinkle twinkle little star',
    'old macdonald had a farm',
    'itsy bitsy spider',
    'five little monkeys',
    'five little ducks',
    'finger family',
    "if you're happy and you know it",
    // Brands
    'cocomelon',
    'pinkfong',
    'super simple songs',
    'little baby bum',
    'mother goose club',
    'chuchu tv',
    'kidz bop',
    'peppa pig',
    'paw patrol',
    'sesame street',
    'teletubbies',
    'the wiggles',
    'blippi',
    'baby einstein',
    'galinha pintadinha',
    'cantajuego',
    // Spanish and Portuguese
    'canciones infantiles',
    'canciones para niños',
    'canciones para bebés',
    'canciones de cuna',
    'música infantil',
    'música para niños',
    'música para bebés',
    'músicas infantis',
    'canções infantis',
    'canções de ninar',
    // French, German, Dutch, Italian, Indonesian
    'chansons pour enfants',
    'comptines pour enfants',
    'comptines pour bébés',
    'berceuses pour bébés',
    'kinderlieder',
    'kindermusik',
    'kinderliedjes',
    'canzoni per bambini',
    'lagu anak anak',
    'lagu kanak kanak',
  ],
  sleep: [
    // English
    'sleep music',
    'sleep sounds',
    'sleeping music',
    'baby sleep music',
    'music for sleep',
    'music for sleeping',
    'music for deep sleep',
    'sounds for sleep',
    'sounds for sleeping',
    'white noise for sleep',
    'white noise for sleeping',
    'white noise for babies',
    'white noise sleep',
    'white noise baby sleep',
    'white noise sounds',
    'brown noise for sleep',
    'brown noise sleep',
    'pink noise for sleep',
    'rain sounds',
    'ocean sounds',
    'ocean wave sounds',
    'nature sounds',
    'binaural beats',
    // Spanish and Portuguese
    'música para dormir',
    'sonidos para dormir',
    'sonidos de lluvia',
    'ruido blanco para dormir',
    'sons para dormir',
    'sons de chuva',
    // French, German, Italian, Indonesian
    'musique pour dormir',
    'einschlafmusik',
    'schlafmusik',
    'musica per dormire',
    'musik pengantar tidur',
  ],
};

export type CleanupGroup = keyof typeof WORDS;

/**
 * What to leave out, as keys: `kids:Name` and `sleep:Name` cover the plays of an artist that the word
 * lists put in that group, `all:Name` covers every play of an artist.
 */
export type LeaveOut = ReadonlySet<string>;

export const cleanupKey = (scope: CleanupGroup | 'all', artist: string) => `${scope}:${artist}`;

/** Lower case without Latin accents, for comparing names. */
export const foldName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Words only, one space between and around them, so a phrase only matches at word edges. */
const words = (s: string) => ` ${foldName(s).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')} `.replace(/ {2,}/g, ' ');

const RULES = (Object.keys(WORDS) as CleanupGroup[]).map((group) => {
  const byWords = new Map(WORDS[group].map((w) => [words(w).trim(), w]));
  // Longest first, so the reason shown is the most specific phrase.
  const any = [...byWords.keys()].sort((a, b) => b.length - a.length).join('|');
  return { group, byWords, find: new RegExp(` (${any}) `) };
});

interface Hit {
  group: CleanupGroup;
  word: string;
  where: 'artist' | 'track' | 'album';
}

type Named = Pick<PlayEvent, 'artist' | 'track' | 'album'>;

/** Returns the rule check for one pass over a history. Names repeat, so each is read once. */
function nameChecker(): (play: Named) => Hit | null {
  const seen = new Map<string, Omit<Hit, 'where'> | null>();
  const check = (name: string) => {
    let hit = seen.get(name);
    if (hit === undefined) {
      const text = words(name);
      hit = null;
      for (const { group, byWords, find } of RULES) {
        const m = find.exec(text);
        if (m) {
          hit = { group, word: byWords.get(m[1])! };
          break;
        }
      }
      seen.set(name, hit);
    }
    return hit;
  };
  return ({ artist, track, album }) => {
    // The artist name comes first: when it matches, all plays of that artist belong together.
    const a = check(artist);
    if (a) return { ...a, where: 'artist' };
    const t = check(track);
    if (t) return { ...t, where: 'track' };
    const b = album ? check(album) : null;
    return b && { ...b, where: 'album' };
  };
}

export interface Suggestion extends Hit {
  key: string;
  artist: string;
  plays: number;
  ms: number;
  /** Names of the different tracks covered. */
  tracks: Set<string>;
  /** The first play that matched. */
  example: Named;
}

export interface ArtistPlays {
  artist: string;
  plays: number;
  ms: number;
  /** Key that leaves out every play of this artist. */
  key: string;
}

export interface CleanupReview {
  /** Most plays first. */
  suggestions: Suggestion[];
  /** Everyone in the history, most plays first. */
  artists: ArtistPlays[];
}

export function reviewPlays(events: PlayEvent[]): CleanupReview {
  const check = nameChecker();
  const suggestions = new Map<string, Suggestion>();
  const artists = new Map<string, ArtistPlays>();
  for (const e of events) {
    let who = artists.get(e.artist);
    if (!who) {
      who = { artist: e.artist, plays: 0, ms: 0, key: cleanupKey('all', e.artist) };
      artists.set(e.artist, who);
    }
    who.plays += 1;
    who.ms += e.ms;
    const hit = check(e);
    if (!hit) continue;
    const key = cleanupKey(hit.group, e.artist);
    if (hit.where === 'artist') who.key = key;
    let s = suggestions.get(key);
    if (!s) {
      s = { ...hit, key, artist: e.artist, plays: 0, ms: 0, tracks: new Set(), example: e };
      suggestions.set(key, s);
    }
    s.plays += 1;
    s.ms += e.ms;
    s.tracks.add(e.track);
  }
  const most = (a: ArtistPlays | Suggestion, b: ArtistPlays | Suggestion) =>
    b.plays - a.plays || a.artist.localeCompare(b.artist);
  return { suggestions: [...suggestions.values()].sort(most), artists: [...artists.values()].sort(most) };
}

/** Plays and milliseconds a choice covers, without going through the history again. */
export function tallyLeaveOut(review: CleanupReview, out: LeaveOut): { plays: number; ms: number } {
  const total = { plays: 0, ms: 0 };
  const whole = (artist: string) => out.has(cleanupKey('all', artist));
  const covered = [
    ...review.artists.filter((a) => whole(a.artist)),
    ...review.suggestions.filter((s) => out.has(s.key) && !whole(s.artist)),
  ];
  for (const c of covered) {
    total.plays += c.plays;
    total.ms += c.ms;
  }
  return total;
}

/** Says how many plays are missing, the same way on every page. */
export const leftOutText = (n: number) =>
  `${n.toLocaleString()} ${n === 1 ? 'play' : 'plays'} left out by you`;

/** The plays that stay. */
export function keptPlays(events: PlayEvent[], out: LeaveOut): PlayEvent[] {
  if (out.size === 0) return events;
  const check = nameChecker();
  return events.filter((e) => {
    if (out.has(cleanupKey('all', e.artist))) return false;
    const hit = check(e);
    return !hit || !out.has(cleanupKey(hit.group, e.artist));
  });
}

import type { ArtistGenre, PlayEvent } from './types';

/**
 * Fictional demo dataset so the app is fully explorable before a real export
 * lands: ten invented years of listening (March 2012 to November 2022). Every
 * artist, track, album and listening figure below is invented. One demo artist
 * deliberately has no genre or origin, so the "Uncategorized" bucket and the
 * "no origin" share behave the way they will with real data. A long tail of
 * generated names gives the history the many-small-artists shape of a real one.
 */

interface DemoArtist {
  name: string;
  /** Fictional origin, same shape as MusicBrainz data. null = no origin on record. */
  origin: { country: string | null; area: string | null } | null;
  group: string | null; // null = stays uncategorized
  tags: string[];
  /** Hours per month in each calendar year, 2012 to 2022. 0 = not listened to that year. */
  levels: number[];
  /** First month heard (YYYY-MM); defaults to the January of the first year with a level. */
  start?: string;
  tracks: string[];
  albums: string[];
}

export const DEMO_MONTH_START = { year: 2012, month: 2 }; // March 2012, 0-based month
export const DEMO_MONTH_COUNT = 129; // through Nov 2022
const FIRST_YEAR = 2012;

//                                   2012  13    14    15    16   17    18    19    20    21    22
const DEMO_ARTISTS: DemoArtist[] = [
  {
    name: 'Senja Radio',
    origin: { country: 'ID', area: 'Jakarta, Indonesia' },
    group: 'Folk & acoustic',
    tags: ['indie folk', 'acoustic'],
    levels: [22, 24, 15, 7, 0.8, 4.2, 3.5, 4.5, 3, 3, 2.5],
    tracks: ['Kopi Pagi', 'Senja Drive', 'Golden Hour, Slow', 'Hujan di Kota'],
    albums: ['Kopi Pagi', 'Slow Weather'],
  },
  {
    name: 'Monochrome Club',
    origin: { country: 'GB', area: 'Manchester, United Kingdom' },
    group: 'Rock',
    tags: ['indie rock', 'alternative rock'],
    levels: [6, 9, 17, 13, 0.8, 3.5, 14.5, 9, 5, 3.5, 5],
    tracks: ['Velvet Static', 'Rooftop Letters', 'Grey Avenue', 'Last Train Out', 'Paper Skyline'],
    albums: ['Velvet Static', 'Grey Avenue'],
  },
  {
    name: 'Kota Lights',
    origin: { country: 'ID', area: 'Bandung, Indonesia' },
    group: 'Electronic',
    tags: ['synth-pop', 'electropop'],
    levels: [0, 6, 10, 26, 0.8, 4.3, 4, 6, 6, 9, 6],
    start: '2013-03',
    tracks: ['Neon Sahur', 'City of Sparks', 'Midnight Commute', 'Glass Boulevard'],
    albums: ['Neon Sahur', 'City of Sparks'],
  },
  {
    name: 'Pantai Ensemble',
    origin: { country: 'ID', area: 'Yogyakarta, Indonesia' },
    group: 'Folk & acoustic',
    tags: ['acoustic', 'folk'],
    levels: [0, 4, 8, 6, 1.0, 3.2, 2, 0, 0, 0, 0],
    start: '2013-08',
    tracks: ['Kartika', 'Tide Lines', 'Salt & Strings'],
    albums: ['Tide Lines'],
  },
  {
    name: 'Voltage Park',
    origin: { country: 'US', area: 'Austin, United States' },
    group: 'Rock',
    tags: ['rock', 'hard rock'],
    levels: [0, 0, 0, 4, 0.8, 4.3, 6, 3, 1.5, 0, 0],
    start: '2015-05',
    tracks: ['Overdrive', 'Midnight Sprint', 'Redline', 'Gravel Heart'],
    albums: ['Overdrive', 'Redline'],
  },
  {
    name: 'Arunika',
    origin: { country: 'ID', area: 'Surabaya, Indonesia' },
    group: 'Folk & acoustic',
    tags: ['singer-songwriter', 'acoustic'],
    levels: [0, 0, 0, 0, 0, 4, 8, 28, 29, 12, 4],
    start: '2017-09',
    tracks: ['Paper Boats', 'First Light', 'Harbor', 'Lantern Season', 'Small Hours'],
    albums: ['Paper Boats', 'First Light'],
  },
  {
    name: 'DJ Rantai',
    origin: { country: 'ID', area: 'Jakarta, Indonesia' },
    group: 'Electronic',
    tags: ['house', 'dance'],
    levels: [0, 0, 6, 10, 0.8, 4.3, 5, 7, 5, 2, 0],
    start: '2014-04',
    tracks: ['Bassline Carousel', 'Final Drop', 'Chain Reaction'],
    albums: ['Chain Reaction'],
  },
  {
    name: 'June Harbor',
    origin: { country: 'SE', area: 'Stockholm, Sweden' },
    group: 'Ambient & classical',
    tags: ['ambient', 'piano'],
    levels: [0, 0, 0, 0, 0, 0, 0, 2, 6, 18, 11],
    start: '2019-09',
    tracks: ['Tea at Dawn', 'Wool Sweater', 'Quiet Season', 'Snow on the Pier'],
    albums: ['Tea at Dawn', 'Quiet Season'],
  },
  {
    name: 'Lost Cartographer',
    origin: { country: null, area: null },
    group: null,
    tags: [],
    levels: [3, 3, 3, 3, 0.8, 3.8, 3, 3, 3, 3, 3],
    tracks: ['Unmapped', 'No Signal'],
    albums: [],
  },
  {
    name: 'Ayo Kelani',
    origin: { country: 'NG', area: 'Lagos, Nigeria' },
    group: 'Latin & world',
    tags: ['afrobeats', 'highlife'],
    levels: [0, 0, 0, 0, 0, 4.3, 6.5, 6, 8, 5, 6],
    start: '2017-06',
    tracks: ['Lagos Sunday', 'Palm Wine Light', 'Okada Dreams', 'Slow Burn Season'],
    albums: ['Lagos Sunday', 'Palm Wine Light'],
  },
  {
    name: 'Hoshizora Line',
    origin: { country: 'JP', area: 'Osaka, Japan' },
    group: 'Pop',
    tags: ['city pop', 'j-pop'],
    levels: [0, 0, 0, 0, 0.8, 4.1, 7, 3, 2, 1, 3],
    start: '2016-02',
    tracks: ['Last Train Pink', 'Night Window', 'Soda Summer'],
    albums: ['Night Window'],
  },
  {
    name: 'Mar e Sal',
    origin: { country: 'BR', area: 'Salvador, Brazil' },
    group: 'Latin & world',
    tags: ['bossa nova', 'mpb'],
    levels: [0, 0, 0, 0, 0, 0, 3, 6, 9, 7, 5],
    start: '2018-05',
    tracks: ['Maré Alta', 'Sal na Pele', 'Domingo Azul', 'Janela Aberta'],
    albums: ['Maré Alta', 'Domingo Azul'],
  },
  {
    name: 'Minseo Rae',
    origin: { country: 'KR', area: 'Seoul, South Korea' },
    group: 'Pop',
    tags: ['k-pop', 'dream pop'],
    levels: [0, 0, 0, 0, 0, 0, 0, 0, 2, 6, 19],
    start: '2020-10',
    tracks: ['Moonlit Bus', 'Cherry Static', 'Window Seat', 'Afterglow 3AM', 'Paper Crown'],
    albums: ['Moonlit Bus', 'Window Seat'],
  },
  {
    name: 'Maison Brume',
    origin: { country: 'FR', area: 'Lyon, France' },
    group: 'Jazz',
    tags: ['nu jazz', 'lounge'],
    levels: [0, 0, 3, 4, 0.8, 3.8, 2, 2, 3, 4, 3],
    start: '2014-09',
    tracks: ['Brume du Matin', 'Rue Calme', 'Cafe Noir'],
    albums: ['Brume du Matin'],
  },
  {
    name: 'Brick & Verse',
    origin: { country: 'US', area: 'Atlanta, United States' },
    group: 'Hip-hop',
    tags: ['hip hop', 'boom bap'],
    levels: [0, 0, 0, 0, 0, 0, 0, 0, 4, 8, 6],
    start: '2020-03',
    tracks: ['Concrete Lullaby', 'Fourth Floor', 'Stoop Philosophy', 'Late Rent'],
    albums: ['Concrete Lullaby'],
  },
  {
    name: 'Saffron Hollow',
    origin: { country: 'GB', area: 'Bristol, United Kingdom' },
    group: 'R&B & soul',
    tags: ['neo soul', 'r&b'],
    levels: [0, 0, 0, 5, 0.8, 4.2, 3, 4, 3, 2, 3],
    start: '2015-09',
    tracks: ['Amber Hours', 'Slow Orbit', 'Honey Static'],
    albums: ['Amber Hours'],
  },
];

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function demoMonthKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < DEMO_MONTH_COUNT; i++) {
    const y = DEMO_MONTH_START.year + Math.floor((DEMO_MONTH_START.month + i) / 12);
    const m = ((DEMO_MONTH_START.month + i) % 12) + 1;
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return keys;
}

/** The month that 34 new names arrive at once. */
const SPIKE_MONTH = '2016-04';

/** A long tail of invented small artists: deterministic syllable combinations. */
interface DemoFiller {
  name: string;
  track: string;
  /** Month index of the first play, and how many months it lasts. */
  start: number;
  life: number;
  /** Total minutes over the lifespan. */
  minutes: number;
}

const SYL = [
  'ba',
  'ko',
  'ri',
  'sel',
  'mu',
  'ta',
  'vel',
  'no',
  'dra',
  'fi',
  'lu',
  'pen',
  'ar',
  'zo',
  'ke',
  'shi',
  'wen',
  'ha',
  'jo',
  'mir',
  'tul',
  'ne',
  'qua',
  'be',
  'sor',
  'in',
  'pa',
  'del',
  'yu',
  'gra',
];
const SUFFIX = [
  'Quartet',
  'Club',
  'Collective',
  'Duo',
  'Choir',
  'Parade',
  'Trio',
  'Sound',
  'Orchestra',
  'Set',
];
const TRACK_A = ['Slow', 'Blue', 'Paper', 'Late', 'Open', 'Small', 'Quiet', 'Salt', 'Gold', 'Far'];
const TRACK_B = [
  'Window',
  'Rain',
  'Letter',
  'Static',
  'Garden',
  'Signal',
  'Harbor',
  'Morning',
  'Orbit',
  'Tape',
];

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

let fillerCache: DemoFiller[] | null = null;
function demoFillers(): DemoFiller[] {
  if (fillerCache) return fillerCache;
  const keys = demoMonthKeys();
  const spike = keys.indexOf(SPIKE_MONTH);
  const rnd = mulberry32(8675309);
  const used = new Set(DEMO_ARTISTS.map((a) => a.name));
  const names: string[] = [];
  while (names.length < 85) {
    const n = 2 + Math.floor(rnd() * 2);
    let w = '';
    for (let i = 0; i < n; i++) w += SYL[Math.floor(rnd() * SYL.length)];
    const name = `${cap(w)} ${SUFFIX[Math.floor(rnd() * SUFFIX.length)]}`;
    if (used.has(name)) continue;
    used.add(name);
    names.push(name);
  }
  // Month counts of first listens, to keep ordinary months to a few new names at most.
  const startsPer = new Map<number, number>();
  const out: DemoFiller[] = names.map((name, i) => {
    const track = `${TRACK_A[Math.floor(rnd() * TRACK_A.length)]} ${TRACK_B[Math.floor(rnd() * TRACK_B.length)]}`;
    if (i < 34) {
      startsPer.set(spike, (startsPer.get(spike) ?? 0) + 1);
      return { name, track, start: spike, life: 7 + Math.floor(rnd() * 6), minutes: 330 + rnd() * 190 };
    }
    let start = 0;
    for (let tries = 0; tries < 20; tries++) {
      start = i < 40 ? 0 : 1 + Math.floor(rnd() * (keys.length - 4));
      if (start !== spike && (startsPer.get(start) ?? 0) < 2) break;
    }
    startsPer.set(start, (startsPer.get(start) ?? 0) + 1);
    const life = 2 + Math.floor(rnd() * 10);
    return {
      name,
      track,
      start,
      life: Math.min(life, keys.length - start),
      minutes: 25 + rnd() * rnd() * 200,
    };
  });
  fillerCache = out;
  return out;
}

const TRACK_SPLIT = [0.4, 0.28, 0.2, 0.12, 0.08];

/** Hours per month for one artist in month index i (a month before the year ends leans toward next year). */
function levelAt(a: DemoArtist, key: string): number {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  const cur = a.levels[y - FIRST_YEAR] ?? 0;
  const next = a.levels[y + 1 - FIRST_YEAR];
  if (next === undefined || m < 11) return cur;
  return cur + (next - cur) * (m === 11 ? 0.25 : 0.5);
}

/** How much of a track a month should hold; the plays are drawn from these. */
interface PlannedTrack {
  month: string;
  artist: string;
  track: string;
  ms: number;
}

function demoPlan(): PlannedTrack[] {
  const keys = demoMonthKeys();
  const rnd = mulberry32(20261021);
  const monthFactor = keys.map(() => 0.92 + rnd() * 0.16);
  const aggs: PlannedTrack[] = [];
  for (const a of DEMO_ARTISTS) {
    const firstYear = a.levels.findIndex((v) => v > 0);
    const startKey = a.start ?? `${FIRST_YEAR + firstYear}-01`;
    const first = keys.indexOf(startKey < keys[0] ? keys[0] : startKey);
    keys.forEach((key, i) => {
      if (i < first) return;
      const lvl = levelAt(a, key);
      if (lvl <= 0) return;
      const ramp = i - first < 3 && first > 0 ? [0.4, 0.7, 0.9][i - first] : 1;
      const minutes = lvl * 60 * monthFactor[i] * ramp * (0.8 + rnd() * 0.4);
      const n = a.tracks.length;
      const norm = TRACK_SPLIT.slice(0, n).reduce((s, v) => s + v, 0);
      a.tracks.forEach((track, ti) => {
        const ms = Math.round((minutes * 60000 * TRACK_SPLIT[ti] * (0.85 + rnd() * 0.3)) / norm);
        if (ms > 0) aggs.push({ month: key, artist: a.name, track, ms });
      });
    });
  }
  for (const f of demoFillers()) {
    for (let k = 0; k < f.life; k++) {
      const i = f.start + k;
      if (i >= keys.length) break;
      const ms = Math.round((f.minutes / f.life) * 60000 * (0.6 + rnd() * 0.8));
      aggs.push({ month: keys[i], artist: f.name, track: f.track, ms });
    }
  }
  return aggs.sort((x, y) => (x.month < y.month ? -1 : x.month > y.month ? 1 : 0));
}

export const DEMO_GENRES: Record<string, ArtistGenre> = Object.fromEntries(
  DEMO_ARTISTS.filter((a) => a.group).map((a) => [
    a.name,
    {
      groups: [a.group as string],
      tags: a.tags,
      source: 'demo' as const,
      matchedName: a.name,
      origin: a.origin ?? undefined,
    },
  ]),
);

/** Forward-button share of plays per year, 2012 to 2022: high early on, lowest in 2018, then rising a little. */
const FWD_RATE = [0.41, 0.47, 0.42, 0.33, 0.29, 0.22, 0.18, 0.21, 0.25, 0.24, 0.27];
/** Share of plays begun by a click rather than by the song before ending, per year. */
const CHOSEN_RATE = [0.32, 0.3, 0.26, 0.22, 0.28, 0.3, 0.24, 0.2, 0.18, 0.22, 0.25];
/** Relative weight of each hour of the day; 21:00 is clearly the busiest. */
const HOUR_WEIGHT = [
  0.6, 0.3, 0.15, 0.1, 0.1, 0.2, 0.6, 1.2, 1.4, 1, 0.9, 1, 1.3, 1.1, 1, 1, 1.2, 1.6, 2.2, 3, 3.6, 5, 3.2, 1.4,
];
/** Years with a song on repeat for a week, and on how many evenings. */
const LOOPS: Record<number, number> = { 2013: 3, 2015: 4, 2018: 5, 2019: 2, 2021: 4 };
const DEMO_PLATFORMS = ['android', 'android', 'ios', 'windows', 'mac'];
const EVENT_TARGET = 48000;

/** Every song has one length, most of them between two and a half and five minutes. */
function songLength(track: string): number {
  const rnd = mulberry32([...track].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7));
  return Math.round(130_000 + ((rnd() + rnd() + rnd()) / 3) * 200_000);
}

let eventCache: PlayEvent[] | null = null;

/**
 * Fictional plays drawn from the plan: listening comes in sessions, mostly in the evening and at weekends, an
 * artist often stays on for a few songs, the forward share changes by year, and some songs run on repeat.
 * Seeded, so everyone sees the same demo.
 */
export function buildDemoEvents(): PlayEvent[] {
  if (eventCache) return eventCache;
  const albumOf = new Map<string, string>();
  for (const a of DEMO_ARTISTS)
    a.tracks.forEach((t, i) => {
      if (a.albums.length > 0) albumOf.set(`${a.name}\u0000${t}`, a.albums[i % a.albums.length]);
    });
  const rnd = mulberry32(777);
  const byMonth = new Map<string, PlannedTrack[]>();
  let totalMs = 0;
  for (const r of demoPlan()) {
    const list = byMonth.get(r.month);
    if (list) list.push(r);
    else byMonth.set(r.month, [r]);
    totalMs += r.ms;
  }
  const hourTotal = HOUR_WEIGHT.reduce((s, v) => s + v, 0);
  const pickHour = (): number => {
    let x = rnd() * hourTotal;
    for (let h = 0; h < 24; h++) {
      x -= HOUR_WEIGHT[h];
      if (x <= 0) return h;
    }
    return 21;
  };
  const pickRow = (rows: PlannedTrack[]): PlannedTrack => {
    let x = rnd() * rows.reduce((s, r) => s + r.ms, 0);
    for (const r of rows) if ((x -= r.ms) <= 0) return r;
    return rows[rows.length - 1];
  };

  const events: PlayEvent[] = [];
  for (const [key, rows] of byMonth) {
    const [y, m] = key.split('-').map(Number);
    const yi = y - FIRST_YEAR;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    /** Hours with a session in them, so two sessions never overlap. */
    const taken = new Set<number>();
    /** Adds one play that starts at `at` (ms) and returns when the next can start. */
    const play = (at: number, row: PlannedTrack, fwd: boolean, start: string, ms: number): number => {
      events.push({
        ts: new Date(at + ms).toISOString().slice(0, 19) + 'Z',
        artist: row.artist,
        track: row.track,
        ms,
        skipped: fwd && rnd() < 0.9,
        reasonEnd: fwd ? 'fwdbtn' : 'trackdone',
        reasonStart: start,
        album: albumOf.get(`${row.artist}\u0000${row.track}`) ?? null,
        shuffle: rnd() < 0.55,
        offline: rnd() < 0.06,
        platform: DEMO_PLATFORMS[Math.floor(rnd() * DEMO_PLATFORMS.length)],
      });
      return at + ms + 1000;
    };

    // One song on repeat over a few evenings in a row, 5 to 8 plays each time.
    if (m === 3 + ((y * 7) % 8) && LOOPS[y]) {
      const heavy = [...rows].sort((a, b) => b.ms - a.ms);
      const row = heavy[Math.floor(rnd() * 6)];
      for (let day = 2; day < 2 + LOOPS[y]; day++) {
        for (const h of [21, 22]) taken.add(day * 24 + h);
        let at = Date.UTC(y, m - 1, day, 22, Math.floor(rnd() * 20));
        const times = 5 + Math.floor(rnd() * 4);
        for (let c = 0; c < times; c++)
          at = play(at, row, false, c === 0 ? 'clickrow' : 'trackdone', songLength(row.track));
      }
    }

    let left = Math.round((rows.reduce((s, r) => s + r.ms, 0) / totalMs) * EVENT_TARGET);
    for (let tries = 0; left > 0 && tries < 4000; tries++) {
      const day = 1 + Math.floor(rnd() * days);
      // Fridays and Saturdays listen heaviest, midweek lighter.
      const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
      if (rnd() > (wd === 5 || wd === 6 ? 1 : wd === 0 ? 0.9 : 0.62)) continue;
      const hour = pickHour();
      const songs = Math.min(left, 3 + Math.floor(rnd() * 16));
      const hours = Array.from({ length: Math.ceil(songs / 15) + 1 }, (_, k) => day * 24 + hour + k);
      if (hours.some((h) => taken.has(h))) continue;
      hours.forEach((h) => taken.add(h));
      let at = Date.UTC(y, m - 1, day, hour, Math.floor(rnd() * 60));
      let row = pickRow(rows);
      for (let k = 0; k < songs; k++) {
        if (k > 0) {
          const same = rows.filter((r) => r.artist === row.artist);
          row = pickRow(rnd() < 0.45 ? same : rows);
        }
        const rate = Math.min(0.9, FWD_RATE[yi] + (row.artist === 'Voltage Park' ? 0.12 : 0));
        const fwd = rnd() < rate;
        const chosen = k === 0 || rnd() < CHOSEN_RATE[yi];
        const full = songLength(row.track);
        // Most skips come early and a few late.
        const ms = fwd ? Math.min(full, 3000 + Math.floor(-Math.log(1 - rnd()) * 32_000)) : full;
        at = play(at, row, fwd, chosen ? 'clickrow' : 'trackdone', ms);
      }
      left -= songs;
    }
  }
  eventCache = events.sort((x, y) => (x.ts < y.ts ? -1 : x.ts > y.ts ? 1 : 0));
  return eventCache;
}

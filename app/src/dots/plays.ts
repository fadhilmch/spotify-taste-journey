import type { PlayEvent } from '../data/types';
import { localIn, tsMs } from '../data/zone';

/** How a play ended, as the export records it. */
export const END = { unknown: 0, forward: 1, finished: 2, other: 3 } as const;

export interface Track {
  name: string;
  /** Index into `artists`. */
  artist: number;
}

/** One history in columns: one entry per play, oldest first. Every dot is an index into these. */
export interface Plays {
  count: number;
  /** Seconds since the Unix epoch, UTC. */
  sec: Uint32Array;
  /** What a clock in `zone` showed at that moment, as seconds, so the hour is (local % DAY) / 3600. */
  local: Uint32Array;
  ms: Uint32Array;
  /** Index into `artists`. */
  artist: Uint16Array | Uint32Array;
  /** Index into `tracks`. */
  track: Uint32Array;
  /** One of END per play. */
  end: Uint8Array;
  /** Artist names, most listened first. */
  artists: string[];
  /** Empty when the history has no track names. */
  tracks: Track[];
  zone: string;
}

const endOf = (reason: string | null) =>
  reason === null
    ? END.unknown
    : reason === 'fwdbtn'
      ? END.forward
      : reason === 'trackdone'
        ? END.finished
        : END.other;

/** Packs parsed plays into columns, with every clock time read in `zone`. */
export function packPlays(events: PlayEvent[], zone: string): Plays {
  const n = events.length;
  const time = Float64Array.from(events, (e) => tsMs(e.ts) / 1000);
  const order = Uint32Array.from(events, (_, i) => i);
  // An export is nearly always in order already, and checking is much cheaper than sorting.
  if (time.some((t, i) => i > 0 && t < time[i - 1])) order.sort((a, b) => time[a] - time[b] || a - b);

  const msByArtist = new Map<string, number>();
  for (const e of events) msByArtist.set(e.artist, (msByArtist.get(e.artist) ?? 0) + e.ms);
  const artists = [...msByArtist].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name]) => name);
  const artistAt = new Map(artists.map((name, i) => [name, i]));

  const out: Plays = {
    count: n,
    sec: new Uint32Array(n),
    local: new Uint32Array(n),
    ms: new Uint32Array(n),
    artist: new Uint32Array(n),
    track: new Uint32Array(n),
    end: new Uint8Array(n),
    artists,
    tracks: [],
    zone,
  };
  const toLocal = localIn(zone);
  const trackAt = artists.map(() => new Map<string, number>());
  for (let i = 0; i < n; i++) {
    const e = events[order[i]];
    const a = artistAt.get(e.artist)!;
    let t = trackAt[a].get(e.track);
    if (t === undefined) {
      trackAt[a].set(e.track, (t = out.tracks.length));
      out.tracks.push({ name: e.track, artist: a });
    }
    out.sec[i] = time[order[i]];
    out.local[i] = toLocal(out.sec[i] * 1000) / 1000;
    out.ms[i] = e.ms;
    out.artist[i] = a;
    out.track[i] = t;
    out.end[i] = endOf(e.reasonEnd);
  }
  return out;
}

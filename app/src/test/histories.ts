import type { PlayEvent } from '../data/types';
import { computeFacts } from '../dots/facts';
import { packPlays } from '../dots/plays';

export const event = (at: string, artist: string, track = 'Song', ms = 200_000): PlayEvent => ({
  ts: at,
  artist,
  track,
  ms,
  skipped: false,
  reasonEnd: 'trackdone',
  reasonStart: 'trackdone',
  album: 'Album',
  shuffle: false,
  offline: false,
  platform: null,
});

interface Shape {
  plays: number;
  days: number;
  artists?: number;
  start?: string;
  /** The older export: no endings, no albums. */
  legacy?: boolean;
}

/** Evenly spread made-up plays, mostly in the evening, with a few artists on top. The same every time. */
export function history({
  plays,
  days,
  artists = 40,
  start = '2015-01-01',
  legacy = false,
}: Shape): PlayEvent[] {
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const t0 = Date.parse(`${start}T00:00:00Z`);
  const out: PlayEvent[] = [];
  for (let i = 0; i < plays; i++) {
    const day = Math.floor((i / plays) * days);
    const hour = 8 + Math.floor(16 * Math.sqrt(rnd()));
    const a = Math.floor(artists * rnd() ** 3);
    const e = event(
      new Date(t0 + ((day * 24 + hour) * 60 + rnd() * 60) * 60_000).toISOString(),
      `Artist ${a}`,
      `Song ${a}-${Math.floor(rnd() * 8)}`,
      5_000 + Math.floor(rnd() * 300_000),
    );
    if (legacy)
      Object.assign(e, { reasonEnd: null, reasonStart: null, skipped: null, album: null, shuffle: null });
    else if (rnd() < 0.3) e.reasonEnd = 'fwdbtn';
    out.push(e);
  }
  return out;
}

export const factsOf = (events: PlayEvent[], zone = 'UTC') => computeFacts(packPlays(events, zone));

/** The histories every view has to survive. */
export const EDGES: Array<[string, PlayEvent[]]> = [
  ['one play', history({ plays: 1, days: 1 })],
  ['20 plays in a week', history({ plays: 20, days: 7, artists: 5 })],
  ['one month', history({ plays: 900, days: 30 })],
  ['one artist', history({ plays: 1500, days: 500, artists: 1 })],
  ['a legacy year', history({ plays: 5000, days: 365, legacy: true })],
  ['15 years', history({ plays: 30_000, days: 5478, artists: 2500 })],
  ['300,000 plays', history({ plays: 300_000, days: 4000, artists: 6000 })],
];

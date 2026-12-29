import React from 'react';
import { dayText, fmtHours, num, searchArtists, type Facts } from '../dots/facts';
import { useAppStore } from '../state/store';
import { PeriodStrip } from './PeriodStrip';
import { Button } from './primitives';
import { periodOf, useLight } from './useHistory';

const FIRST = 20;

interface Item {
  id: number;
  plays: number;
  ms: number;
}

/** Plays and time per artist and per track inside the chosen period. */
function totals({ plays, months }: Facts, period: readonly [number, number] | null) {
  const from = period ? months[period[0]].from : 0;
  const to = period ? months[period[1]].to : plays.count;
  const add = (size: number, of: ArrayLike<number>) => {
    const n = new Uint32Array(size);
    const ms = new Float64Array(size);
    for (let i = from; i < to; i++) {
      n[of[i]]++;
      ms[of[i]] += plays.ms[i];
    }
    const out: Item[] = [];
    for (let id = 0; id < size; id++) if (n[id]) out.push({ id, plays: n[id], ms: ms[id] });
    return out.sort((a, b) => b.ms - a.ms);
  };
  return { artists: add(plays.artists.length, plays.artist), tracks: add(plays.tracks.length, plays.track) };
}

/** What did you play most in a period? A ranked list with bars is the plainest answer, so that is what this is. */
export function LibraryView({ facts }: { facts: Facts }) {
  const { plays, firstPlay, lastPlay } = facts;
  const setLook = useAppStore((s) => s.setLook);
  const explore = useAppStore((s) => s.explore);
  const light = useLight(facts);
  const all = React.useMemo(() => totals(facts, light.months), [facts, light.months]);
  const [query, setQuery] = React.useState('');
  const picked = light.artist;

  const artists = React.useMemo(() => {
    if (!query.trim()) return all.artists;
    const hits = new Set(searchArtists(plays.artists, query, Infinity));
    return all.artists.filter((a) => hits.has(a.id));
  }, [all, plays, query]);
  const tracks =
    picked === null ? all.tracks : all.tracks.filter((t) => plays.tracks[t.id].artist === picked);

  return (
    <div className="tj-page">
      <header className="tj-ask">
        <h2>What did you play most?</h2>
        <p>
          Artists and tracks by hours, for all time or for the period you choose. Pick an artist to see its
          tracks.
        </p>
      </header>
      <PeriodStrip
        facts={facts}
        value={light.months}
        onChange={(p) => setLook({ period: p && periodOf(facts, p) })}
      />
      <label className="tj-zone">
        Find an artist
        <input type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="tj-library">
        <section aria-labelledby="tj-lib-artists">
          <h3 id="tj-lib-artists">
            {num(artists.length)} {artists.length === 1 ? 'artist' : 'artists'}
          </h3>
          <Ranked
            key={`${query}${light.months}`}
            items={artists}
            most={all.artists[0]?.ms ?? 1}
            name={(a) => plays.artists[a.id]}
            detail={(a) => {
              const [a0, a1] = [firstPlay[a.id], lastPlay[a.id]].map((i) =>
                dayText(plays.local[i]).slice(-4),
              );
              return a0 === a1 ? `heard in ${a0}` : `heard ${a0} to ${a1}`;
            }}
            on={picked}
            onPick={(a) => setLook({ artist: picked === a.id ? null : plays.artists[a.id] })}
          />
        </section>
        <section aria-labelledby="tj-lib-tracks">
          <h3 id="tj-lib-tracks">
            {num(tracks.length)} {tracks.length === 1 ? 'track' : 'tracks'}
            {picked !== null && ` by ${plays.artists[picked]}`}
          </h3>
          {picked !== null && (
            <div className="tj-ranges">
              <Button onClick={() => explore({})}>See {plays.artists[picked]} in Explore</Button>
              <Button variant="ghost" onClick={() => setLook({ artist: null })}>
                All tracks
              </Button>
            </div>
          )}
          <Ranked
            key={`${picked}${light.months}`}
            items={tracks}
            most={tracks[0]?.ms ?? 1}
            name={(t) => plays.tracks[t.id].name}
            detail={(t) => (picked === null ? plays.artists[plays.tracks[t.id].artist] : null)}
          />
        </section>
      </div>
    </div>
  );
}

function Ranked({
  items,
  most,
  name,
  detail,
  on,
  onPick,
}: {
  items: Item[];
  most: number;
  name: (i: Item) => string;
  detail: (i: Item) => string | null;
  on?: number | null;
  onPick?: (i: Item) => void;
}) {
  const [shown, setShown] = React.useState(FIRST);
  if (!items.length) return <p className="tj-note">Nothing here for this period.</p>;
  return (
    <>
      <ol className="tj-ranked">
        {items.slice(0, shown).map((item, k) => {
          const extra = detail(item);
          const body = (
            <>
              <span className="tj-ranked-n">{k + 1}</span>
              <span className="tj-ranked-name">
                {name(item)}
                {extra && <em>{extra}</em>}
              </span>
              <span className="tj-ranked-val">
                {fmtHours(item.ms / 60000)}
                <em>
                  {num(item.plays)} {item.plays === 1 ? 'play' : 'plays'}
                </em>
              </span>
              <i style={{ width: `${(item.ms / most) * 100}%` }} />
            </>
          );
          return (
            <li key={item.id}>
              {onPick ? (
                <button type="button" aria-pressed={on === item.id} onClick={() => onPick(item)}>
                  {body}
                </button>
              ) : (
                <div>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      {items.length > shown && (
        <Button variant="ghost" className="mt-3" onClick={() => setShown(shown + 50)}>
          Show {Math.min(50, items.length - shown)} more
        </Button>
      )}
    </>
  );
}

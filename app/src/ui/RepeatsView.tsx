import React from 'react';
import { REPEAT_DAYS, repeats, type Repeat } from '../data/repeats';
import { DAY, dayText, plural, type Facts } from '../dots/facts';
import { useAppStore } from '../state/store';
import { Button } from './primitives';
import { useSize } from './useSize';

const ROWS = 12;
/** Fewer plays than this in a week is just a song you like. */
const LEAST = 5;
/** Height of a row's dots. */
const H = 60;

/** Which songs did you play over and over? The days around each track's busiest week, one dot per play. */
export function RepeatsView({ facts }: { facts: Facts }) {
  const { plays } = facts;
  const { local, tracks, artists } = plays;
  const [box, { w }] = useSize<HTMLSpanElement>({ w: 900, h: 400 });
  const explore = useAppStore((s) => s.explore);
  const openDay = useAppStore((s) => s.openDay);
  const rows = React.useMemo(
    () =>
      repeats(facts, LEAST)
        .slice(0, ROWS)
        .sort((a, b) => a.from - b.from),
    [facts],
  );
  const [on, setOn] = React.useState<number | null>(null);

  if (!rows.length)
    return (
      <div className="tj-page">
        <header className="tj-ask">
          <h2>Which songs did you play over and over?</h2>
          <p>
            No track in this history was played {LEAST} times within {REPEAT_DAYS} days.
          </p>
        </header>
      </div>
    );

  const [before, after] = w < 480 ? [14, 28] : [28, 56];
  const dayW = w / (before + after);
  const byCount = rows.reduce((a, b) => (b.count > a.count ? b : a));
  const chosen = rows.find((r) => r.track === on) ?? byCount;
  const name = (r: Repeat) => tracks[r.track].name;
  const artist = (r: Repeat) => artists[tracks[r.track].artist];
  const dayOf = (i: number) => Math.floor(local[i] / DAY);

  // Plays of each row by day, counted from the first day of its busiest week.
  const byDay = rows.map((r) => {
    const out = new Map<number, number>();
    for (const i of r.plays) {
      const d = dayOf(i) - dayOf(r.from);
      if (d >= -before && d < after) out.set(d, (out.get(d) ?? 0) + 1);
    }
    return out;
  });
  const most = Math.max(...byDay.flatMap((m) => [...m.values()]));
  // One dot size for all rows: the largest at which the fullest day still fits.
  let dot = Math.min(9, dayW - 1);
  while (dot > 1 && Math.ceil(most / Math.floor((dayW - 1) / dot)) * dot > H) dot -= 0.25;
  const cols = Math.max(1, Math.floor((dayW - 1) / dot));
  const x = (day: number) => (day + before) * dayW;

  return (
    <div className="tj-page">
      <header className="tj-ask">
        <h2>Which songs did you play over and over?</h2>
        <p>
          The {rows.length} tracks with the most plays in {REPEAT_DAYS} days in a row, oldest first. Every dot
          is one play, stacked by day. The rows are lined up on the first day of that week, so you can see
          what came before it and how long it went on.
        </p>
      </header>
      <ol className="tj-repeats">
        {rows.map((r, k) => (
          <li key={r.track}>
            <button type="button" aria-pressed={r === chosen} onClick={() => setOn(r.track)}>
              <span className="tj-repeats-name">
                <strong>{name(r)}</strong> {artist(r)}
                <em>
                  {plural(r.count, 'play')} from {dayText(local[r.from])}
                </em>
              </span>
              <span className="tj-repeats-row" ref={k === 0 ? box : undefined} style={{ height: H }}>
                <svg width={w} height={H} aria-hidden="true">
                  <rect x={x(0)} width={dayW * REPEAT_DAYS} height={H} />
                  {[...byDay[k]].flatMap(([day, n]) =>
                    Array.from({ length: n }, (_, j) => (
                      <circle
                        key={`${day} ${j}`}
                        className={day >= 0 && day < REPEAT_DAYS ? 'is-peak' : undefined}
                        cx={x(day) + ((j % cols) + 0.5) * dot}
                        cy={H - (Math.floor(j / cols) + 0.5) * dot}
                        r={Math.max(0.6, dot / 2 - 0.4)}
                      />
                    )),
                  )}
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="tj-repeats-axis" aria-hidden="true">
        <span>{before / 7} weeks before</span>
        <span style={{ left: `${(before / (before + after)) * 100}%` }}>the week</span>
        <span>{after / 7} weeks after</span>
      </p>
      <p className="tj-lead" role="status">
        <strong>{name(chosen)}</strong> by {artist(chosen)}: {plural(chosen.count, 'play')} from{' '}
        {dayText(local[chosen.from])} to {dayText(local[chosen.to])}, out of{' '}
        {plural(chosen.plays.length, 'play')} in all.
      </p>
      <div className="tj-ranges">
        <Button onClick={() => explore({ artist: artist(chosen) })}>
          Light up {artist(chosen)} in Explore
        </Button>
        <Button variant="ghost" onClick={() => openDay(Math.floor(local[chosen.from] / DAY))}>
          Open {dayText(local[chosen.from])}
        </Button>
      </div>
    </div>
  );
}

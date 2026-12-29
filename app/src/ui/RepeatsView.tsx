import React from 'react';
import { REPEAT_DAYS, repeats, type Repeat } from '../data/repeats';
import { DAY, dayText, plural, type Facts } from '../dots/facts';
import { timeTicks } from '../dots/layouts';
import { useAppStore } from '../state/store';
import { Button } from './primitives';
import { useSize } from './useSize';

const ROWS = 12;
/** Fewer plays than this in a week is just a song you like. */
const LEAST = 5;
const WEEK = REPEAT_DAYS * DAY;

/** Which songs did you play over and over, and when? One line of weeks per track, all on one scale. */
export function RepeatsView({ facts }: { facts: Facts }) {
  const { plays } = facts;
  const { local, tracks, artists } = plays;
  const [box, { w }] = useSize<HTMLDivElement>({ w: 900, h: 400 });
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

  const t0 = local[0] - (local[0] % DAY);
  const t1 = local[plays.count - 1] + DAY;
  const x = (sec: number) => ((sec - t0) / (t1 - t0)) * w;
  const weeks = Math.ceil((t1 - t0) / WEEK);
  const colW = Math.max(1.5, Math.min(24, w / weeks - 0.5));
  const H = 52;
  const byCount = rows.reduce((a, b) => (b.count > a.count ? b : a));
  const most = Math.max(...rows.map((r) => r.count));
  const chosen = rows.find((r) => r.track === on) ?? byCount;
  const name = (r: Repeat) => tracks[r.track].name;
  const artist = (r: Repeat) => artists[tracks[r.track].artist];
  const cols = (r: Repeat) => {
    // Weeks are counted from the start of the busiest seven days, so that peak shows at its full height.
    const by = new Map<number, number>();
    for (const i of r.plays) {
      const k = Math.floor((local[i] - local[r.from]) / WEEK);
      by.set(k, (by.get(k) ?? 0) + 1);
    }
    return [...by].map(([k, n]) => ({ sec: local[r.from] + k * WEEK, n, peak: k === 0 }));
  };

  return (
    <div className="tj-page">
      <header className="tj-ask">
        <h2>Which songs did you play over and over?</h2>
        <p>
          The {rows.length} tracks with the most plays in any {REPEAT_DAYS} days, in the order it happened.
          Each bar is one week of that track, all on the same scale.
        </p>
      </header>
      <div className="tj-repeats" ref={box}>
        <ol>
          {rows.map((r) => {
            const at = x(local[r.from]);
            const flip = at > w * 0.6;
            return (
              <li key={r.track}>
                <button type="button" aria-pressed={r === chosen} onClick={() => setOn(r.track)}>
                  <span className="tj-repeats-name">
                    <strong>{name(r)}</strong> {artist(r)}
                  </span>
                  <span className="tj-repeats-row" style={{ height: H }}>
                    <svg width={w} height={H} aria-hidden="true">
                      {cols(r).map((c) => (
                        <rect
                          key={c.sec}
                          className={c.peak ? 'is-peak' : undefined}
                          x={Math.max(0, x(c.sec))}
                          width={colW}
                          y={H - (c.n / most) * (H - 4)}
                          height={(c.n / most) * (H - 4)}
                        />
                      ))}
                    </svg>
                    <span
                      className="tj-repeats-peak"
                      style={flip ? { right: w - at + 6 } : { left: at + colW + 6 }}
                    >
                      {r.count} plays, {dayText(local[r.from])}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="tj-brush-years" aria-hidden="true">
          {timeTicks(t0, t1, w).map((t) => (
            <span key={t.sec} style={{ left: x(t.sec) }}>
              {t.text}
            </span>
          ))}
        </div>
      </div>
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

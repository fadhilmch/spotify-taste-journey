import React from 'react';
import { hoursText, type Facts } from '../dots/facts';
import { placesOf, ranking, type Ranking } from '../data/ranks';
import { useAppStore } from '../state/store';
import { Button } from './primitives';
import { useSize } from './useSize';

const ORDINAL = ['', '1st', '2nd', '3rd'];
const nth = (n: number) => ORDINAL[n] ?? `${n}th`;

/** Narrow screens turn the chart: periods run down and ranks run across, so names keep their room. */
const TURN = 760;
/** Height of the thickest ribbon. */
const BAR = 24;

/** Who was on top, and how did it change? One ribbon per artist, as thick as the hours. */
export function RanksView({ facts }: { facts: Facts }) {
  const [box, { w }] = useSize<HTMLDivElement>({ w: 1000, h: 480 });
  const turned = w < TURN;
  const room = turned ? (w < 480 ? 3 : 5) : 8;
  const data = React.useMemo(() => ranking(facts, room), [facts, room]);
  const { columns, unit } = data;
  const top = Math.max(...columns.map((c) => c.ranks.length));
  const { artists } = facts.plays;
  const explore = useAppStore((s) => s.explore);

  // Starts on the artist with the most places, so the first look already shows how to follow one.
  const steady = React.useMemo(() => {
    const seen = new Map<number, number>();
    for (const c of columns) for (const r of c.ranks) seen.set(r.artist, (seen.get(r.artist) ?? 0) + 1);
    return [...seen].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
  }, [columns]);
  // Kept by name, and only while the artist has a place in the chart: a narrow screen shows fewer ranks.
  const [picked, setPicked] = React.useState<string | null>(null);
  const [hover, setHover] = React.useState<number | null>(null);
  const ranked = (a: number) => columns.some((c) => c.ranks.some((r) => r.artist === a));
  const wanted = picked === null ? -1 : artists.indexOf(picked);
  const chosen = ranked(wanted) ? wanted : steady;
  const on = hover ?? chosen;
  const [moved, setFocus] = React.useState<readonly [number, number]>([0, 0]);
  const focus = columns[moved[0]]?.ranks[moved[1]] ? moved : [columns.findIndex((c) => c.ranks.length), 0];

  const places = placesOf(data, chosen);
  const n = columns.length;
  const most = Math.max(...columns.flatMap((c) => c.ranks.map((r) => r.hours)));
  const rowH = turned ? 76 : 60;
  const head = turned ? 24 : 44;
  const side = turned ? 52 : 34;
  const along = turned ? rowH : (w - side) / n;
  const across = turned ? (w - side) / top : rowH;
  const h = head + (turned ? n * along : top * across);
  const at = (c: number, rank: number) =>
    turned
      ? { x: side + (rank - 0.5) * across, y: head + (c + 0.25) * along }
      : { x: side + (c + 0.5) * along, y: head + (rank - 0.8) * across };
  const thick = (hours: number) => 2 + (BAR - 2) * (hours / most);
  const barHalf = turned ? 0 : along * 0.2;

  const move = (e: React.KeyboardEvent, c: number, k: number) => {
    const step = {
      ArrowLeft: turned ? [0, -1] : [-1, 0],
      ArrowRight: turned ? [0, 1] : [1, 0],
      ArrowUp: turned ? [-1, 0] : [0, -1],
      ArrowDown: turned ? [1, 0] : [0, 1],
    }[e.key];
    if (!step) return;
    e.preventDefault();
    const nc = Math.max(0, Math.min(n - 1, c + step[0]));
    const nk = Math.max(0, Math.min(columns[nc].ranks.length - 1, k + step[1]));
    if (nk < 0) return;
    setFocus([nc, nk]);
    box.current?.querySelector<HTMLElement>(`[data-at="${nc}-${nk}"]`)?.focus();
  };

  return (
    <div className="tj-page">
      <header className="tj-ask">
        <h2>
          Who was on top, {unit} by {unit}?
        </h2>
        <p>
          The {top === 1 ? 'most played artist' : `${top} most played artists`} of every {unit}, first place{' '}
          {turned ? 'on the left' : 'at the top'}. A thicker ribbon means more hours. A ribbon ends when the
          artist leaves the top {top}.
        </p>
      </header>
      <p className="tj-lead" role="status">
        <strong>{artists[chosen]}</strong>: {places.map((p) => `${nth(p.rank)} in ${p.label}`).join(', ')}.
      </p>
      <div className="tj-ranks" ref={box} style={{ height: h }} onPointerLeave={() => setHover(null)}>
        <svg width={w} height={h} aria-hidden="true">
          {columns.slice(1).flatMap((c, k) =>
            c.ranks.flatMap((r) => {
              const before = columns[k].ranks.find((x) => x.artist === r.artist);
              return before ? [ribbon(before, r, k)] : [];
            }),
          )}
        </svg>
        {columns.map((c, k) => (
          <p
            key={c.label}
            className="tj-ranks-when"
            style={
              turned
                ? { left: 0, top: at(k, 1).y - 10 }
                : { left: at(k, 1).x - along / 2, top: 0, width: along }
            }
          >
            {turned ? c.label.replace(/^(\w{3,}) (\d\d)(\d\d)$/, '$1 \u2019$3') : c.label}
            {c.part && !turned && <span>{c.part}</span>}
          </p>
        ))}
        {Array.from({ length: top }, (_, k) => (
          <p
            key={k}
            className="tj-ranks-nth"
            style={
              turned
                ? { left: at(0, k + 1).x - across / 2, top: 0, width: across }
                : { left: 0, top: at(0, k + 1).y - 9 }
            }
          >
            {nth(k + 1)}
          </p>
        ))}
        {columns.flatMap((c, k) =>
          c.ranks.map((r, i) => {
            const p = at(k, r.rank);
            const width = turned ? across - 6 : along - 4;
            return (
              <button
                key={`${k}-${i}`}
                type="button"
                data-at={`${k}-${i}`}
                className={'tj-ranks-name' + (r.artist === on ? ' is-on' : '')}
                style={{ left: p.x - width / 2, top: p.y - BAR / 2, width }}
                tabIndex={focus[0] === k && focus[1] === i ? 0 : -1}
                aria-pressed={r.artist === chosen}
                aria-label={`${c.label}, ${nth(r.rank)}: ${artists[r.artist]}, ${hoursText(r.hours)}`}
                title={`${artists[r.artist]}, ${hoursText(r.hours)}`}
                onClick={() => setPicked(artists[r.artist])}
                onFocus={() => setFocus([k, i])}
                onKeyDown={(e) => move(e, k, i)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(r.artist)}
              >
                <i>
                  <b style={{ width: turned ? '70%' : barHalf * 2, height: thick(r.hours) }} />
                </i>
                <span>{artists[r.artist]}</span>
              </button>
            );
          }),
        )}
      </div>
      <div className="tj-ranges">
        <Button onClick={() => explore({ arrangement: 'lifelines', artist: artists[chosen] })}>
          Follow {artists[chosen]} in Explore
        </Button>
      </div>
      {columns.some((c) => c.part) && (
        <p className="tj-note">
          {columns
            .filter((c) => c.part)
            .map((c) => `${c.label} counts ${c.part}`)
            .join(', ')}
          , because your history covers only that part.
        </p>
      )}
      <RanksTable data={data} artists={artists} top={top} />
    </div>
  );

  function ribbon(a: Ranking['columns'][0]['ranks'][0], b: typeof a, k: number) {
    const p = at(k, a.rank);
    const q = at(k + 1, b.rank);
    const [ta, tb] = [thick(a.hours) / 2, thick(b.hours) / 2];
    const cls = a.artist === on ? 'is-on' : undefined;
    const key = `${k}-${a.artist}`;
    if (turned) {
      const mid = (p.y + q.y) / 2;
      return (
        <path
          key={key}
          className={cls}
          style={{ strokeWidth: ta + tb }}
          d={`M${p.x} ${p.y}C${p.x} ${mid} ${q.x} ${mid} ${q.x} ${q.y}`}
          fill="none"
          data-line=""
        />
      );
    }
    const [x0, x1] = [p.x + barHalf, q.x - barHalf];
    const mid = (x0 + x1) / 2;
    const [y0, y1] = [p.y, q.y];
    return (
      <path
        key={key}
        className={cls}
        d={`M${x0} ${y0 - ta}C${mid} ${y0 - ta} ${mid} ${y1 - tb} ${x1} ${y1 - tb}V${y1 + tb}C${mid} ${y1 + tb} ${mid} ${y0 + ta} ${x0} ${y0 + ta}Z`}
      />
    );
  }
}

function RanksTable({ data, artists, top }: { data: Ranking; artists: string[]; top: number }) {
  return (
    <details className="tj-numbers">
      <summary>These numbers as a table</summary>
      <div className="dot-table" tabIndex={0} role="region" aria-label="Ranks">
        <table>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              {data.columns.map((c) => (
                <th key={c.label} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: top }, (_, k) => (
              <tr key={k}>
                <th scope="row">{k + 1}</th>
                {data.columns.map((c) => (
                  <td key={c.label}>
                    {c.ranks[k] ? `${artists[c.ranks[k].artist]}, ${hoursText(c.ranks[k].hours)}` : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

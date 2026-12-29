import React from 'react';
import type { RiverData } from '../data/habits';
import { fitName, nameWidth, placeLabels } from './riverLabels';
import { nameColors } from './theme';
import { useSize } from './useSize';

const T = 12;
const B = 12;
const YEAR_W = 34;

/** Smooth path along vertical points using midpoint quadratic curves. */
function curve(pts: Array<[number, number]>, move = true): string {
  let d = `${move ? 'M' : 'L'}${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return `${d}L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
}

/**
 * The top artists as a river, time running downward. Each band's width is that artist's minutes in
 * the month (smoothed). Every year's most played artist has a colour and a name, tied by a line to the
 * band's widest point; the runners-up stay grey.
 */
export function River({ data }: { data: RiverData }) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const clip = `tj-river-clip-${React.useId().replace(/:/g, '')}`;
  const n = data.months.length;
  const y = (i: number) => T + (i / (n - 1)) * (H - T - B);

  const nameMax = W < 460 ? 104 : 180;
  // Names stand in one column on the right, so the river gets all the rest of the width.
  const nameW = Math.min(nameMax, Math.max(0, ...data.leaders.map(nameWidth)));
  const nameX = W - nameW;
  const room = Math.max(0, nameX - 22 - YEAR_W);
  const cx = YEAR_W + room / 2;
  const sums = data.months.map((_, i) => data.bands.reduce((t, b) => t + b.minutes[i], 0));
  const k = room / Math.max(1, ...sums);

  const edges = data.bands.map(() => ({ lo: [] as number[], hi: [] as number[] }));
  data.months.forEach((_, i) => {
    let run = cx - (sums[i] * k) / 2;
    data.bands.forEach((b, j) => {
      edges[j].lo.push(run);
      run += b.minutes[i] * k;
      edges[j].hi.push(run);
    });
  });

  const byTotal = data.bands.filter((b) => data.leaders.includes(b.artist)).sort((a, b) => b.total - a.total);
  const colors = nameColors(byTotal.map((b) => b.artist));

  // Tie each name to its band's widest month.
  const labels = placeLabels(
    data.bands.flatMap((b, j) => {
      if (!colors.has(b.artist)) return [];
      const at = b.minutes.indexOf(Math.max(...b.minutes));
      return [{ artist: b.artist, y: y(at), px: (edges[j].lo[at] + edges[j].hi[at]) / 2, py: y(at) }];
    }),
    T + 6,
    H - B - 2,
  );

  return (
    <div ref={ref} className="tj-fill">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="tj-river-svg"
        role="img"
        aria-label={`A river of your listening from ${data.months[0]} to ${data.months[n - 1]}. ${data.bands
          .map((b) => b.artist)
          .join(', ')} are the bands.`}
      >
        <defs>
          <clipPath id={clip}>
            <rect x="0" y="0" width={W} height={H} className="tj-river-reveal" />
          </clipPath>
        </defs>
        {data.months.map((m, i) =>
          m.endsWith('-01') ? (
            <g key={m}>
              <line className="tj-grid-line" x1={YEAR_W} x2={nameX - 22} y1={y(i)} y2={y(i)} />
              <text x={0} y={y(i) + 4} className="tj-axis">
                {m.slice(0, 4)}
              </text>
            </g>
          ) : null,
        )}
        <g clipPath={`url(#${clip})`}>
          {data.bands.map((b, j) => {
            const l = edges[j].lo.map((v, i): [number, number] => [v, y(i)]);
            const r = edges[j].hi.map((v, i): [number, number] => [v, y(i)]).reverse();
            return (
              <path
                key={b.artist}
                className="tj-river-band"
                d={`${curve(l)}${curve(r, false)}Z`}
                style={{ fill: colors.get(b.artist) ?? 'var(--rule)' }}
              />
            );
          })}
        </g>
        {labels.map((l) => (
          <g key={l.artist} className="tj-river-name">
            <path d={`M${nameX - 4} ${l.y} H${nameX - 16} L${l.px} ${l.py}`} />
            <circle cx={l.px} cy={l.py} r={3} />
            <text x={nameX} y={l.y + 4}>
              {fitName(l.artist, nameMax)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

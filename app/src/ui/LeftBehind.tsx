import { fmtHours, monthLabel } from '../data/stats';
import type { HabitBeat } from '../data/habits';
import { useSize } from './useSize';

const ROW = 46;

/** Artists gone quiet: one row each on a shared time axis, so the silence after the last play is visible. */
export function LeftBehind({ gone }: { gone: NonNullable<HabitBeat['gone']> }) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const rows = gone.slice(0, Math.max(3, Math.floor((H - 4) / ROW)));
  const rowH = Math.min(72, (H - 4) / rows.length);
  const n = gone[0].minutes.length;
  const x = (i: number) => (i / Math.max(1, n - 1)) * W;
  return (
    <div ref={ref} className="tj-fill">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="tj-flow-chart"
        role="img"
        aria-label={`Hours per month for the artists you left behind: ${rows
          .map((r) => `${r.artist}, ${fmtHours(r.total)}, last played ${monthLabel(r.lastMonth).label}`)
          .join('; ')}.`}
      >
        {rows.map((r, j) => {
          const base = (j + 1) * rowH;
          const h = rowH - 22;
          const max = Math.max(...r.minutes);
          const end = r.minutes.findLastIndex((v) => v > 0);
          const area = r.minutes
            .slice(0, end + 1)
            .map((v, i) => `L${x(i).toFixed(1)} ${(base - (v / max) * h).toFixed(1)}`)
            .join('');
          return (
            <g key={r.artist}>
              <line className="tj-grid-line" x1={0} x2={W} y1={base} y2={base} />
              <path className="tj-gone" d={`M0 ${base}${area}L${x(end).toFixed(1)} ${base}Z`} />
              <text className="tj-gone-name" x={0} y={base - rowH + 15}>
                {r.artist}
              </text>
              <text className="tj-axis" x={W} y={base - rowH + 15} textAnchor="end">
                {fmtHours(r.total)}, last {monthLabel(r.lastMonth).label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

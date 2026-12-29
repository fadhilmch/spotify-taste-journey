import React from 'react';
import { QUIET_HOURS, type HourYear } from '../data/stats';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** Year by hour. Each row is shaded within its own year, so a light year is as readable as a heavy one. */
export function HourHeat({ rows, zone }: { rows: HourYear[]; zone: string }) {
  const [at, setAt] = React.useState<{ y: number; h: number } | null>(null);
  const max = Math.max(...rows.flatMap((r) => r.share));
  const isQuiet = (r: HourYear, h: number) =>
    r.quietFrom !== null && (h - r.quietFrom + 24) % 24 < QUIET_HOURS;
  const hovered = at ? rows[at.y] : null;
  return (
    <div className="tj-heat">
      <table onPointerLeave={() => setAt(null)}>
        <caption className="sr-only">
          Share of each year&apos;s minutes by hour of the day, in {zone}. Hours in the year&apos;s quietest
          six are marked.
        </caption>
        <thead>
          <tr>
            <td />
            {HOURS.map((h) => (
              <th key={h} scope="col">
                <span aria-hidden="true">{h % 6 === 0 ? h : ''}</span>
                <span className="sr-only">{hh(h)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, y) => (
            <tr key={r.year}>
              <th scope="row">{r.year}</th>
              {HOURS.map((h) => (
                <td
                  key={h}
                  className={isQuiet(r, h) ? 'quiet' : undefined}
                  style={{ ['--v' as string]: `${Math.round((r.share[h] / max) * 100)}%` }}
                  onPointerEnter={() => setAt({ y, h })}
                >
                  <span className="sr-only">
                    {(r.share[h] * 100).toFixed(1)}%{isQuiet(r, h) ? ', quietest six' : ''}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tj-heat-key" aria-hidden="true">
        {at && hovered ? (
          <span>
            {hovered.year}, {hh(at.h)} to {hh((at.h + 1) % 24)}: {(hovered.share[at.h] * 100).toFixed(1)}% of
            the year
          </span>
        ) : (
          <>
            <span>
              <i className="ramp" /> less to more of that year
            </span>
            <span>
              <i className="quiet" /> quietest six hours
            </span>
          </>
        )}
        <span className="zone">Hours in {zone}</span>
      </p>
    </div>
  );
}

import { worldShapes, WORLD_W } from '../data/geo';
import type { CountryMapData } from '../data/habits';

/** Country shapes without Antarctica (ISO 010), and the view box that fits them. */
export const LAND = worldShapes().shapes.filter((s) => s.id !== '010');
export const MAP_H = 430;

export const shade = (share: number) =>
  `color-mix(in oklab, var(--signal) ${Math.round(22 + 78 * share)}%, var(--paper-2))`;

/**
 * Country-level map: land shaded by share of minutes, top countries ranked underneath. Origin, not
 * where you listened. Without data it is the blank map that a lookup would fill.
 */
export function CountryMap({ data }: { data?: CountryMapData }) {
  const byId = new Map(data?.countries.map((c) => [c.id, c]));
  const max = data?.countries[0]?.minutes ?? 1;
  const longest = data ? Math.max(data.countries[0].share, data.unplacedShare) : 1;
  const top = data?.countries.slice(0, 6) ?? [];
  const label = data
    ? `World map shaded by minutes per artist origin country. Biggest: ${top.map((c) => `${c.name} ${c.share}%`).join(', ')}. ${data.unplacedShare}% of minutes are not placed.`
    : 'A blank world map. No artist countries are known yet.';
  return (
    <div className="tj-cmap">
      <svg
        className="tj-world tj-cmap-svg"
        viewBox={`60 0 ${WORLD_W - 100} ${MAP_H}`}
        role="img"
        aria-label={label}
      >
        {LAND.map((s) => {
          const c = byId.get(s.id);
          return (
            <path
              key={s.id}
              className="tj-world-land"
              d={s.d}
              style={c ? { fill: shade(Math.sqrt(c.minutes / max)) } : undefined}
            />
          );
        })}
      </svg>
      {data && (
        <ol className="tj-cmap-top">
          {top.map((c) => (
            <li key={c.id}>
              <span>{c.name}</span>
              <i style={{ width: `${(c.share / longest) * 100}%` }} />
              <b>{c.share}%</b>
            </li>
          ))}
          <li className="none">
            <span>Not placed</span>
            <i style={{ width: `${(data.unplacedShare / longest) * 100}%` }} />
            <b>{data.unplacedShare}%</b>
          </li>
        </ol>
      )}
    </div>
  );
}

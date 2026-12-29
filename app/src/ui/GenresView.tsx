import React from 'react';
import { layerPath, stackRows } from '../lib/streamArea';
import { filterToMonths, fmtHours, rangeMonthKeys, topTracks } from '../data/stats';
import type { MonthBucket, PlayAggregate } from '../data/types';
import { useAppStore } from '../state/store';
import { YearAxis } from './JourneyView';
import { GROUP_COLORS } from './theme';
import { Section } from './primitives';

const UNC = '__uncategorized__';
const STREAM_W = 960;
const STREAM_H = 320;
const HATCH = 'repeating-linear-gradient(45deg, var(--rule) 0 3px, var(--paper-2) 3px 6px)';

interface GroupRow {
  group: string;
  minutes: number;
  artists: Array<{ name: string; minutes: number; topTrack: string | null }>;
}

/**
 * Genres: the mix of what you listen to, and how it moves over time.
 * The stream shows each group's share of monthly minutes; the rows below
 * open to reveal the artists and songs behind a group. Groups are broad
 * buckets from MusicBrainz community tags - they are not a physical axis
 * and not measured sound. Unmatched minutes stay visibly uncategorized.
 */
export function GenresView({ months, aggs }: { months: MonthBucket[]; aggs: PlayAggregate[] }) {
  const genres = useAppStore((s) => s.genres);
  const genresAreDemo = useAppStore((s) => s.genresAreDemo);
  const matchState = useAppStore((s) => s.matchState);
  const source = useAppStore((s) => s.source);
  const range = useAppStore((s) => s.range);
  const [open, setOpen] = React.useState<string | null>(null);

  const rangeKeys = React.useMemo(() => rangeMonthKeys(months, range), [months, range]);
  const rangedMonths = React.useMemo(() => months.filter((m) => rangeKeys.has(m.key)), [months, rangeKeys]);
  const rangedAggs = React.useMemo(() => filterToMonths(aggs, rangeKeys), [aggs, rangeKeys]);
  const gated = source === 'export' && matchState === 'idle';

  /** Primary group per artist (first group wins, same rule as everywhere). */
  const primaryOf = React.useCallback(
    (artist: string): string | null => genres[artist]?.groups[0] ?? null,
    [genres],
  );

  // Stream series: per month, share of minutes per group.
  const layers = React.useMemo(() => {
    const groupSet = new Set<string>();
    const rows = rangedMonths.map((m) => {
      const rec: Record<string, number> = { month: m.key } as never;
      let total = 0;
      for (const a of aggs) {
        if (a.month !== m.key) continue;
        total += a.ms;
        const g = primaryOf(a.artist);
        if (g) {
          groupSet.add(g);
          rec[g] = (rec[g] ?? 0) + a.ms;
        } else rec[UNC] = (rec[UNC] ?? 0) + a.ms;
      }
      const t = Math.max(1, total);
      for (const k of Object.keys(rec)) if (k !== 'month') rec[k] = (rec[k] as number) / t;
      return rec;
    });
    const keys = Object.keys(GROUP_COLORS).filter((g) => groupSet.has(g));
    if (rows.some((r) => (r[UNC] as number) > 0)) keys.push(UNC);
    return stackRows(rows, keys);
  }, [rangedMonths, aggs, primaryOf]);

  // Group rows for browsing.
  const rows = React.useMemo((): GroupRow[] => {
    const byGroup = new Map<string, Map<string, number>>();
    const trackAgg = new Map<string, PlayAggregate[]>();
    for (const a of rangedAggs) {
      const g = primaryOf(a.artist) ?? UNC;
      if (!byGroup.has(g)) byGroup.set(g, new Map());
      const m = byGroup.get(g)!;
      m.set(a.artist, (m.get(a.artist) ?? 0) + a.ms / 60000);
      if (!trackAgg.has(a.artist)) trackAgg.set(a.artist, []);
      trackAgg.get(a.artist)!.push(a);
    }
    const out: GroupRow[] = [];
    for (const [group, artistMap] of byGroup) {
      const artists = [...artistMap.entries()]
        .map(([name, minutes]) => ({
          name,
          minutes,
          topTrack: topTracks(trackAgg.get(name) ?? [], 1)[0]?.name ?? null,
        }))
        .sort((a, b) => b.minutes - a.minutes);
      out.push({ group, minutes: artists.reduce((s, a) => s + a.minutes, 0), artists });
    }
    out.sort((a, b) => (a.group === UNC ? 1 : b.group === UNC ? -1 : b.minutes - a.minutes));
    return out;
  }, [rangedAggs, primaryOf]);

  const totalMin = rows.reduce((s, r) => s + r.minutes, 0);
  const xs = rangedMonths.map((_, i) =>
    rangedMonths.length <= 1 ? STREAM_W / 2 : (i / (rangedMonths.length - 1)) * STREAM_W,
  );

  const swatch = (g: string) => (g === UNC ? HATCH : GROUP_COLORS[g]);

  return (
    <>
      <Section
        id="tj-stream-h"
        title={'How the mix of genres moves'}
        aside={<>Share of each month&apos;s minutes{genresAreDemo ? ', demo' : ''}</>}
      >
        {gated ? (
          <p className="tj-note">Enable the lookup above to see your genre mix.</p>
        ) : (
          <>
            <svg
              className="tj-stream"
              viewBox={`0 0 ${STREAM_W} ${STREAM_H}`}
              preserveAspectRatio="none"
              role="img"
              aria-label="Stream of genre share per month"
            >
              {layers.map((layer) => {
                const g = layer.key;
                const d = layerPath(layer.points, xs, STREAM_H);
                return g === UNC ? (
                  <path key={g} d={d} fill="url(#tj-hatch)" />
                ) : (
                  <path key={g} d={d} className="tj-stream-layer" style={{ fill: swatch(g) }} />
                );
              })}
              <defs>
                <pattern
                  id="tj-hatch"
                  width="7"
                  height="7"
                  patternTransform="rotate(45)"
                  patternUnits="userSpaceOnUse"
                >
                  <rect width="7" height="7" style={{ fill: 'var(--paper-2)' }} />
                  <rect width="3" height="7" style={{ fill: 'var(--rule)' }} />
                </pattern>
              </defs>
            </svg>
            <YearAxis months={rangedMonths.map((m) => m.key)} />
            <div className="tj-stream-legend">
              {layers.map((l) => (
                <span key={`lg-${l.key}`}>
                  <i className="tj-spectrum-swatch" style={{ background: swatch(l.key) }} />
                  {l.key === UNC ? 'Uncategorized' : l.key}
                </span>
              ))}
            </div>
            <p className="tj-note">Genre tags are metadata written by people, not measured sound.</p>
          </>
        )}
      </Section>

      {!gated && (
        <Section id="tj-browse-h" title={'Browse the genres'} aside={<>{fmtHours(totalMin)}</>}>
          <div>
            {rows.map((r) => {
              const isOpen = open === r.group;
              const share = Math.round((r.minutes / Math.max(1, totalMin)) * 100);
              return (
                <div key={r.group} className="tj-spectrum-row">
                  <button
                    type="button"
                    className="tj-spectrum-btn"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : r.group)}
                  >
                    <span className="tj-spectrum-swatch" style={{ background: swatch(r.group) }} />
                    <span className="tj-spectrum-name">
                      {r.group === UNC ? 'Uncategorized' : r.group}
                    </span>{' '}
                    <span className="tj-spectrum-share">
                      {share}%, {fmtHours(r.minutes)}
                    </span>
                    <span className="tj-spectrum-caret" aria-hidden="true">
                      &#9656;
                    </span>
                  </button>
                  {isOpen && (
                    <div className="tj-spectrum-detail">
                      <ol className="tj-mini">
                        {r.artists.slice(0, 10).map((a, i) => (
                          <li key={a.name}>
                            <span className="tj-rank">{i + 1}</span>
                            <span className="tj-mini-name">
                              {a.name}
                              {a.topTrack && <em>most played: {a.topTrack}</em>}
                            </span>
                            <span className="tj-mini-val">{fmtHours(a.minutes)}</span>
                          </li>
                        ))}
                      </ol>
                      {r.group === UNC && (
                        <p className="tj-note">
                          No genre match. Left here on purpose, never guessed.
                          {genresAreDemo ? ' Demo data keeps one artist here deliberately.' : ''}
                        </p>
                      )}
                      {r.artists.length > 10 && (
                        <p className="tj-note">Showing the 10 most played of {r.artists.length} artists.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="tj-note">
            {genresAreDemo
              ? 'Demo genres are invented. With a real export, groups come from MusicBrainz community tags (CC BY-NC-SA, credited), matched per artist name only.'
              : 'Groups come from MusicBrainz community tags (CC BY-NC-SA), matched per artist name only. An artist sits under their first matching group.'}
          </p>
        </Section>
      )}
    </>
  );
}

import React from 'react';
import { filterToMonths, fmtHours, rangeMonthKeys, topTracks } from '../data/stats';
import { countryForAlpha2, WORLD_W, type CountryShape } from '../data/geo';
import type { MonthBucket, PlayAggregate } from '../data/types';
import { useAppStore } from '../state/store';
import { normalizeArtistName } from '../data/genreService';
import { CollectionImport } from './CollectionImport';
import { LAND, MAP_H } from './CountryMap';
import { labelPins, pinRadius } from './mapLabels';
import { OptInGate } from './OptIn';
import { useSize } from './useSize';
import { Card, CardAside, Section } from './primitives';

const MS_PER_MIN = 60000;

interface CountryPin {
  country: string;
  shape: CountryShape;
  minutes: number; // real minutes, not ms
  artists: Array<{ name: string; minutes: number }>;
}

/**
 * World: where your artists come from, on a real world map rendered fully
 * offline (bundled Natural Earth 110m). One pin per origin COUNTRY at the
 * country's centroid - it means "artists you play are from here", never
 * where you listened.
 */
export function MapView({ months, aggs }: { months: MonthBucket[]; aggs: PlayAggregate[] }) {
  const genres = useAppStore((s) => s.genres);
  const origins = useAppStore((s) => s.origins);
  const genresAreDemo = useAppStore((s) => s.genresAreDemo);
  const matchState = useAppStore((s) => s.matchState);
  const source = useAppStore((s) => s.source);
  const range = useAppStore((s) => s.range);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [mapRef, { w: mapPx }] = useSize<SVGSVGElement>();
  // Map units per CSS pixel: tap targets stay 44 px across and labels stay 12 px at any width.
  const unit = WORLD_W / mapPx;

  const rangeKeys = React.useMemo(() => rangeMonthKeys(months, range), [months, range]);
  const rangedAggs = React.useMemo(() => filterToMonths(aggs, rangeKeys), [aggs, rangeKeys]);

  const { pins, noOrigin } = React.useMemo(() => {
    const byCountry = new Map<string, CountryPin>();
    const noOrigin = new Map<string, number>();
    for (const a of rangedAggs) {
      const g = genres[a.artist];
      const origin = origins[normalizeArtistName(a.artist)] ?? g?.origin;
      const shape = countryForAlpha2(origin?.country);
      const min = a.ms / MS_PER_MIN;
      if (shape) {
        let pin = byCountry.get(shape.id);
        if (!pin) {
          pin = { country: shape.name, shape, minutes: 0, artists: [] };
          byCountry.set(shape.id, pin);
        }
        pin.minutes += min;
        const prev = pin.artists.find((x) => x.name === a.artist);
        if (prev) prev.minutes += min;
        else pin.artists.push({ name: a.artist, minutes: min });
      } else {
        noOrigin.set(a.artist, (noOrigin.get(a.artist) ?? 0) + min);
      }
    }
    const pins = [...byCountry.values()];
    for (const pin of pins) pin.artists.sort((x, y) => y.minutes - x.minutes);
    pins.sort((a, b) => b.minutes - a.minutes);
    return {
      pins,
      noOrigin: [...noOrigin.entries()]
        .map(([artist, minutes]) => ({ artist, minutes }))
        .sort((a, b) => b.minutes - a.minutes),
    };
  }, [rangedAggs, genres, origins]);

  const maxMin = pins[0]?.minutes ?? 1;
  const sel = pins.find((p) => p.shape.id === selected) ?? null;
  // Most played track per artist of the selected country.
  const selTopTrack = React.useMemo(() => {
    const out = new Map<string, string>();
    if (!sel) return out;
    const names = new Set(sel.artists.map((a) => a.name));
    const byArtist = new Map<string, PlayAggregate[]>();
    for (const x of rangedAggs) {
      if (!names.has(x.artist)) continue;
      const list = byArtist.get(x.artist);
      if (list) list.push(x);
      else byArtist.set(x.artist, [x]);
    }
    for (const [name, list] of byArtist) {
      const t = topTracks(list, 1)[0];
      if (t) out.set(name, t.name);
    }
    return out;
  }, [sel, rangedAggs]);
  const hasCollection = Object.keys(origins).length > 0;
  const lookupDone = matchState === 'done' || hasCollection;
  const gated = source === 'export' && matchState === 'idle' && !hasCollection;

  const labels = labelPins(
    pins.map((p) => ({
      id: p.shape.id,
      name: p.country,
      x: p.shape.centroid[0],
      y: p.shape.centroid[1],
      r: pinRadius(p.minutes / maxMin, unit),
    })),
    unit,
    WORLD_W,
    MAP_H,
  );

  return (
    <>
      {source === 'export' && <OptInGate what={hasCollection ? 'Genres' : 'World map and genres'} plural />}
      {source === 'export' && <CollectionImport />}

      <Section
        id="tj-world-h"
        title={'Where your music comes from'}
        aside={<>{genresAreDemo ? 'Demo origins' : 'Origins from MusicBrainz (CC0)'}</>}
      >
        {gated ? (
          <p className="tj-note">
            Load a collection file or enable the lookup above to place your artists on the map.
          </p>
        ) : (
          <>
            <svg
              ref={mapRef}
              className="tj-world"
              viewBox={`0 0 ${WORLD_W} ${MAP_H}`}
              role="group"
              aria-label="World map with one pin per artist origin country"
            >
              {LAND.map((s) => (
                <path key={s.id} className="tj-world-land" d={s.d} />
              ))}
              {pins.map((p) => {
                const r = pinRadius(p.minutes / maxMin, unit);
                const [cx, cy] = p.shape.centroid;
                return (
                  <g key={p.shape.id}>
                    <circle
                      className="tj-world-hit"
                      cx={cx}
                      cy={cy}
                      r={Math.max(r, 22 * unit)}
                      tabIndex={0}
                      role="button"
                      aria-label={`${p.country}: ${p.artists.length} artist${p.artists.length === 1 ? '' : 's'}, ${fmtHours(p.minutes)}`}
                      onClick={() => setSelected(selected === p.shape.id ? null : p.shape.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelected(selected === p.shape.id ? null : p.shape.id);
                        }
                      }}
                    />
                    <circle
                      className={'tj-world-pin' + (selected === p.shape.id ? ' is-sel' : '')}
                      cx={cx}
                      cy={cy}
                      r={r}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
              {labels.map((l) => (
                <text
                  key={`label-${l.id}`}
                  className="tj-world-label"
                  x={l.x}
                  y={l.y}
                  textAnchor={l.anchor}
                  style={{ fontSize: 12 * unit, strokeWidth: 3.5 * unit }}
                >
                  {l.name}
                </text>
              ))}
            </svg>

            {sel && (
              <Card
                role="status"
                animated={false}
                title={sel.country}
                aside={<CardAside>{fmtHours(sel.minutes)}</CardAside>}
              >
                <ol className="tj-mini">
                  {sel.artists.map((a, i) => (
                    <li key={a.name}>
                      <span className="tj-rank">{i + 1}</span>
                      <span className="tj-mini-name">
                        {a.name}
                        <em>most played: {selTopTrack.get(a.name) ?? 'n/a'}</em>
                      </span>
                      <span className="tj-mini-val">{fmtHours(a.minutes)}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            )}

            <div className="tj-country-list" role="list" aria-label="Origins by country">
              {pins.map((p) => (
                <button
                  key={`row-${p.shape.id}`}
                  type="button"
                  className={'tj-country-row' + (selected === p.shape.id ? ' is-sel' : '')}
                  onClick={() => setSelected(selected === p.shape.id ? null : p.shape.id)}
                >
                  <span className="tj-country-name">{p.country}</span>
                  <span className="tj-country-meta">
                    {p.artists.length} artist{p.artists.length === 1 ? '' : 's'}, {fmtHours(p.minutes)}
                  </span>
                </button>
              ))}
            </div>

            <p className="tj-note">
              Each circle sits at the centre of a country and means artists you play come from there, never
              where you listened. Its area follows your hours in this range.
              {genresAreDemo
                ? ' Origins are invented demo data.'
                : ' Origins come from MusicBrainz; nothing about your plays leaves this device.'}
            </p>

            {noOrigin.length > 0 && (
              <details className="tj-note">
                <summary>
                  {noOrigin.length} artist{noOrigin.length === 1 ? '' : 's'} with no origin
                  {lookupDone ? ' on record' : ' yet; the lookup is not finished'}
                </summary>
                <ol className="tj-mini" style={{ marginTop: 8 }}>
                  {noOrigin.slice(0, 12).map((a) => (
                    <li key={a.artist}>
                      <span className="tj-mini-name">{a.artist}</span>
                      <span className="tj-mini-val">{fmtHours(a.minutes)}</span>
                    </li>
                  ))}
                </ol>
                No origin is guessed. These stay off the map until MusicBrainz has one.
              </details>
            )}
          </>
        )}
      </Section>
    </>
  );
}

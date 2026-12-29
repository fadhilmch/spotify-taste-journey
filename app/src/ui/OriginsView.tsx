import React from 'react';
import { genreMix, type GenreRow } from '../data/genreMix';
import { DotStage } from '../dots/DotStage';
import { hoursText, num, pct, plural, shortMonth, type Facts } from '../dots/facts';
import { ARRANGE, TONE, type Homes, type Size } from '../dots/layouts';
import { isNarrow } from '../dots/scenes';
import { UNCATEGORIZED } from '../dots/paint';
import { useAppStore } from '../state/store';
import { CollectionImport } from './CollectionImport';
import { OptInGate } from './OptIn';
import { Button, Section } from './primitives';
import { GROUP_COLORS, OTHER_COLOR } from './theme';
import { useGenreOf, useHomes } from './useHistory';

/** Where are your artists from, and which genres came and went? Both need MusicBrainz, a file or the demo. */
export function OriginsView({ facts }: { facts: Facts }) {
  const source = useAppStore((s) => s.source);
  const hasCollection = useAppStore((s) => Object.keys(s.origins).length > 0);
  const hasGenres = useAppStore((s) => Object.keys(s.genres).length > 0);
  const homes = useHomes(facts);
  return (
    <div className="dots tj-page">
      <header className="tj-ask">
        <h2>Where do your artists come from, and what do they play?</h2>
        <p>
          {source === 'demo'
            ? 'Countries and genres in the demo are invented.'
            : 'An export does not say. MusicBrainz, a public music encyclopedia, often does.'}
        </p>
      </header>
      {source === 'export' && <OptInGate what={hasCollection ? 'Genres' : 'Countries and genres'} plural />}
      {homes.countries.length > 0 && <Countries facts={facts} homes={homes} />}
      {hasGenres && <Genres facts={facts} />}
      {source === 'export' && <CollectionImport />}
    </div>
  );
}

function Countries({ facts, homes }: { facts: Facts; homes: Homes }) {
  const explore = useAppStore((s) => s.explore);
  const demo = useAppStore((s) => s.genresAreDemo);
  const [picked, setPicked] = React.useState<string | null>(null);
  const { artistPlays, artistHours, plays } = facts;

  const { rows, placed } = React.useMemo(() => {
    const rows = homes.countries.map((c, k) => ({
      id: c.id,
      name: c.name,
      at: k,
      plays: 0,
      hours: 0,
      artists: [] as number[],
    }));
    let placed = 0;
    homes.of.forEach((k, a) => {
      if (k < 0) return;
      placed += artistPlays[a];
      rows[k].plays += artistPlays[a];
      rows[k].hours += artistHours[a];
      rows[k].artists.push(a);
    });
    return { rows: rows.sort((a, b) => b.plays - a.plays), placed };
  }, [homes, artistPlays, artistHours]);
  const sel = rows.find((r) => r.id === picked) ?? null;

  const draw = React.useCallback(
    ({ w, h, dpr }: Size) => {
      const tone = Uint8Array.from(plays.artist, (a) =>
        sel ? (homes.of[a] === sel.at ? TONE.hot : TONE.dim) : homes.of[a] < 0 ? TONE.dim : TONE.base,
      );
      return ARRANGE.map(
        facts,
        { plot: { x: 40, y: 8, w: w - 40, h: h - 12 }, dpr, narrow: isNarrow(w), homes },
        tone,
      );
    },
    [facts, plays, homes, sel],
  );
  return (
    <Section
      id="tj-countries-h"
      title="Where your artists come from"
      aside={demo ? 'Demo countries' : 'Countries from MusicBrainz (CC0)'}
    >
      <p className="tj-note">
        Every dot is a play, gathered at the country its artist is from. That is never where you listened.{' '}
        {pct(placed / plays.count)} of plays have a known country.
      </p>
      <div className="tj-mapbox">
        <DotStage
          facts={facts}
          draw={draw}
          pace={700}
          onPick={(i) => {
            const k = homes.of[plays.artist[i]];
            setPicked(k < 0 ? null : homes.countries[k].id);
          }}
        />
      </div>
      <div className="tj-key" role="group" aria-label="Countries. Pick one to light only its plays">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r === sel}
            onClick={() => setPicked(r === sel ? null : r.id)}
          >
            {r.name} <span>{num(r.plays)}</span>
          </button>
        ))}
      </div>
      {sel && (
        <div role="status">
          <p className="tj-lead">
            <strong>{sel.name}</strong>: {plural(sel.plays, 'play')}, {hoursText(sel.hours)}, from{' '}
            {plural(sel.artists.length, 'artist')}.
          </p>
          <ArtistChips facts={facts} artists={sel.artists} onPick={(artist) => explore({ artist })} />
        </div>
      )}
    </Section>
  );
}

/** The first artists of a group; each opens in Explore. */
function ArtistChips({
  facts,
  artists,
  onPick,
}: {
  facts: Facts;
  artists: number[];
  onPick: (name: string) => void;
}) {
  return (
    <ul className="tj-chips" aria-label="Most played artists here">
      {artists.slice(0, 8).map((a) => (
        <li key={a}>
          <button type="button" className="tj-linkbtn" onClick={() => onPick(facts.plays.artists[a])}>
            {facts.plays.artists[a]}
          </button>{' '}
          {hoursText(facts.artistHours[a])}
        </li>
      ))}
      {artists.length > 8 && <li>and {num(artists.length - 8)} more</li>}
    </ul>
  );
}

function Genres({ facts }: { facts: Facts }) {
  const genreOf = useGenreOf();
  const explore = useAppStore((s) => s.explore);
  const demo = useAppStore((s) => s.genresAreDemo);
  const mix = React.useMemo(() => genreMix(facts, genreOf), [facts, genreOf]);
  const [open, setOpen] = React.useState<string | null | undefined>(undefined);
  const most = Math.max(...mix.rows.flatMap((r) => r.shares));
  const nameOf = (r: GenreRow) => r.group ?? UNCATEGORIZED;
  const when = (s: number) => shortMonth(facts.months[mix.steps[s]]);
  const last = mix.steps.length - 1;
  return (
    <Section
      id="tj-genres-h"
      title="Which genres came and went"
      aside={demo ? 'Demo genres' : 'Tags from MusicBrainz (CC BY-NC-SA 3.0)'}
    >
      <p className="tj-note">
        Each row is a genre group. Height is its share of the hours in that {mix.unit}, on one scale for all
        rows, so rows can be compared. Pick a row to see its artists.
      </p>
      <ol className="tj-genres">
        {mix.rows.map((r) => {
          const peak = r.shares.indexOf(Math.max(...r.shares));
          const color = r.group ? GROUP_COLORS[r.group] : OTHER_COLOR;
          return (
            <li key={nameOf(r)}>
              <button
                type="button"
                aria-expanded={open === r.group}
                aria-label={`${nameOf(r)}: ${pct(r.hours / facts.hours)} of all hours, highest from ${when(peak)} at ${pct(r.shares[peak])}`}
                onClick={() => setOpen(open === r.group ? undefined : r.group)}
              >
                <span className="tj-genres-name">
                  <i style={{ background: color }} />
                  <strong>{nameOf(r)}</strong> {pct(r.hours / facts.hours)}
                </span>
                <span className="tj-genres-row" aria-hidden="true">
                  {r.shares.map((v, s) => (
                    <i
                      key={s}
                      style={{ height: `${(v / most) * 100}%`, background: color }}
                      title={`${when(s)}: ${pct(v)}`}
                    />
                  ))}
                </span>
                <span className="tj-genres-peak">
                  up to {pct(r.shares[peak])}, {when(peak)}
                </span>
              </button>
              {open === r.group && (
                <div className="tj-genres-open">
                  {r.group === null && (
                    <p className="tj-note">No genre match. These are left here on purpose, never guessed.</p>
                  )}
                  <ArtistChips facts={facts} artists={r.artists} onPick={(artist) => explore({ artist })} />
                  <Button
                    variant="ghost"
                    onClick={() => explore({ colour: 'genre', key: nameOf(r), artist: null, period: null })}
                  >
                    See {nameOf(r)} in Explore
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="tj-genres-axis" aria-hidden="true">
        <span>{when(0)}</span>
        <span>{when(last)}</span>
      </p>
      <p className="tj-note">
        Tags are written by people, not measured from sound. An artist counts under the first group that its
        tags match.
      </p>
    </Section>
  );
}

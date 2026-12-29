import React from 'react';
import '../styles/dots.css';
import { ArtistSearch } from '../dots/ArtistSearch';
import { DotStage, playLines } from '../dots/DotStage';
import { DAY, dayText, hoursText, monthRange, num, pct, plural, type Facts } from '../dots/facts';
import { ARRANGE, TONE, type Arrangement, type Layout, type Size } from '../dots/layouts';
import { isNarrow } from '../dots/scenes';
import { TONE_COLORS, coloursFor, paint, type Colour, type KeyEntry } from '../dots/paint';
import { useAppStore } from '../state/store';
import { PeriodStrip } from './PeriodStrip';
import { Button, Chip } from './primitives';
import { periodOf, useGenreOf, useHomes, useLight } from './useHistory';
import { ZoneSelect } from './ZoneSelect';

/** Each arrangement is there to answer one question. */
export const ARRANGEMENTS: Array<{ id: Arrangement; label: string; question: string; how: string }> = [
  {
    id: 'field',
    label: 'Date and hour',
    question: 'When do you listen?',
    how: 'Left to right is the date, top to bottom the hour of the day. A dense patch means many plays.',
  },
  {
    id: 'months',
    label: 'Months',
    question: 'How much, month by month?',
    how: 'One column per month. Height is the number of plays.',
  },
  {
    id: 'week',
    label: 'Week',
    question: 'What does a week look like?',
    how: 'Each row is a weekday, from midnight to midnight. Height is the number of plays, on one scale for all rows.',
  },
  {
    id: 'length',
    label: 'Length',
    question: 'How long does a play last?',
    how: 'One column for every ten seconds of playing time. Plays you cut short stand on the left.',
  },
  {
    id: 'artists',
    label: 'Artists',
    question: 'Who gets your plays?',
    how: 'One disc per artist, from most hours to fewest. The area is the number of plays.',
  },
  {
    id: 'lifelines',
    label: 'Lifelines',
    question: 'When did each artist come and go?',
    how: 'One row per artist, the first you found at the top. A line runs from the first play to the last, and gets thicker where plays are dense.',
  },
  {
    id: 'map',
    label: 'Countries',
    question: 'Where do your artists come from?',
    how: 'One disc per country, on the map. This is where artists are from, never where you listened.',
  },
];

const COLOURS: Record<Colour, string> = {
  none: 'One colour',
  ending: 'How the play ended',
  known: 'New or known artist',
  genre: 'Genre',
};

/** Rows shown in the table before the rest is summed up in a line. */
const TABLE_ROWS = 200;

export function ExploreView({ facts }: { facts: Facts }) {
  const look = useAppStore((s) => s.look);
  const setLook = useAppStore((s) => s.setLook);
  const setView = useAppStore((s) => s.setView);
  const homes = useHomes(facts);
  const genreOf = useGenreOf();
  const light = useLight(facts);
  const hasGenres = useAppStore((s) => Object.keys(s.genres).length > 0);
  const hasMap = homes.countries.length > 0;

  const choices = ARRANGEMENTS.filter((a) => a.id !== 'map' || hasMap);
  const arrangement: Arrangement = look.arrangement === 'map' && !hasMap ? 'field' : look.arrangement;
  const now = ARRANGEMENTS.find((a) => a.id === arrangement)!;
  const colours = React.useMemo(() => coloursFor(facts, hasGenres), [facts, hasGenres]);
  const colour = colours.includes(look.colour) ? look.colour : 'none';
  const painted = React.useMemo(() => paint(facts, colour, light, genreOf), [facts, colour, light, genreOf]);

  const [layout, setLayout] = React.useState<Layout | null>(null);
  const { tone } = painted;
  const draw = React.useCallback(
    ({ w, h, dpr }: Size) =>
      ARRANGE[arrangement](
        facts,
        { plot: { x: 48, y: 12, w: w - 64, h: h - 40 }, dpr, narrow: isNarrow(w), homes },
        tone,
      ),
    [facts, arrangement, tone, homes],
  );
  const [pinned, setPinned] = React.useState<{ facts: Facts; play: number } | null>(null);
  const pin = pinned?.facts === facts ? pinned.play : null;

  const kindOf = (i: number) => {
    if (colour !== 'known' && colour !== 'genre') return null;
    return painted.key.find((k) => k.tone === painted.tone[i])?.id ?? null;
  };
  const lit = light.artist !== null || light.months !== null || light.key !== null;
  const what = [
    light.artist !== null ? facts.plays.artists[light.artist] : null,
    light.months ? monthRange(facts.months[light.months[0]], facts.months[light.months[1]]) : null,
    light.key,
  ].filter(Boolean);

  return (
    <div className="dots tj-explore">
      <div className="tj-ranges" role="group" aria-label="Arrange the plays by">
        {choices.map((a) => (
          <Chip key={a.id} on={a.id === now.id} onClick={() => setLook({ arrangement: a.id })}>
            {a.label}
          </Chip>
        ))}
      </div>
      <header className="tj-ask">
        <h2>{now.question}</h2>
        <p>{now.how}</p>
      </header>

      <div className="tj-tools">
        <ArtistSearch
          facts={facts}
          selected={light.artist}
          onSelect={(a) => setLook({ artist: a === null ? null : facts.plays.artists[a] })}
        />
        <label className="tj-zone">
          Colour
          <select value={colour} onChange={(e) => setLook({ colour: e.target.value as Colour, key: null })}>
            {colours.map((c) => (
              <option key={c} value={c}>
                {COLOURS[c]}
              </option>
            ))}
          </select>
        </label>
        <ZoneSelect />
      </div>
      {painted.key.length > 0 && (
        <ColourKey entries={painted.key} on={light.key} onPick={(key) => setLook({ key })} />
      )}

      <div className="tj-stagebox">
        <DotStage
          facts={facts}
          draw={draw}
          pace={1000}
          about={kindOf}
          pinned={pin}
          onPick={(play) => setPinned({ facts, play })}
          onLayout={setLayout}
        />
      </div>

      <div className="tj-lit">
        <p role="status">
          {lit ? (
            <>
              <strong>{what.join(', ')}</strong>: {plural(painted.lit, 'play')}, {hoursText(painted.litHours)}
              , {share(painted.lit / facts.plays.count)} of your plays
            </>
          ) : (
            <>All {num(facts.plays.count)} plays. Find an artist, drag a period or point at a dot.</>
          )}
        </p>
        {lit && (
          <Button variant="ghost" onClick={() => setLook({ artist: null, period: null, key: null })}>
            Show all plays
          </Button>
        )}
      </div>
      {pin !== null && <PlayCard facts={facts} play={pin} onClose={() => setPinned(null)} />}

      <PeriodStrip
        facts={facts}
        value={light.months}
        onChange={(p) => setLook({ period: p && periodOf(facts, p) })}
      />

      {layout && <NumbersTable facts={facts} layout={layout} />}
      {(!hasMap || !hasGenres) && (
        <p className="tj-note">
          Countries and genres are not in an export.{' '}
          <button type="button" className="tj-linkbtn" onClick={() => setView('origins')}>
            Add them from MusicBrainz
          </button>
        </p>
      )}
    </div>
  );
}

const share = (x: number) => (x > 0 && x < 0.01 ? 'under 1%' : pct(x));

/** What the colours mean. Each entry is also a switch that lights only its own plays. */
function ColourKey({
  entries,
  on,
  onPick,
}: {
  entries: KeyEntry[];
  on: string | null;
  onPick: (id: string | null) => void;
}) {
  return (
    <div className="tj-key" role="group" aria-label="Colour key. Pick one to light only those plays">
      {entries.map((e) => (
        <button
          key={e.id}
          type="button"
          aria-pressed={on === e.id}
          onClick={() => onPick(on === e.id ? null : e.id)}
        >
          <i style={{ background: TONE_COLORS[e.tone] }} />
          {e.id} <span>{num(e.count)}</span>
        </button>
      ))}
    </div>
  );
}

/** The play that was clicked, with ways to go on from it. */
function PlayCard({ facts, play, onClose }: { facts: Facts; play: number; onClose: () => void }) {
  const setLook = useAppStore((s) => s.setLook);
  const openDay = useAppStore((s) => s.openDay);
  const { plays } = facts;
  const artist = plays.artists[plays.artist[play]];
  const [name, ...rest] = playLines(facts, play);
  return (
    <aside className="tj-play" aria-label="Selected play">
      <p>
        <strong>{name}</strong>
        <span>{rest.join('. ')}</span>
      </p>
      <div className="tj-ranges">
        <Button onClick={() => setLook({ artist })}>Light up {artist}</Button>
        <Button variant="ghost" onClick={() => openDay(Math.floor(plays.local[play] / DAY))}>
          Open {dayText(plays.local[play])}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </aside>
  );
}

/** The same groups as numbers, for reading, copying and screen readers. */
function NumbersTable({ facts, layout }: { facts: Facts; layout: Layout }) {
  const [open, setOpen] = React.useState(false);
  const { groups, tone } = layout;
  const rows = React.useMemo(() => {
    if (!open) return [];
    const out = Array.from({ length: groups.n }, () => ({ plays: 0, ms: 0, lit: 0 }));
    for (let i = 0; i < facts.plays.count; i++) {
      const row = out[groups.of(i)];
      if (!row) continue;
      row.plays++;
      row.ms += facts.plays.ms[i];
      if (tone[i] !== TONE.dim) row.lit++;
    }
    return out;
  }, [open, facts, groups, tone]);
  const someDim = rows.some((r) => r.lit < r.plays);
  return (
    <details className="tj-numbers" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>These numbers as a table</summary>
      {open && (
        <div className="dot-table" tabIndex={0} role="region" aria-label={groups.label}>
          <table>
            <thead>
              <tr>
                <th scope="col">{groups.label}</th>
                <th scope="col">Plays</th>
                {someDim && <th scope="col">Lit</th>}
                <th scope="col">Hours</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, TABLE_ROWS).map((r, g) => (
                <tr key={g}>
                  <th scope="row">{groups.name(g)}</th>
                  <td>{num(r.plays)}</td>
                  {someDim && <td>{num(r.lit)}</td>}
                  <td>{(r.ms / 3_600_000).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > TABLE_ROWS && (
            <p className="tj-note">
              The first {TABLE_ROWS} of {num(rows.length)}.
            </p>
          )}
        </div>
      )}
    </details>
  );
}

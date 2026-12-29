import React from 'react';
import {
  cleanupKey,
  foldName,
  reviewPlays,
  tallyLeaveOut,
  type ArtistPlays,
  type CleanupGroup,
  type LeaveOut,
  type Suggestion,
} from '../data/cleanup';
import { fmtHours } from '../dots/facts';
import { leftOutPlays, useAppStore } from '../state/store';
import { Button, Checkbox, Section } from './primitives';

const GROUPS: Array<[CleanupGroup, string]> = [
  ['kids', "Children's music"],
  ['sleep', 'Sleep or background sound'],
];

/** Rows shown before "Show all", and search results shown at once. */
const FIRST = 25;

const num = (n: number) => n.toLocaleString('en-US');
const plays = (n: number) => `${num(n)} ${n === 1 ? 'play' : 'plays'}`;
const hours = (ms: number) => fmtHours(ms / 60000);

function Row({
  item,
  checked,
  onToggle,
  children,
}: {
  item: ArtistPlays | Suggestion;
  checked: boolean;
  onToggle: (key: string) => void;
  children?: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <li className="border-0 border-b border-solid border-rule py-1 [&_input]:shrink-0">
      <Checkbox
        className="min-h-11! py-1"
        checked={checked}
        onChange={() => onToggle(item.key)}
        aria-describedby={children ? id : undefined}
        label={
          <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4">
            <span className="min-w-0 text-[15px] wrap-anywhere">{item.artist}</span>{' '}
            <span className="font-medium text-ink-2">
              {plays(item.plays)}, {hours(item.ms)}
            </span>
          </span>
        }
      />
      {children && (
        <p id={id} className="m-0 mb-2 pl-[26px] text-[13px] leading-normal text-ink-2 wrap-anywhere">
          {children}
        </p>
      )}
    </li>
  );
}

/** Why this artist is on the list, and how much of the artist it covers. */
function reason(s: Suggestion, artistPlays: number): string {
  const n = s.tracks.size;
  const tracks = `${num(n)} ${n === 1 ? 'track' : 'tracks'}`;
  if (s.where === 'artist') {
    return `Every play, ${tracks}. "${s.word}" is in the artist name. Example track: ${s.example.track}.`;
  }
  const rest = artistPlays - s.plays;
  const scope = rest > 0 ? `Only ${tracks}. ${plays(rest)} by this artist stay.` : `Every play, ${tracks}.`;
  const where =
    s.where === 'track'
      ? `is in the track name: ${s.example.track}.`
      : `is in the album name: ${s.example.album}. Example track: ${s.example.track}.`;
  return `${scope} "${s.word}" ${where}`;
}

/** Lets someone leave plays out of their own export: suggestions from names, plus a search. */
export function CleanupView() {
  const full = useAppStore((s) => s.fullImport)!;
  const applied = useAppStore((s) => s.leaveOut);
  const leftOut = useAppStore(leftOutPlays);
  const lookupOn = useAppStore((s) => s.matchState !== 'idle');
  const applyLeaveOut = useAppStore((s) => s.applyLeaveOut);
  const setCleaning = useAppStore((s) => s.setCleaning);

  const review = React.useMemo(() => reviewPlays(full.events), [full]);
  const byArtist = React.useMemo(() => new Map(review.artists.map((a) => [a.artist, a])), [review]);
  // Nothing starts ticked: the lists are guesses, so every play left out is one the listener picked.
  const [draft, setDraft] = React.useState<LeaveOut>(applied);
  const [open, setOpen] = React.useState<Partial<Record<CleanupGroup, boolean>>>({});
  const [query, setQuery] = React.useState('');
  // Artists added by hand stay listed when unticked, so a slip is easy to undo.
  const [added, setAdded] = React.useState(() =>
    review.artists.filter((a) => applied.has(cleanupKey('all', a.artist))),
  );

  // Recounting a long history holds the page for a moment, so say so first and let that paint.
  const [busy, setBusy] = React.useState(false);
  const apply = (choice: LeaveOut) => {
    setBusy(true);
    setTimeout(() => applyLeaveOut(choice), 30);
  };

  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => heading.current?.focus(), []);

  const setKeys = (keys: string[], on: boolean) =>
    setDraft((cur) => {
      const next = new Set(cur);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  const toggle = (key: string) => setKeys([key], !draft.has(key));

  const q = foldName(query.trim());
  const found = React.useMemo(
    () => (q ? review.artists.filter((a) => foldName(a.artist).includes(q)) : []),
    [q, review],
  );
  const out = React.useMemo(() => tallyLeaveOut(review, draft), [review, draft]);
  const stay = full.eventCount - out.plays;

  return (
    // The scroll margin keeps whatever has focus clear of the bar at the bottom.
    <div className="flex flex-col gap-4 [&_:is(input,button)]:scroll-mb-48">
      <header className="tj-viewhead">
        <h2 ref={heading} tabIndex={-1} className="outline-none!">
          Leave plays out
        </h2>
        <p>
          On a shared account, children&apos;s songs or sleep sounds can take over the charts. A Spotify
          export has no label for either. These suggestions are guesses from words in artist, track and album
          names, so they can miss some and catch wrong ones. Tick what should go.
        </p>
      </header>
      <p className="tj-note">
        Nothing changes until you apply. Your files are not touched and this all happens in this tab.
        {lookupOn &&
          ' You turned the MusicBrainz lookup on, so the names of artists you bring back are looked up too.'}
      </p>
      {leftOut > 0 && (
        <Button variant="ghost" onClick={() => apply(new Set())}>
          Restore all {plays(leftOut)}
        </Button>
      )}

      {review.suggestions.length === 0 && (
        <p className="tj-note">
          No suggestions: no name in your history has the words this looks for. You can still find an artist
          below.
        </p>
      )}
      {GROUPS.map(([group, title]) => {
        const list = review.suggestions.filter((s) => s.group === group);
        if (list.length === 0) return null;
        const keys = list.map((s) => s.key);
        const picked = keys.filter((k) => draft.has(k)).length;
        return (
          <Section
            key={group}
            id={`tj-leaveout-${group}`}
            title={title}
            aside={`${num(picked)} of ${num(list.length)} ticked`}
          >
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`tj-leaveout-${group}`}>
              <Button variant="ghost" onClick={() => setKeys(keys, true)}>
                Select all {num(list.length)}
              </Button>
              <Button variant="ghost" onClick={() => setKeys(keys, false)}>
                Select none
              </Button>
            </div>
            <ul className="m-0 list-none p-0" aria-labelledby={`tj-leaveout-${group}`}>
              {(open[group] ? list : list.slice(0, FIRST)).map((s) => (
                <Row key={s.key} item={s} checked={draft.has(s.key)} onToggle={toggle}>
                  {reason(s, byArtist.get(s.artist)!.plays)}
                </Row>
              ))}
            </ul>
            {list.length > FIRST && (
              <Button
                variant="ghost"
                aria-expanded={!!open[group]}
                onClick={() => setOpen({ ...open, [group]: !open[group] })}
              >
                {open[group] ? `Show the first ${FIRST}` : `Show all ${num(list.length)}`}
              </Button>
            )}
          </Section>
        );
      })}

      <Section id="tj-leaveout-find" title="Find an artist yourself">
        <label htmlFor="tj-leaveout-q" className="text-sm font-bold">
          Artist name
        </label>
        <input
          id="tj-leaveout-q"
          type="search"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-11 w-full max-w-md rounded-sm border border-solid border-ink-2 bg-paper px-3 font-[inherit] text-base text-ink"
        />
        <p className="tj-note" role="status">
          {q &&
            (found.length === 0
              ? 'No artist with that name in your history.'
              : found.length > FIRST
                ? `${num(found.length)} artists. Showing the ${FIRST} with the most plays.`
                : `${num(found.length)} ${found.length === 1 ? 'artist' : 'artists'}.`)}
        </p>
        {found.length > 0 && (
          <ul className="m-0 list-none p-0" aria-label="Search results">
            {found.slice(0, FIRST).map((a) => (
              <Row
                key={a.key}
                item={a}
                checked={draft.has(a.key)}
                onToggle={(key) => {
                  toggle(key);
                  // An artist suggested as a whole is already listed above.
                  if (key === cleanupKey('all', a.artist) && !added.includes(a)) setAdded([...added, a]);
                }}
              />
            ))}
          </ul>
        )}
        {added.length > 0 && !q && (
          <ul className="m-0 list-none p-0" aria-label="Artists you added">
            {added.map((a) => (
              <Row key={a.key} item={a} checked={draft.has(a.key)} onToggle={toggle}>
                Every play. Added by you.
              </Row>
            ))}
          </ul>
        )}
      </Section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-0 border-t-2 border-solid border-ink bg-paper py-3">
        <p role="status" className="m-0 min-w-0 flex-[1_1_280px] text-sm font-semibold">
          {busy
            ? 'Recounting every page...'
            : out.plays === 0
              ? `Nothing left out. All ${plays(full.eventCount)} count.`
              : stay === 0
                ? 'This would leave out every play, so there would be nothing to show. Untick at least one artist.'
                : `${plays(out.plays)} (${hours(out.ms)}) will be left out. ${plays(stay)} stay.`}
        </p>
        <div className="flex gap-2">
          <Button
            disabled={stay === 0 || (draft.size === 0 && applied.size === 0)}
            onClick={() => apply(draft)}
          >
            Apply
          </Button>
          <Button variant="ghost" onClick={() => setCleaning(false)}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

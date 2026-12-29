import React from 'react';
import { num, searchArtists, type Facts } from './facts';

interface Props {
  facts: Facts;
  selected: number | null;
  onSelect: (artist: number | null) => void;
}

/** Combobox over the artist names; the pick stays lit until it is cleared. */
export function ArtistSearch({ facts, selected, onSelect }: Props) {
  const { artists } = facts.plays;
  const id = React.useId();
  const [typed, setText] = React.useState('');
  // The pick can also come from a dot or a list, so the field follows it.
  const text = selected === null ? typed : artists[selected];
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const input = React.useRef<HTMLInputElement>(null);
  const found = React.useMemo(() => (open ? searchArtists(artists, text) : []), [open, artists, text]);

  const choose = (a: number) => {
    onSelect(a);
    setText('');
    setOpen(false);
  };
  const clear = () => {
    onSelect(null);
    setText('');
    setOpen(false);
    input.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return clear();
    if (!found.length) return;
    if (e.key === 'Enter') choose(found[active]);
    else if (e.key === 'ArrowDown') setActive((active + 1) % found.length);
    else if (e.key === 'ArrowUp') setActive((active - 1 + found.length) % found.length);
    else return;
    e.preventDefault();
  };

  return (
    <div className="dot-search">
      <div className="dot-search-field">
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Find an artist in the dots"
          aria-expanded={open && text.trim() !== ''}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={found.length ? `${id}-${active}` : undefined}
          placeholder="Find an artist"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
            setOpen(true);
            if (selected !== null) onSelect(null);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        <span role="status">
          {selected !== null &&
            `${num(facts.artistPlays[selected])} ${facts.artistPlays[selected] === 1 ? 'play' : 'plays'}`}
        </span>
        {text !== '' && (
          <button type="button" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {open && text.trim() !== '' && (
        <ul id={`${id}-list`} role="listbox" aria-label="Artists">
          {found.map((a, i) => (
            <li
              key={a}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Runs before the input's blur closes the list.
              onPointerDown={(e) => {
                e.preventDefault();
                choose(a);
              }}
            >
              <span>{artists[a]}</span>
              <span>{num(facts.artistPlays[a])}</span>
            </li>
          ))}
          {!found.length && <li className="is-none">No artist with that name in these plays.</li>}
        </ul>
      )}
    </div>
  );
}

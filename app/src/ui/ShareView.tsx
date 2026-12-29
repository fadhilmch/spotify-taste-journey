import React from 'react';
import {
  cardAlt,
  cardText,
  downloadShareCard,
  renderShareCard,
  type CardArrangement,
  type CardOptions,
} from '../lib/shareCanvas';
import type { Facts } from '../dots/facts';
import { useAppStore } from '../state/store';
import { PeriodStrip } from './PeriodStrip';
import { Button, Checkbox, Chip } from './primitives';
import { ArtistSearch } from '../dots/ArtistSearch';
import { periodOf, useLight } from './useHistory';

const SHAPES: Array<[CardArrangement, string]> = [
  ['field', 'Date and hour'],
  ['months', 'Months'],
  ['week', 'Week'],
  ['artists', 'Artists'],
  ['lifelines', 'Lifelines'],
];

/** A card made of the person's own dots. It starts from what they had set up in Explore. */
export function ShareView({ facts }: { facts: Facts }) {
  const source = useAppStore((s) => s.source);
  const look = useAppStore((s) => s.look);
  const setLook = useAppStore((s) => s.setLook);
  const light = useLight(facts);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [lines, setLines] = React.useState({ topArtist: true, hours: true });
  const [failed, setFailed] = React.useState(false);

  const arrangement = SHAPES.find(([id]) => id === look.arrangement)?.[0] ?? 'field';
  const options = React.useMemo(
    (): CardOptions => ({ arrangement, light, ...lines, source: source === 'demo' ? 'demo' : 'export' }),
    [arrangement, light, lines, source],
  );
  React.useEffect(() => {
    let current = true;
    const draw = () => {
      if (!current || !canvas.current) return;
      try {
        renderShareCard(canvas.current, facts, options);
      } catch {
        setFailed(true);
      }
    };
    draw();
    // The first card can be drawn before the font is ready.
    void document.fonts?.ready.then(draw);
    return () => {
      current = false;
    };
  }, [facts, options]);

  return (
    <div className="dots tj-page">
      <header className="tj-ask">
        <h2>A card made of your dots</h2>
        <p>
          A picture drawn on this device. Choose how the dots stand and what is lit, then save it. Nothing is
          uploaded or posted for you.
        </p>
      </header>
      <div className="tj-sharewrap">
        {failed ? (
          <p className="tj-note tj-note-error" role="alert">
            This browser could not draw the card. It needs canvas support.
          </p>
        ) : (
          <canvas
            ref={canvas}
            className="tj-card-canvas"
            role="img"
            aria-label={`Preview of the card. ${cardAlt(cardText(facts, options))}`}
          />
        )}
        <div className="tj-cardopts">
          <div className="tj-ranges" role="group" aria-label="Arrange the dots by">
            {SHAPES.map(([id, label]) => (
              <Chip key={id} on={id === arrangement} onClick={() => setLook({ arrangement: id })}>
                {label}
              </Chip>
            ))}
          </div>
          <ArtistSearch
            facts={facts}
            selected={light.artist}
            onSelect={(a) => setLook({ artist: a === null ? null : facts.plays.artists[a] })}
          />
          <PeriodStrip
            facts={facts}
            value={light.months}
            onChange={(p) => setLook({ period: p && periodOf(facts, p) })}
          />
          <Checkbox
            label="Hours"
            checked={lines.hours}
            onChange={() => setLines({ ...lines, hours: !lines.hours })}
          />
          {light.artist === null && (
            <Checkbox
              label="Most played artist"
              checked={lines.topArtist}
              onChange={() => setLines({ ...lines, topArtist: !lines.topArtist })}
            />
          )}
          <Button
            disabled={failed}
            onClick={() => canvas.current && downloadShareCard(canvas.current, 'taste-journey.png')}
          >
            Download PNG
          </Button>
          <p className="tj-note">
            The card holds the dots, the words you see and nothing else. The times and names behind the dots
            stay in this tab.
          </p>
        </div>
      </div>
    </div>
  );
}

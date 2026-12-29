import { artistFacts } from '../data/artistFacts';
import React from 'react';
import { downloadShareCard, renderShareCard, type ShareCardData } from '../lib/shareCanvas';
import { artistEras, filterToMonths, rangeMonthKeys, topArtists, topTracks } from '../data/stats';
import type { MonthBucket, PlayAggregate } from '../data/types';
import { useAppStore, type CardBits } from '../state/store';
import { Button, Card, CardAside, Checkbox } from './primitives';

const RANGE_LABEL: Record<string, string> = {
  '4w': 'Last month',
  '6m': '6 months',
  '1y': '1 year',
  all: 'All time',
};

/** The card itself, drawn on this device. The story shows it as a preview, Share lets you change it. */
export function ShareCanvas({
  months,
  aggs,
  range,
  focus,
  canvasRef,
}: {
  months: MonthBucket[];
  aggs: PlayAggregate[];
  range: string;
  /** Artist the card starts from; null uses the most played one. */
  focus: string | null;
  canvasRef: React.RefObject<HTMLCanvasElement>;
}) {
  const source = useAppStore((s) => s.source);
  const cardBits = useAppStore((s) => s.cardBits);
  const [error, setError] = React.useState<string | null>(null);

  const data = React.useMemo((): ShareCardData => {
    const ranged = filterToMonths(aggs, rangeMonthKeys(months, range));
    const facts = focus ? artistFacts(aggs, focus) : null;
    const track = topTracks(ranged, 1)[0];
    return {
      rangeLabel: RANGE_LABEL[range] ?? range,
      topArtist: topArtists(ranged, 1)[0]?.name ?? null,
      focus: facts
        ? {
            name: facts.artist,
            minutes: facts.minutes,
            firstMonth: facts.firstMonth,
            lastMonth: facts.lastMonth,
          }
        : null,
      topTrack: track ? { name: track.name, artist: track.artist } : null,
      totalMinutes: ranged.reduce((t, a) => t + a.ms, 0) / 60000,
      eraCount: artistEras(months, aggs).length,
      sourceLabel: source === 'demo' ? 'demo data' : 'my Spotify export',
    };
  }, [months, aggs, range, focus, source]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      renderShareCard(canvas, data, cardBits);
    } catch (err) {
      // The canvas is an external system: its failure is only known after drawing. Once set, the
      // canvas is no longer rendered, so this runs at most once and never needs resetting.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [data, cardBits, canvasRef]);

  return error ? (
    <p className="tj-note tj-note-error" role="alert">
      The card preview needs canvas support: {error}
    </p>
  ) : (
    <canvas ref={canvasRef} className="tj-card-canvas" aria-label="Preview of the share card" />
  );
}

export function ShareView({ months, aggs }: { months: MonthBucket[]; aggs: PlayAggregate[] }) {
  const range = useAppStore((s) => s.range);
  const shareFocus = useAppStore((s) => s.shareFocus);
  const cardBits = useAppStore((s) => s.cardBits);
  const toggleCardBit = useAppStore((s) => s.toggleCardBit);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  return (
    <Card id="tj-share-h" title="Share card" aside={<CardAside>You pick what goes on it</CardAside>}>
      {shareFocus && (
        <p className="tj-note">
          Started from the chapter on {shareFocus}. The artist line covers that artist over all time. The
          lines under "Across all your listening" are whole-history figures.
        </p>
      )}
      <div className="tj-sharewrap">
        <ShareCanvas months={months} aggs={aggs} range={range} focus={shareFocus} canvasRef={canvasRef} />
        <div className="tj-cardopts">
          {(
            [
              ['artist', shareFocus ? 'Chapter artist' : 'Top artist'],
              ['track', 'Top track'],
              ['minutes', 'Hours'],
              ['eras', 'Era count'],
            ] as Array<[keyof CardBits, string]>
          ).map(([k, label]) => (
            <Checkbox key={k} label={label} checked={cardBits[k]} onChange={() => toggleCardBit(k)} />
          ))}
          <Button
            onClick={() => canvasRef.current && downloadShareCard(canvasRef.current, 'taste-journey.png')}
          >
            Download PNG
          </Button>
          <p className="tj-note">
            The card is drawn on your device and saved as a PNG for iMessage, Instagram stories, wherever.
            Nothing is posted for you, and your raw history never appears on it.
          </p>
        </div>
      </div>
    </Card>
  );
}

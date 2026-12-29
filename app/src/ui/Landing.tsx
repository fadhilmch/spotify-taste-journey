import React from 'react';
import '../styles/dots.css';
import { buildDemoEvents, DEMO_GENRES } from '../data/demoData';
import { DotStage } from '../dots/DotStage';
import { computeFacts, num, type Facts } from '../dots/facts';
import { ARRANGE, type Arrangement, type Size } from '../dots/layouts';
import { paint } from '../dots/paint';
import { packPlays } from '../dots/plays';
import { isNarrow } from '../dots/scenes';
import { useAppStore } from '../state/store';
import { ARRANGEMENTS } from './ExploreView';
import { Button, Chip, FileInput } from './primitives';
import { findHomes } from './useHistory';

const OWNER_STORY = 'https://fadhilmch.github.io/after-work/listening/';

/** The first screen: the import beside a demo history that rearranges itself. */
export function Landing() {
  const loadDemo = useAppStore((s) => s.loadDemo);
  const loadFiles = useAppStore((s) => s.loadFiles);
  const setView = useAppStore((s) => s.setView);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [facts, setFacts] = React.useState<Facts | null>(null);

  // The demo takes a moment to build, so the text and the buttons are painted first.
  React.useEffect(() => {
    const timer = setTimeout(() => setFacts(computeFacts(packPlays(buildDemoEvents(), 'UTC'))), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="tj-landing">
      <div className="tj-landing-text">
        <h2>Every song you played, one dot each</h2>
        <p>
          Import your Spotify export, read the story your plays tell, then arrange the dots yourself. The
          files are read in this tab and never uploaded.
        </p>
        <div className="tj-landing-actions">
          <Button onClick={() => inputRef.current?.click()}>Import your export</Button>
          <Button variant="ghost" onClick={loadDemo}>
            Open the demo
          </Button>
          <FileInput
            inputRef={inputRef}
            label="Choose your Spotify export ZIP or streaming history JSON files"
            accept=".json,.zip,application/json,application/zip"
            onFiles={(fs) => void loadFiles(fs)}
          />
        </div>
        <p className="tj-note">
          Pick the ZIP from Spotify, or all its streaming history JSON files together.
        </p>
        <button type="button" className="tj-guidelink" onClick={() => setView('guide')}>
          How to get your Spotify export
        </button>
        <a className="tj-landing-owner" href={OWNER_STORY}>
          See how I used it
        </a>
      </div>
      {facts ? <LivingDots facts={facts} /> : <div className="dots tj-living" />}
    </div>
  );
}

const TOUR: Arrangement[] = ['field', 'months', 'artists', 'lifelines', 'map'];
/** Time per arrangement, the move included. */
const HOLD = 5200;
const PACE = 1700;
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function LivingDots({ facts }: { facts: Facts }) {
  const [step, setStep] = React.useState(0);
  const [playing, setPlaying] = React.useState(() => !calm());
  React.useEffect(() => {
    if (!playing) return;
    // Nothing moves in a tab nobody sees, so it comes back where it was left.
    const next = () => document.hidden || setStep((s) => (s + 1) % TOUR.length);
    const timer = setInterval(next, HOLD);
    return () => clearInterval(timer);
  }, [playing]);

  // One artist stays lit, so the eye can follow the same dots from one arrangement to the next.
  const artist = Math.min(2, facts.plays.artists.length - 1);
  const homes = React.useMemo(() => findHomes(facts.plays.artists, {}, DEMO_GENRES), [facts]);
  const { tone } = React.useMemo(
    () => paint(facts, 'none', { artist, months: null, key: null }, () => null),
    [facts, artist],
  );
  const id = TOUR[step];
  const draw = React.useCallback(
    ({ w, h, dpr }: Size) =>
      ARRANGE[id](
        facts,
        { plot: { x: 44, y: 12, w: w - 56, h: h - 40 }, dpr, narrow: isNarrow(w), homes },
        tone,
      ),
    [facts, id, homes, tone],
  );
  return (
    <section className="dots tj-living" aria-label="Demo history as dots">
      <div className="tj-living-bar">
        <div className="tj-ranges" role="group" aria-label="Arrange the demo by">
          {TOUR.map((a, i) => (
            <Chip
              key={a}
              on={i === step}
              onClick={() => {
                setPlaying(false);
                setStep(i);
              }}
            >
              {ARRANGEMENTS.find((x) => x.id === a)!.label}
            </Chip>
          ))}
        </div>
        <button type="button" className="tj-linkbtn" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <div className="tj-living-stage">
        <DotStage facts={facts} draw={draw} pace={PACE} />
      </div>
      <p className="tj-note">
        Demo data: {num(facts.plays.count)} invented plays. The coloured dots are always{' '}
        {facts.plays.artists[artist]}.
      </p>
    </section>
  );
}

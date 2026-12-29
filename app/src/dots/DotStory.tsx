import React from 'react';
import '../styles/dots.css';
import { ArtistSearch } from './ArtistSearch';
import { DotStage } from './DotStage';
import type { Facts } from './facts';
import type { Homes, Size } from './layouts';
import { layoutScene, type Scene } from './scenes';

export interface Chapter {
  scene: Scene;
  /** The large number or name above the text. */
  figure?: string;
  title: string;
  body: string[];
}

/** The same dots, rearranged as the chapters scroll past. */
export function DotStory({ facts, chapters, homes }: { facts: Facts; chapters: Chapter[]; homes?: Homes }) {
  const listRef = React.useRef<HTMLOListElement>(null);
  const active = Math.min(useActiveStep(listRef, chapters), chapters.length - 1);
  // Kept by name: an index means another artist as soon as the plays change.
  const { artists } = facts.plays;
  const [name, setName] = React.useState<string | null>(null);
  const at = name === null ? -1 : artists.indexOf(name);
  if (name !== null && at < 0) setName(null);
  const selected = at < 0 ? null : at;
  const { scene } = chapters[active];
  const draw = React.useCallback(
    (size: Size) => layoutScene(facts, scene, size, selected, homes),
    [facts, scene, selected, homes],
  );
  return (
    <section className="dot-story" aria-label="The story">
      <DotStage facts={facts} draw={draw} opening>
        <ArtistSearch
          facts={facts}
          selected={selected}
          onSelect={(a) => setName(a === null ? null : artists[a])}
        />
      </DotStage>
      <ol className="dot-steps" ref={listRef}>
        {chapters.map((s, i) => (
          <li key={s.title} aria-current={i === active ? 'step' : undefined}>
            <div className="dot-caption">
              <h2>
                {s.figure && <span className="dot-figure">{s.figure}</span>} {s.title}
              </h2>
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The last caption whose top has passed a line near the bottom of the window. */
function useActiveStep(ref: React.RefObject<HTMLOListElement>, chapters: Chapter[]): number {
  const [active, setActive] = React.useState(0);
  React.useEffect(() => {
    const list = ref.current;
    if (!list || typeof IntersectionObserver === 'undefined') return;
    const texts = [...list.querySelectorAll('.dot-caption')];
    const LINE = 0.82;
    const update = () => {
      const passed = texts.filter((el) => el.getBoundingClientRect().top < window.innerHeight * LINE).length;
      setActive(Math.max(0, passed - 1));
    };
    // The area reaches far above the window, so every caption past the line stays inside it. A jump from
    // below the story to above it (the Home key) then still counts as a crossing.
    const observer = new IntersectionObserver(update, {
      rootMargin: `100000px 0px -${(1 - LINE) * 100}% 0px`,
    });
    texts.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // New chapters bring new captions to watch.
  }, [ref, chapters]);
  return active;
}

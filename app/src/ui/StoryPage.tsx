import React from 'react';
import { DotStory } from '../dots/DotStory';
import { num, type Facts } from '../dots/facts';
import { useAppStore } from '../state/store';
import { byline, storyChapters } from '../story/chapters';
import { Button } from './primitives';
import { useHomes } from './useHistory';

/** The first page after an import: every play as a dot, and what stands out in them. */
export function StoryPage({ facts }: { facts: Facts }) {
  const homes = useHomes(facts);
  const chapters = React.useMemo(() => storyChapters(facts, homes), [facts, homes]);
  const setView = useAppStore((s) => s.setView);
  const { count } = facts.plays;
  return (
    <div className="dots">
      <header className="dot-head">
        <h2 className="dot-title">
          <span className="dot-count">{num(count)}</span>{' '}
          {count === 1 ? 'play, one dot' : 'plays, one dot each'}
        </h2>
        <p className="dot-by">{byline(facts)}</p>
      </header>
      <DotStory facts={facts} chapters={chapters} homes={homes} />
      <section className="dot-end">
        <h2>Now arrange them yourself</h2>
        <p>
          Every dot is still there. Sort them by week, length or artist, light up one name, and follow it
          through every view.
        </p>
        <div className="tj-ranges">
          <Button onClick={() => setView('explore')}>Open Explore</Button>
          <Button variant="ghost" onClick={() => setView('days')}>
            See a single day
          </Button>
          <Button variant="ghost" onClick={() => setView('share')}>
            Make a card
          </Button>
        </div>
        <p>
          <button type="button" className="tj-linkbtn" onClick={() => setView('method')}>
            How this is counted
          </button>
        </p>
      </section>
    </div>
  );
}

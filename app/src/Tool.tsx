import React from 'react';
import type { View } from './data/types';
import type { Facts } from './dots/facts';
import { useAppStore } from './state/store';
import { CleanupView } from './ui/CleanupView';
import { DataMeta } from './ui/DataMeta';
import { DaysView } from './ui/DaysView';
import { ExploreView } from './ui/ExploreView';
import { GuideView } from './ui/GuideView';
import { LibraryView } from './ui/LibraryView';
import { MethodView } from './ui/MethodView';
import { OriginsView } from './ui/OriginsView';
import { Chip, Tab } from './ui/primitives';
import { RanksView } from './ui/RanksView';
import { RepeatsView } from './ui/RepeatsView';
import { ShareView } from './ui/ShareView';
import { SourceBar } from './ui/SourceBar';
import { ErrorState, LoadingState, Onboarding } from './ui/states';
import { StoryPage } from './ui/StoryPage';
import { useFacts } from './ui/useHistory';

/** Story tells, Explore lets you arrange, and each close-up answers one question that dots alone do not. */
const SECTIONS: Array<{ id: string; label: string; views: Array<[View, string]> }> = [
  { id: 'story', label: 'Story', views: [['story', 'Story']] },
  { id: 'explore', label: 'Explore', views: [['explore', 'Explore']] },
  {
    id: 'closeups',
    label: 'Close-ups',
    views: [
      ['ranks', 'Rankings'],
      ['repeats', 'On repeat'],
      ['days', 'Single days'],
      ['origins', 'Origins and genres'],
    ],
  },
  { id: 'library', label: 'Library', views: [['library', 'Library']] },
  { id: 'share', label: 'Share', views: [['share', 'Share']] },
  {
    id: 'about',
    label: 'About',
    views: [
      ['guide', 'Get your export'],
      ['method', 'How this is counted'],
    ],
  },
];

const sectionOf = (v: View) => SECTIONS.find((s) => s.views.some(([id]) => id === v))!;

/** Pages that need no loaded data. */
const STATIC_VIEWS: ReadonlySet<View> = new Set<View>(['guide', 'method']);

const PAGES: Partial<Record<View, React.ComponentType<{ facts: Facts }>>> = {
  story: StoryPage,
  explore: ExploreView,
  ranks: RanksView,
  repeats: RepeatsView,
  days: DaysView,
  origins: OriginsView,
  library: LibraryView,
  share: ShareView,
};

export default function Tool({ onClose }: { onClose: () => void }) {
  const source = useAppStore((s) => s.source);
  const loading = useAppStore((s) => s.loading);
  const loadProgress = useAppStore((s) => s.loadProgress);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const cleaning = useAppStore((s) => s.cleaning);
  const facts = useFacts();

  const section = sectionOf(view);
  const isStatic = STATIC_VIEWS.has(view);
  const ready = !loading && !error;
  const Page = PAGES[view];

  React.useEffect(() => {
    if (!cleaning) return;
    return () => {
      // Closing removes the button that had focus: go back to where the page was opened. Focus on the menu stays.
      if (document.activeElement === document.body) document.getElementById('tj-leaveout-open')?.focus();
    };
  }, [cleaning]);

  // Pages are long, so a new one starts at its top.
  const shown = React.useRef(view);
  React.useLayoutEffect(() => {
    if (shown.current !== view) window.scrollTo(0, 0);
    shown.current = view;
  }, [view]);

  return (
    <div className="tj">
      <div className="tj-top">
        <h1 className="tj-brand">Taste Journey</h1>
        <nav className="tj-nav" aria-label="Sections">
          {SECTIONS.map((sec) => (
            <Tab
              key={sec.id}
              on={section === sec}
              onClick={() => (cleaning || section !== sec) && setView(sec.views[0][0])}
            >
              {sec.label}
            </Tab>
          ))}
        </nav>
        <button type="button" className="tj-back" onClick={onClose}>
          Back to the exhibition
        </button>
      </div>

      <main className={view === 'story' && facts && ready && !cleaning ? 'tj-main is-wide' : 'tj-main'}>
        {(source !== null || isStatic) && (
          <div className="tj-data">
            <SourceBar />
            {ready && facts && !cleaning && !isStatic && <DataMeta />}
          </div>
        )}

        {loading && (
          <LoadingState
            label={
              loadProgress && loadProgress.total > 1
                ? `Reading file ${loadProgress.done} of ${loadProgress.total} in this tab. Nothing is uploaded.`
                : 'Reading your export in this tab. Nothing is uploaded.'
            }
          />
        )}
        {error && (
          <ErrorState
            title="That file did not work"
            detail={
              error +
              (source !== null ? ' Nothing was replaced; the data you were viewing is still loaded.' : '')
            }
            onRetry={clearError}
            retryLabel={
              source === 'export'
                ? 'Back to your export'
                : source === 'demo'
                  ? 'Back to demo data'
                  : 'Back to start'
            }
          />
        )}

        {ready && cleaning && <CleanupView />}
        {ready && !cleaning && section.views.length > 1 && (facts || isStatic) && (
          <div className="tj-ranges" role="group" aria-label={`${section.label} pages`}>
            {section.views.map(([id, label]) => (
              <Chip key={id} on={view === id} onClick={() => setView(id)}>
                {label}
              </Chip>
            ))}
          </div>
        )}
        {ready && !cleaning && view === 'guide' && <GuideView />}
        {ready && !cleaning && view === 'method' && <MethodView />}
        {ready && !cleaning && !isStatic && !facts && <Onboarding />}
        {ready && !cleaning && facts && Page && <Page key={`${source} ${view}`} facts={facts} />}
      </main>
    </div>
  );
}

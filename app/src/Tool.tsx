import React from 'react';
import { buildMonths, filterToMonths, rangeMonthKeys } from './data/stats';
import { NEXT_STEP, takeaway } from './data/takeaways';
import type { View } from './data/types';
import { useAppStore } from './state/store';
import { ArtistsView, TracksView } from './ui/ListsView';
import { GenresView } from './ui/GenresView';
import { FlowView } from './ui/FlowView';
import { GuideView } from './ui/GuideView';
import { MethodView } from './ui/MethodView';
import { JourneyView } from './ui/JourneyView';
import { MapView } from './ui/MapView';
import { Chip, Tab } from './ui/primitives';
import { CleanupView } from './ui/CleanupView';
import { DataMeta } from './ui/DataMeta';
import { StoryLead, StoryNext } from './ui/StoryLead';
import { ShareView } from './ui/ShareView';
import { SourceBar } from './ui/SourceBar';
import { StoryView } from './ui/StoryView';
import { ErrorState, LoadingState, Onboarding } from './ui/states';

const RANGES = [
  { id: '4w', label: 'Last month' },
  { id: '6m', label: '6 months' },
  { id: '1y', label: '1 year' },
  { id: 'all', label: 'All time' },
];

/** Story is the spine; Explore and Library hold the rest. */
type SectionId = 'story' | 'explore' | 'library' | 'share' | 'about';
const SECTIONS: Array<{ id: SectionId; label: string; views: Array<[View, string]> }> = [
  { id: 'story', label: 'Story', views: [['flow', 'Story']] },
  {
    id: 'explore',
    label: 'Explore',
    views: [
      ['journey', 'Month by month'],
      ['story', 'Habits'],
      ['map', 'Origins and genres'],
    ],
  },
  {
    id: 'library',
    label: 'Library',
    views: [
      ['artists', 'Artists'],
      ['tracks', 'Tracks'],
    ],
  },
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

const sectionOf = (v: View) => SECTIONS.find((s) => s.views.some(([id]) => id === v)) ?? SECTIONS[0];

/** Pages that need no loaded data. */
const STATIC_VIEWS: ReadonlySet<View> = new Set<View>(['guide', 'method']);

/** Only these views change with the time-range chips; hide the chips elsewhere. */
const RANGE_VIEWS: ReadonlySet<View> = new Set<View>(['journey', 'map', 'artists', 'tracks', 'share']);

/** One honest line per view - editorial headers instead of filler cards. */
const VIEW_HEADS: Partial<Record<View, { title: string; blurb: string }>> = {
  flow: {
    title: 'Your listening, as one story',
    blurb: 'Scroll through the years: who led, who came back, and the quiet stretches.',
  },
  journey: {
    title: 'Your listening, month by month',
    blurb: 'Hours over time, who led each month, and how long each lead lasted.',
  },
  story: {
    title: 'Your habits and discoveries',
    blurb: 'The hours, the weekdays, the new names and the skips. Covers all your years.',
  },
  share: {
    title: 'Share a card',
    blurb: 'A PNG drawn on this device. You choose what it shows; nothing is uploaded.',
  },
  map: {
    title: 'Where the artists come from, and what they play',
    blurb: 'Countries and genres from MusicBrainz, matched by artist name.',
  },
};

export default function Tool({ onClose }: { onClose: () => void }) {
  const source = useAppStore((s) => s.source);
  const loading = useAppStore((s) => s.loading);
  const loadProgress = useAppStore((s) => s.loadProgress);
  const error = useAppStore((s) => s.error);
  const aggregates = useAppStore((s) => s.aggregates);
  const events = useAppStore((s) => s.events);
  const clearError = useAppStore((s) => s.clearError);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const range = useAppStore((s) => s.range);
  const setRange = useAppStore((s) => s.setRange);

  const genres = useAppStore((s) => s.genres);
  const section = sectionOf(view);
  // Sub-page chips for sections with more than one page (Explore, Library, About).
  const sectionChips = section.views.length > 1 && (
    <div className="tj-ranges" role="group" aria-label={`${section.label} views`}>
      {section.views.map(([id, label]) => (
        <Chip key={id} on={view === id} onClick={() => setView(id)}>
          {label}
        </Chip>
      ))}
    </div>
  );
  const leadText = React.useMemo(() => {
    const ranged = RANGE_VIEWS.has(view)
      ? filterToMonths(aggregates, rangeMonthKeys(buildMonths(aggregates), range))
      : aggregates;
    return takeaway(view, ranged, buildMonths(aggregates), genres).lead;
  }, [view, range, aggregates, genres]);
  const months = React.useMemo(() => buildMonths(aggregates), [aggregates]);

  const cleaning = useAppStore((s) => s.cleaning);
  const showPlays = source !== null && aggregates.length > 0 && !cleaning;
  React.useEffect(() => {
    if (!cleaning) return;
    return () => {
      // Closing removes the button that had focus: go back to where the page was opened. Focus on the menu stays.
      if (document.activeElement === document.body) document.getElementById('tj-leaveout-open')?.focus();
    };
  }, [cleaning]);

  return (
    <div className="tj">
      <div className="tj-chrome">
        <div className="tj-side">
          <h1 className="tj-brand">Taste Journey</h1>
          <nav className="tj-nav" aria-label="Sections">
            {SECTIONS.map((sec) => (
              <Tab
                key={sec.id}
                on={section.id === sec.id}
                onClick={() => (cleaning || section.id !== sec.id) && setView(sec.views[0][0])}
              >
                {sec.label}
              </Tab>
            ))}
          </nav>
          <button type="button" className="tj-back" onClick={onClose}>
            <span aria-hidden="true">&larr; </span>Back to the exhibition
          </button>
          {source === 'demo' && <p className="tj-demo-pill">Demo data</p>}
        </div>

        <main className="tj-main">
          {(source !== null || STATIC_VIEWS.has(view)) && <SourceBar />}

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

          {!loading && !error && STATIC_VIEWS.has(view) && sectionChips}
          {!loading && !error && view === 'guide' && <GuideView />}
          {!loading && !error && view === 'method' && <MethodView />}

          {!loading && !error && !STATIC_VIEWS.has(view) && source === null && <Onboarding />}

          {!loading && !error && cleaning && <CleanupView />}

          {!loading && !error && !STATIC_VIEWS.has(view) && showPlays && (
            <>
              <DataMeta />
              {sectionChips}
              {RANGE_VIEWS.has(view) && (
                <div className="tj-ranges" role="group" aria-label="Time range">
                  {RANGES.map((r) => (
                    <Chip key={r.id} on={range === r.id} onClick={() => setRange(r.id)}>
                      {r.label}
                    </Chip>
                  ))}
                </div>
              )}
              {VIEW_HEADS[view] && (
                <header className="tj-viewhead">
                  <h2>{VIEW_HEADS[view]!.title}</h2>
                  <p>{VIEW_HEADS[view]!.blurb}</p>
                </header>
              )}
              {view !== 'flow' && leadText && <StoryLead key={view + range} text={leadText} />}
              <div className="tj-viewbody" key={view}>
                {view === 'flow' && <FlowView aggs={aggregates} events={events} />}
                {view === 'journey' && <JourneyView months={months} aggs={aggregates} />}
                {view === 'story' && <StoryView months={months} aggs={aggregates} />}
                {view === 'map' && (
                  <>
                    <MapView months={months} aggs={aggregates} />
                    <GenresView months={months} aggs={aggregates} />
                  </>
                )}
                {view === 'artists' && <ArtistsView months={months} aggs={aggregates} />}
                {view === 'tracks' && <TracksView months={months} aggs={aggregates} />}
                {view === 'share' && <ShareView months={months} aggs={aggregates} />}
              </div>
              {NEXT_STEP[view] && (
                <StoryNext
                  question={NEXT_STEP[view]!.question}
                  action={NEXT_STEP[view]!.action}
                  onGo={() => {
                    setView(NEXT_STEP[view]!.to);
                    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

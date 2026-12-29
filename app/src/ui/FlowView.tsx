import React from 'react';
import {
  buildArtistBeat,
  buildCountryMapBeat,
  buildHabitBeats,
  buildReturnedBeat,
  ORIGINS_BEAT,
  SHARE_BEAT,
  type HabitBeat,
} from '../data/habits';
import { normalizeArtistName } from '../data/genreService';
import { buildNarrative, type Narrative } from '../data/narrative';
import { ACTS, storyActs, type StoryItem } from '../data/acts';
import { buildMonths } from '../data/stats';
import type { ArtistOrigin, PlayAggregate, PlayEvent } from '../data/types';
import { useAppStore } from '../state/store';
import { River } from './River';
import { Button } from './primitives';
import { CountryMap } from './CountryMap';
import { HourHeat } from './HourHeat';
import { LeftBehind } from './LeftBehind';
import { ShareCanvas } from './ShareView';
import { chapterVector, LINE_COLORS, prefersReducedMotion, useTween, YearChart } from './YearChart';
import { ZoneSelect } from './ZoneSelect';

function fmtBig(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function barStyle(v: number, max: number, i: number): React.CSSProperties {
  return { height: `calc((100% - 20px) * ${v / max})`, ['--i' as string]: i };
}

function Kicker({ item, chapter, total }: { item: StoryItem; chapter: number; total: number }) {
  const act = ACTS[item.act];
  return (
    <p className="tj-flow-kicker">
      {act.numeral ? `Act ${act.numeral} \u00b7 ${act.title}` : act.title}
      <span className="tj-flow-count">
        {chapter} / {total}
      </span>
    </p>
  );
}

/** The card as it stands, so the last chapter ends on a picture. */
function CardStage({ aggs, artist }: { aggs: PlayAggregate[]; artist: string | null }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const months = React.useMemo(() => buildMonths(aggs), [aggs]);
  return (
    <div className="tj-fill tj-flow-card">
      <ShareCanvas months={months} aggs={aggs} range="all" focus={artist} canvasRef={canvasRef} />
    </div>
  );
}

function HabitStage({
  beat,
  item,
  chapter,
  total,
  aggs,
  cardArtist,
}: {
  beat: HabitBeat;
  item: StoryItem;
  chapter: number;
  total: number;
  aggs: PlayAggregate[];
  cardArtist: string | null;
}) {
  const zone = useAppStore((st) => st.zone);
  const max = Math.max(1, ...beat.values);
  const suffix = beat.id === 'habit-skips' ? '%' : '';
  return (
    <div className="tj-flow-stage">
      <p className="sr-only" role="status">
        {beat.title}. {beat.big} {beat.unit}.
      </p>
      <Kicker item={item} chapter={chapter} total={total} />
      <p className="tj-flow-big">
        <span>{beat.big}</span> <small>{beat.unit}</small>
      </p>
      {beat.map && <CountryMap data={beat.map} />}
      {beat.kind === 'origins' && <CountryMap />}
      {beat.river && <River data={beat.river} />}
      {beat.hours && <HourHeat rows={beat.hours} zone={zone} />}
      {beat.gone && <LeftBehind gone={beat.gone} />}
      {beat.kind === 'share' && <CardStage aggs={aggs} artist={cardArtist} />}
      {beat.values.length > 0 && (
        <div className="tj-habit-bars" role="img" aria-label={`${beat.title}. ${beat.caption}`}>
          {beat.values.map((v, i) => (
            <div key={i} className={i === beat.peak ? 'tj-habit-col peak' : 'tj-habit-col'}>
              <div className="tj-habit-track">
                <span className="tj-habit-val">
                  {beat.values.length <= 12 && Math.round(v).toLocaleString('en-US') + suffix}
                </span>
                <div className="tj-habit-bar" style={barStyle(v, max, i)} />
              </div>
              <span className="tj-habit-lab">{beat.labels[i]}</span>
            </div>
          ))}
        </div>
      )}
      {LEGENDS[beat.id] && (
        <p className="tj-flow-legend">
          <span>{LEGENDS[beat.id]}</span>
        </p>
      )}
    </div>
  );
}

const LEGENDS: Record<string, string> = {
  'habit-river': 'Each band is an artist. Width is minutes per month.',
  'habit-countrymap': 'Stronger colour means more of your minutes. Plain countries hold none.',
  'habit-skips': 'Share of plays ended on the forward button.',
  'habit-new': 'Artists heard for the first time, per year. The chapter year is highlighted.',
  'habit-loops': 'Runs of one track, per year.',
  'habit-returned':
    'Each row is one artist, scaled to its own busiest month. The line runs on after the last play.',
};

function Stage({
  story,
  active,
  item,
  chapter,
  total,
}: {
  story: Narrative;
  active: number;
  item: StoryItem;
  chapter: number;
  total: number;
}) {
  const beat = story.beats[active];
  const target = React.useMemo(() => chapterVector(story, active), [story, active]);
  const cur = useTween(target, 2);
  return (
    <div className="tj-flow-stage">
      <p className="sr-only" role="status">
        {beat.title}. {beat.big.toLocaleString('en-US')} {beat.unit}.
      </p>
      <Kicker item={item} chapter={chapter} total={total} />
      <p className="tj-flow-big">
        <span>{fmtBig(cur[2])}</span> <small>{beat.unit}</small>
      </p>
      <YearChart story={story} active={active} cur={cur} />
      <p className="tj-flow-legend">
        {beat.artists.length === 0 ? (
          <span>* The history covers only part of this year.</span>
        ) : (
          beat.artists.map((a, k) => (
            <span key={a}>
              <i style={{ background: LINE_COLORS[k] }} />
              {a}
            </span>
          ))
        )}
      </p>
    </div>
  );
}

/** Bottom edge of the sticky stage when it sits above the chapters (phone layout); null on the two-column layout. */
function stageBottom(): number | null {
  const stage = document.querySelector('.tj-flow-left');
  const list = document.querySelector('.tj-flow-chapters');
  if (!stage || !list) return null;
  const a = stage.getBoundingClientRect();
  const b = list.getBoundingClientRect();
  const stacked = a.width > b.width * 0.8 && a.left < b.right && a.right > b.left;
  // Where the bottom edge sits once the stage has stuck to the top of the screen.
  const top = parseFloat(getComputedStyle(stage).top) || 0;
  return stacked ? top + a.height : null;
}

function MonthStrip({
  aggs,
  years,
  from,
  to,
}: {
  aggs: PlayAggregate[];
  years: string[];
  from: number;
  to: number;
}) {
  const bars = React.useMemo(() => {
    const by = new Map<string, number>();
    for (const a of aggs) by.set(a.month, (by.get(a.month) ?? 0) + a.ms);
    const keys = [...by.keys()].sort();
    const max = Math.max(1, ...by.values());
    return keys.map((k) => ({ k, h: by.get(k)! / max }));
  }, [aggs]);
  const lo = years[from] ?? '';
  const hi = years[to] ?? '';
  const any = from >= 0 && to >= 0;
  return (
    <div
      className="tj-strip"
      role="img"
      aria-label="Minutes played in every month. The months of the current chapter are highlighted."
    >
      {bars.map((b, i) => (
        <i
          key={b.k}
          className={any && b.k.slice(0, 4) >= lo && b.k.slice(0, 4) <= hi ? 'on' : undefined}
          style={{ height: `${Math.max(4, b.h * 100)}%`, transitionDelay: `${Math.min(i, 40) * 8}ms` }}
        />
      ))}
    </div>
  );
}

export function FlowView({ aggs, events }: { aggs: PlayAggregate[]; events: PlayEvent[] }) {
  const story = React.useMemo(() => buildNarrative(aggs), [aggs]);
  const artistChapter = useAppStore((st) => st.artistChapter);
  const zone = useAppStore((st) => st.zone);
  const collectionOrigins = useAppStore((st) => st.origins);
  const genres = useAppStore((st) => st.genres);
  // Countries from MusicBrainz lookups (or the demo) first, then the collection file on top.
  const genresAreDemo = useAppStore((st) => st.genresAreDemo);
  const origins = React.useMemo(() => {
    const merged: Record<string, ArtistOrigin> = {};
    for (const [artist, g] of Object.entries(genres)) {
      if (g.origin?.country) {
        merged[normalizeArtistName(artist)] = { country: g.origin.country, area: g.origin.area };
      }
    }
    return { ...merged, ...collectionOrigins };
  }, [genres, collectionOrigins]);
  const extras = React.useMemo(() => {
    const list: HabitBeat[] = [...buildHabitBeats(events, aggs, zone)];
    // Name the source the countries came from: the collection file wins, since it overlays the rest.
    const from = Object.keys(collectionOrigins).length > 0 ? 'file' : genresAreDemo ? 'demo' : 'lookup';
    const cm = buildCountryMapBeat(aggs, origins, from);
    if (cm) list.push(cm);
    const ret = buildReturnedBeat(aggs);
    if (ret) list.push(ret);
    const art = artistChapter ? buildArtistBeat(aggs, artistChapter) : null;
    if (art) list.push(art);
    list.push(ORIGINS_BEAT, SHARE_BEAT);
    return list;
  }, [events, aggs, zone, artistChapter, origins, collectionOrigins, genresAreDemo]);
  const items = React.useMemo(() => (story ? storyActs(story.beats, extras) : []), [story, extras]);
  const total = items.length;
  const [active, setActive] = React.useState(0);
  const storyFocus = useAppStore((st) => st.storyFocus);
  const setLibraryArtist = useAppStore((st) => st.setLibraryArtist);
  const setStoryFocus = useAppStore((st) => st.setStoryFocus);
  const hasOrigins = Object.keys(origins).length > 0;
  const originsFromFile = Object.keys(collectionOrigins).length > 0;
  const originsAreDemo = genresAreDemo;
  const setShareFocus = useAppStore((st) => st.setShareFocus);
  const setView = useAppStore((st) => st.setView);
  const [playing, setPlaying] = React.useState(false);
  const sections = React.useRef<Array<HTMLElement | null>>([]);
  const rail = React.useRef<HTMLDivElement>(null);
  const jump = React.useRef<{ i: number; until: number } | null>(null);

  React.useEffect(() => {
    if (!story || typeof IntersectionObserver === 'undefined') return;
    let obs: IntersectionObserver | null = null;
    const build = () => {
      const j = jump.current;
      if (j && Date.now() < j.until) {
        // A jump is settling and the stage changed height: keep the target chapter under it.
        const el = sections.current[j.i];
        const b = stageBottom();
        if (el && b !== null) {
          const gap = el.getBoundingClientRect().top - b - 16;
          if (Math.abs(gap) > 4) window.scrollBy({ top: gap, behavior: 'auto' });
        }
      }
      obs?.disconnect();
      // Stacked layout (phones): the active band sits just under the sticky stage, past the 16px gap goTo leaves, so a chapter jumped to is the only one in it.
      const below = stageBottom();
      const vh = window.innerHeight;
      const margin =
        below === null
          ? '-35% 0px -55% 0px'
          : `-${Math.round(below + 24)}px 0px -${Math.max(0, Math.round(vh - below - 72))}px 0px`;
      obs = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              const i = Number((e.target as HTMLElement).dataset.beat);
              if (!Number.isNaN(i)) setActive(i);
            }
          }
        },
        { rootMargin: margin, threshold: 0 },
      );
      sections.current.forEach((el) => el && obs?.observe(el));
    };
    build();
    window.addEventListener('resize', build);
    const stageEl = document.querySelector('.tj-flow-left');
    const ro = typeof ResizeObserver !== 'undefined' && stageEl ? new ResizeObserver(build) : null;
    if (ro && stageEl) ro.observe(stageEl);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', build);
      obs?.disconnect();
    };
  }, [story, items]);

  // The pips are one scrolling row: keep the active pip centred in it. Scrolls only the row, never the page.
  React.useEffect(() => {
    const row = rail.current;
    const pip = row?.querySelector<HTMLElement>('.tj-flow-pip.on');
    if (!row || !pip) return;
    const left = pip.offsetLeft - (row.clientWidth - pip.offsetWidth) / 2;
    row.scrollTo?.({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [active]);

  const goTo = React.useCallback((i: number, instant = false) => {
    const el = sections.current[i];
    if (!el) return;
    const behavior = instant || prefersReducedMotion() ? 'auto' : 'smooth';
    jump.current = { i, until: Date.now() + (behavior === 'smooth' ? 1800 : 900) };
    const below = stageBottom();
    if (below === null) {
      el.scrollIntoView({ behavior, block: 'center' });
      return;
    }
    // Stacked layout: put the chapter's top just under the sticky stage so its heading is never covered.
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - below - 16, behavior });
    // The stage changes height from chapter to chapter, so settle once more after the jump.
    setTimeout(
      () => {
        const b = stageBottom();
        const gap = el.getBoundingClientRect().top - (b ?? 0) - 16;
        if (b !== null && Math.abs(gap) > 4) window.scrollBy({ top: gap, behavior: 'auto' });
      },
      behavior === 'smooth' ? 1000 : 120,
    );
  }, []);

  React.useEffect(() => {
    if (!playing || !story) return;
    const t = setInterval(() => {
      setActive((cur) => {
        if (cur >= total - 1) {
          setPlaying(false);
          return cur;
        }
        goTo(cur + 1);
        return cur;
      });
    }, 6500);
    return () => clearInterval(t);
  }, [playing, story, total, goTo]);

  React.useEffect(() => {
    if (!story || !storyFocus) return;
    const i = items.findIndex((it) => it.kind === 'year' && it.beat.artists.includes(storyFocus));
    setStoryFocus(null);
    if (i >= 0) setTimeout(() => goTo(i, true), 50);
  }, [story, items, storyFocus, goTo, setStoryFocus]);

  React.useEffect(() => {
    if (!story || !artistChapter) return;
    const i = items.findIndex((it) => it.kind === 'habit' && it.beat.kind === 'artist');
    if (i < 0) return;
    const t = setTimeout(() => goTo(i, true), 80);
    return () => clearTimeout(t);
  }, [story, artistChapter, items, goTo]);

  // Outgoing stage: when a habit chapter is involved, the previous stage fades out on top of the new one
  // instead of vanishing. Derived during render (no effect) and cleared by a timer.
  const [shown, setShown] = React.useState(active);
  const [ghost, setGhost] = React.useState<number | null>(null);
  if (shown !== active) {
    setGhost(items[shown]?.kind === 'habit' || items[active]?.kind === 'habit' ? shown : null);
    setShown(active);
  }
  React.useEffect(() => {
    if (ghost === null) return;
    const t = window.setTimeout(() => setGhost(null), 200);
    return () => window.clearTimeout(t);
  }, [ghost]);

  if (!story) return null;
  const cur = items[active];
  const strip = cur?.kind === 'year' ? { from: cur.beat.from, to: cur.beat.to } : { from: -1, to: -1 };
  // The card starts from the nearest chapter at or before this one that has an artist.
  const itemArtist = (it: StoryItem | undefined): string | null | undefined =>
    it?.kind === 'year' ? it.beat.artists[0] : it?.beat.artist;
  const cardArtist = (() => {
    for (let i = active; i >= 0; i -= 1) {
      const name = itemArtist(items[i]);
      if (name) return name;
    }
    for (const it of items) {
      const name = itemArtist(it);
      if (name) return name;
    }
    return null;
  })();
  const storyIndex = (b: StoryItem['beat']) => story.beats.findIndex((x) => x.id === b.id);
  const stageFor = (i: number, chapter: number) => {
    const it = items[i];
    if (!it) return null;
    return it.kind === 'year' ? (
      <Stage story={story} active={storyIndex(it.beat)} item={it} chapter={chapter} total={total} />
    ) : (
      <HabitStage
        key={it.beat.id}
        beat={it.beat}
        item={it}
        chapter={chapter}
        total={total}
        aggs={aggs}
        cardArtist={cardArtist}
      />
    );
  };
  return (
    <>
      <div className="tj-flow">
        <div className="tj-flow-left">
          <MonthStrip aggs={aggs} years={story.years.map((y) => y.year)} from={strip.from} to={strip.to} />
          <div className="tj-flow-stagewrap">
            {stageFor(active, active + 1)}
            {ghost !== null && ghost !== active && items[ghost] && (
              <div className="tj-flow-ghost" aria-hidden="true" key={`ghost-${ghost}`}>
                {stageFor(ghost, ghost + 1)}
              </div>
            )}
          </div>
          <div className="tj-flow-rail">
            <Button
              variant="ghost"
              className="tj-flow-play"
              onClick={() => {
                if (!playing && active >= total - 1) goTo(0);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Pause story' : 'Play story'}
            </Button>
            <div className="tj-flow-pips" ref={rail} role="group" aria-label="Chapters">
              {items.map((it, i) => (
                <React.Fragment key={it.beat.id}>
                  {it.act !== 'prologue' && it.act !== items[i - 1]?.act && (
                    <span className="tj-flow-pipact" aria-hidden="true">
                      {ACTS[it.act].numeral}
                    </span>
                  )}
                  <button
                    type="button"
                    className={i === active ? 'tj-flow-pip on' : 'tj-flow-pip'}
                    aria-current={i === active ? 'step' : undefined}
                    onClick={() => {
                      setPlaying(false);
                      goTo(i);
                    }}
                  >
                    {it.beat.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
        <ol className="tj-flow-chapters">
          {items.map((item, i) => {
            const b = item.beat;
            const x = item.kind === 'habit' ? item.beat : null;
            const startsAct = item.act !== 'prologue' && item.act !== items[i - 1]?.act;
            const act = ACTS[item.act];
            return (
              <React.Fragment key={b.id}>
                {startsAct && (
                  <li className="tj-flow-act">
                    <p className="tj-flow-act-kicker">Act {act.numeral}</p>
                    <h2>{act.title}</h2>
                    <p className="tj-flow-act-intro">{act.intro}</p>
                  </li>
                )}
                <li
                  ref={(el) => {
                    sections.current[i] = el;
                  }}
                  data-beat={i}
                  className={i === active ? 'tj-flow-chapter on' : 'tj-flow-chapter'}
                >
                  <h3>{b.title}</h3>
                  {x?.kind === 'origins' && hasOrigins && (
                    <div className="tj-flow-notice">
                      <p>
                        {originsAreDemo
                          ? 'This demo already has sample origins loaded. Nothing is sent anywhere.'
                          : originsFromFile
                            ? 'Artist countries are on this device from the collection file you added. Nothing is sent anywhere.'
                            : 'Artist origins are already on this device from a lookup you ran. Nothing new is sent unless you start the lookup again.'}{' '}
                        The results are on the Origins and genres page.
                      </p>
                      <div className="tj-flow-links">
                        <Button variant="ghost" onClick={() => setView('map')}>
                          Open Origins and genres
                        </Button>
                      </div>
                    </div>
                  )}
                  {x?.kind === 'origins' && !hasOrigins ? (
                    <div className="tj-flow-notice">
                      <p>
                        <strong>What it sends:</strong> artist names only, one request each to MusicBrainz, a
                        public music database. No plays, dates or minutes. Results stay on this device. You
                        can skip it and nothing else changes.
                      </p>
                      <div className="tj-flow-links">
                        <Button onClick={() => setView('map')}>Add artist origins</Button>
                        <Button variant="ghost" onClick={() => goTo(i + 1)}>
                          Skip
                        </Button>
                      </div>
                    </div>
                  ) : x?.kind === 'origins' ? null : (
                    <p>{b.caption}</p>
                  )}
                  {'map' in b && b.map && (
                    <div className="tj-flow-mapfacts">
                      <ul aria-label="Top countries by minutes">
                        {b.map.countries.slice(0, 5).map((c) => (
                          <li key={c.id}>
                            <b>{c.share}%</b> {c.name}
                          </li>
                        ))}
                      </ul>
                      <p>{LEGENDS[b.id]}</p>
                    </div>
                  )}
                  {x?.hours && (
                    <div className="tj-flow-links">
                      <ZoneSelect />
                    </div>
                  )}
                  {x?.kind === 'artist' && x.artist && (
                    <div className="tj-flow-links">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setLibraryArtist(x.artist ?? null);
                          setView('artists');
                        }}
                      >
                        Library: {x.artist}
                      </Button>
                    </div>
                  )}
                  {x?.kind === 'share' && (
                    <div className="tj-flow-links">
                      <Button
                        onClick={() => {
                          setShareFocus(cardArtist);
                          setView('share');
                        }}
                      >
                        Make a share card{cardArtist ? ` from ${cardArtist}` : ''}
                      </Button>
                    </div>
                  )}
                  {item.kind === 'year' && item.beat.artists.length > 0 && (
                    <div className="tj-flow-links">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setLibraryArtist(item.beat.artists[0]);
                          setView('artists');
                        }}
                      >
                        Library: {item.beat.artists[0]}
                      </Button>
                    </div>
                  )}
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      </div>
      <div className="tj-flow-end">
        <div className="tj-flow-next" role="group" aria-label="Keep going">
          <p className="tj-flow-next-title">Keep going</p>
          <div className="tj-flow-next-links">
            <Button variant="ghost" onClick={() => setView('journey')}>
              See every month
            </Button>
            <Button variant="ghost" onClick={() => setView('story')}>
              See your habits
            </Button>
            <Button variant="ghost" onClick={() => setView('artists')}>
              Open your library
            </Button>
          </div>
        </div>
        <p className="tj-note">
          Years marked * are partly covered.{' '}
          <button type="button" className="tj-linkbtn" onClick={() => setView('method')}>
            How this is counted
          </button>
        </p>
      </div>
    </>
  );
}

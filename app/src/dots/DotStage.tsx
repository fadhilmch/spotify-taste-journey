import React from 'react';
import { WORLD_LAND } from '../data/geo';
import { duration, hoursText, moment, num, plural, type Facts } from './facts';
import { TONE, dotFinder, type Layout, type Rect, type Size } from './layouts';
import { TONE_COLORS } from './paint';
import { END } from './plays';
import { createRenderer, progress, type Palette, type Renderer } from './renderer';

/** WebGL gets a second chance after a lost context; then the plain canvas takes over. */
const GL_TRIES = 2;
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** What the readout can do beyond describing a play. */
interface Picking {
  /** One more line about a play, for example what its colour means. */
  about?: (play: number) => string | null;
  /** A play that keeps its ring until another is picked. */
  pinned?: number | null;
  onPick?: (play: number) => void;
}

interface Props extends Picking {
  facts: Facts;
  /** Lays the dots out for the space there is. A new function moves them. */
  draw: (size: Size) => Layout;
  /** How long a move takes, in ms. */
  pace?: number;
  /** The first screen is shared with a title above the stage, so measure what is left. */
  opening?: boolean;
  /** Hears about every new layout, for a table of the same groups. */
  onLayout?: (layout: Layout) => void;
  /** Controls that sit on the stage. */
  children?: React.ReactNode;
}

/** Every play on one canvas, with its axes and labels on top and a readout for the mouse and the keyboard. */
export function DotStage({
  facts,
  draw,
  pace = 1500,
  opening = false,
  onLayout,
  children,
  ...readout
}: Props) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const size = useSize(stageRef, opening);
  const layout = React.useMemo(() => (size ? draw(size) : null), [draw, size]);
  React.useEffect(() => {
    if (layout) onLayout?.(layout);
  }, [layout, onLayout]);
  return (
    <div className="dot-stage" ref={stageRef}>
      {size && layout && (
        <>
          <Backdrop layout={layout} />
          {/* The buffers are made for one number of plays, so another history starts a new canvas. */}
          <Dots key={layout.tone.length} layout={layout} size={size} pace={pace} />
          <Labels layout={layout} size={size} />
          <Readout facts={facts} layout={layout} size={size} {...readout} />
        </>
      )}
      {children}
    </div>
  );
}

function useSize(ref: React.RefObject<HTMLDivElement>, opening: boolean): Size | null {
  const [size, setSize] = React.useState<Size | null>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const above = opening ? el.parentElement!.getBoundingClientRect().top + window.scrollY : 0;
      const next = {
        w: el.clientWidth,
        h: el.clientHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 3),
        openingH: Math.max(320, el.clientHeight - above),
      };
      if (next.w > 0)
        setSize((s) =>
          s && (Object.keys(next) as Array<keyof Size>).every((k) => s[k] === next[k]) ? s : next,
        );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    // What stands above changes height without changing the stage.
    if (opening)
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
        for (let prev = up.previousElementSibling; prev; prev = prev.previousElementSibling)
          observer.observe(prev);
    return () => observer.disconnect();
  }, [ref, opening]);
  return size;
}

/** Grid lines, lifelines and land: everything that lies behind the dots. */
const Backdrop = React.memo(function Backdrop({ layout: { plot, yTicks, spans, land } }: { layout: Layout }) {
  return (
    <svg className="dot-lines" aria-hidden="true">
      {land && (
        <g className="dot-land" transform={`translate(${land.x} ${land.y}) scale(${land.scale})`}>
          {WORLD_LAND.map((s) => (
            <path key={s.id} d={s.d} />
          ))}
        </g>
      )}
      {spans.length > 0
        ? spans.map((s) => <line key={s.y} x1={s.x1} x2={s.x2} y1={s.y} y2={s.y} />)
        : yTicks.map((t) => <line key={t.text} x1={plot.x} x2={plot.x + plot.w} y1={t.y} y2={t.y} />)}
    </svg>
  );
});

/* ---------- Canvas ---------- */

/** The tone colours of the current theme, as numbers a canvas can use. */
export function readPalette(el: Element): Palette {
  const probe = el.ownerDocument.createElement('span');
  // The reduced-motion rule in components.css gives everything a tiny transition, and mid-transition a colour
  // still reads as the one before it.
  probe.style.setProperty('transition', 'none', 'important');
  el.append(probe);
  const rgb = (color: string) => {
    probe.style.color = color;
    const [r = 0, g = 0, b = 0] = (getComputedStyle(probe).color.match(/[\d.]+/g) ?? []).map(
      (v) => Number(v) / 255,
    );
    return [r, g, b] as [number, number, number];
  };
  const paper = rgb('var(--paper)');
  const tones = TONE_COLORS.map(rgb);
  // Dots stay opaque, so overlaps do not darken: a dim dot is ink thinned with paper.
  tones[TONE.dim] = tones[TONE.dim].map((v, k) => paper[k] + (v - paper[k]) * 0.34) as [
    number,
    number,
    number,
  ];
  probe.remove();
  return { tones, paper };
}

const Dots = React.memo(function Dots({ layout, size, pace }: { layout: Layout; size: Size; pace: number }) {
  const n = layout.tone.length;
  const hostRef = React.useRef<HTMLDivElement>(null);
  const renderer = React.useRef<Renderer | null>(null);
  const morph = React.useRef({ from: layout, to: layout, size, t: 1, frame: 0 });

  React.useLayoutEffect(() => {
    const host = hostRef.current!;
    const m = morph.current;
    const repaint = () => {
      renderer.current?.setPalette(readPalette(host));
      renderer.current?.draw(m.t);
    };
    // A canvas whose context was refused or lost is no use any more, so each try gets a new one.
    const mount = (glTries: number) => {
      const canvas = document.createElement('canvas');
      const r = createRenderer(canvas, n, glTries > 0);
      renderer.current = r;
      if (!r) return void (glTries > 0 && mount(0));
      canvas.addEventListener('webglcontextlost', () => renderer.current === r && mount(glTries - 1));
      host.replaceChildren(canvas);
      r.resize(m.size.w, m.size.h, m.size.dpr);
      r.setLayouts(m.from, m.to);
      repaint();
    };
    mount(GL_TRIES);
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
    dark?.addEventListener('change', repaint);
    return () => {
      dark?.removeEventListener('change', repaint);
      cancelAnimationFrame(m.frame);
      m.t = 1;
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, [n]);

  React.useLayoutEffect(() => {
    const m = morph.current;
    const r = renderer.current;
    if (m.to === layout && m.size === size) return;
    cancelAnimationFrame(m.frame);
    const resized = m.size !== size;
    if (resized) r?.resize(size.w, size.h, size.dpr);
    const jump = resized || !r?.animates || calm();
    m.from = jump ? layout : m.t < 1 ? caughtMidway(m.from, m.to, m.t) : m.to;
    m.to = layout;
    m.size = size;
    m.t = jump ? 1 : 0;
    r?.setLayouts(m.from, m.to);
    r?.draw(m.t);
    if (jump) return;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      m.t = Math.min(1, (now - start) / pace);
      // Read the ref each frame: a lost context swaps the renderer mid-move.
      renderer.current?.draw(m.t);
      if (m.t < 1) m.frame = requestAnimationFrame(tick);
    };
    m.frame = requestAnimationFrame(tick);
  }, [layout, size, pace]);

  return <div ref={hostRef} className="dot-canvas" aria-hidden="true" />;
});

/** Where the dots are when a new scene interrupts a move. */
function caughtMidway(from: Layout, to: Layout, t: number): Layout {
  const n = to.tone.length;
  const xy = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = progress(t, i, n);
    xy[i * 2] = from.xy[i * 2] + (to.xy[i * 2] - from.xy[i * 2]) * p;
    xy[i * 2 + 1] = from.xy[i * 2 + 1] + (to.xy[i * 2 + 1] - from.xy[i * 2 + 1]) * p;
  }
  return { ...to, xy, dot: from.dot + (to.dot - from.dot) * t };
}

/* ---------- Labels ---------- */

/** Rough width of a small label, to keep it inside the chart. */
const labelWidth = (text: string) => text.length * 6.9 + 8;

const Labels = React.memo(function Labels({ layout, size }: { layout: Layout; size: Size }) {
  const { plot, xTicks, yTicks, windows, callouts, notes } = layout;
  const floor = plot.y + plot.h;
  return (
    // A new key per layout restarts the fade, so labels arrive after the dots do.
    <div className="dot-labels" key={labelKey(layout)} aria-hidden="true">
      <svg width={size.w} height={size.h}>
        {windows.map((r, i) => (
          <rect key={i} className="dot-window" x={r.x} y={r.y} width={r.w} height={r.h} />
        ))}
        {callouts.map((c) =>
          c.x2 === undefined ? (
            <line
              key={c.text}
              className={`dot-leader is-${c.tone}`}
              x1={c.x}
              x2={c.x}
              y1={c.y + 18}
              y2={c.to}
            />
          ) : (
            <path key={c.text} className={`dot-leader is-${c.tone}`} d={`M${c.x} ${c.to}v-5H${c.x2}v5`} />
          ),
        )}
      </svg>
      {yTicks.map((t) => (
        <span key={t.text} className="dot-tick is-y" style={{ left: plot.x - 6, top: t.y }}>
          {t.text}
        </span>
      ))}
      {xTicks.map((t) => (
        <span key={`${t.text}${t.x}`} className="dot-tick" style={{ left: t.x, top: floor + 6 }}>
          {t.text}
        </span>
      ))}
      {callouts.map((c) => (
        <span
          key={c.text}
          className={`dot-callout is-${c.tone}`}
          style={{ left: Math.max(4, Math.min(c.x, plot.x + plot.w - labelWidth(c.text))), top: c.y }}
        >
          {c.text}
        </span>
      ))}
      {notes.map((t) => (
        <span
          key={`${t.text}${t.x}${t.y}`}
          className={`dot-note is-${t.tone} at-${t.align}${t.w && !t.wrap ? ' is-cut' : ''}`}
          style={{
            left: t.x,
            top: t.y,
            ...(t.w ? { width: t.w, whiteSpace: t.wrap ? 'normal' : 'nowrap' } : {}),
          }}
        >
          {t.text}
        </span>
      ))}
    </div>
  );
});
const labelKey = ({ callouts, notes, plot, xTicks }: Layout) =>
  [plot.x, plot.h, xTicks.length, ...callouts.map((c) => c.text), ...notes.map((t) => t.text)].join('|');

function Ring({ at, round }: { at: Rect; round?: boolean }) {
  const pad = 3;
  if (round) {
    const r = Math.max(6, at.w / 2 + pad);
    return <circle className="dot-ring" cx={at.x + at.w / 2} cy={at.y + at.h / 2} r={r} />;
  }
  return (
    <rect className="dot-ring" x={at.x - pad} y={at.y - pad} width={at.w + pad * 2} height={at.h + pad * 2} />
  );
}

/* ---------- Pointer and keyboard ---------- */

type Pick = { layout: Layout; ring: Rect; round?: boolean; lines: string[] };
const ENDED: Record<number, string> = {
  [END.forward]: 'ended on forward',
  [END.finished]: 'played to the end',
};

/** What a play was, in up to four short lines. */
export function playLines({ plays }: Facts, i: number): string[] {
  const track = plays.tracks[plays.track[i]]?.name;
  const artist = plays.artists[plays.artist[i]];
  const ended = ENDED[plays.end[i]];
  return [
    ...(track ? [track, artist] : [artist]),
    `${moment(plays.local[i])}${plays.zone === 'UTC' ? ' UTC' : ''}`,
    duration(plays.ms[i]) + (ended ? `, ${ended}` : ''),
  ];
}

/** Plays, hours and top artist of one group, counted when someone asks. */
export function groupLines({ plays, artistPlays }: Facts, { groups, tone }: Layout, g: number): string[] {
  let count = 0;
  let ms = 0;
  let lit = 0;
  const byArtist = new Map<number, number>();
  for (let i = 0; i < plays.count; i++) {
    if (groups.of(i) !== g) continue;
    count++;
    ms += plays.ms[i];
    if (tone[i] !== TONE.dim) lit++;
    byArtist.set(plays.artist[i], (byArtist.get(plays.artist[i]) ?? 0) + plays.ms[i]);
  }
  const [top] = [...byArtist].sort((a, b) => b[1] - a[1]);
  const isArtist = byArtist.size === 1 && artistPlays[top[0]] === count;
  return [
    groups.name(g),
    count ? `${plural(count, 'play')}, ${hoursText(ms / 3_600_000)}` : 'No plays',
    ...(lit > 0 && lit < count ? [`${num(lit)} lit`] : []),
    ...(count && !isArtist ? [`Most time: ${plays.artists[top[0]]}`] : []),
  ];
}

function Readout({
  facts,
  layout,
  size,
  about,
  pinned = null,
  onPick,
}: Picking & { facts: Facts; layout: Layout; size: Size }) {
  const { groups } = layout;
  const [picked, setPicked] = React.useState<Pick | null>(null);
  const [at, setAt] = React.useState({ label: groups.label, group: 0, play: -1 });
  const finder = React.useRef<{ layout: Layout; find: (x: number, y: number) => number } | null>(null);
  const id = React.useId();
  const group = at.label === groups.label ? Math.min(at.group, groups.n - 1) : 0;
  const play = at.label === groups.label ? at.play : -1;

  const dotRect = (i: number) => {
    const r = Math.max(4, layout.dot) / 2;
    return { x: layout.xy[i * 2] - r, y: layout.xy[i * 2 + 1] - r, w: r * 2, h: r * 2 };
  };
  const showPlay = (i: number) => {
    const extra = about?.(i);
    setPicked({
      layout,
      ring: dotRect(i),
      round: true,
      lines: [...playLines(facts, i), ...(extra ? [extra] : [])],
    });
  };
  const stepGroup = (to: number) => {
    const g = Math.max(0, Math.min(groups.n - 1, to));
    setAt({ label: groups.label, group: g, play: -1 });
    setPicked({ layout, ring: groups.rect(g), round: groups.round, lines: groupLines(facts, layout, g) });
  };
  /** Up and down walk the plays inside the group, the lit ones when some are. */
  const stepPlay = (by: 1 | -1) => {
    const all: number[] = [];
    for (let i = 0; i < facts.plays.count; i++) if (groups.of(i) === group) all.push(i);
    const lit = all.filter((i) => layout.tone[i] !== TONE.dim);
    const list = lit.length ? lit : all;
    if (!list.length) return;
    const now = list.indexOf(play);
    const next = list[now < 0 ? (by > 0 ? 0 : list.length - 1) : (now + by + list.length) % list.length];
    setAt({ label: groups.label, group, play: next });
    showPlay(next);
  };
  const point = (e: React.MouseEvent<HTMLDivElement>): number => {
    if (finder.current?.layout !== layout)
      finder.current = { layout, find: dotFinder(layout, size.w, size.h) };
    const box = e.currentTarget.getBoundingClientRect();
    const i = finder.current.find(e.clientX - box.left, e.clientY - box.top);
    if (i < 0) setPicked(null);
    else showPlay(i);
    return i;
  };

  const shown = picked?.layout === layout ? picked : null;
  const below = shown !== null && shown.ring.y < 150;
  return (
    <>
      <div
        className="dot-surface"
        role="slider"
        tabIndex={0}
        aria-label={groups.label}
        aria-describedby={`${id}-keys`}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={groups.n}
        aria-valuenow={group + 1}
        aria-valuetext={(play >= 0 && shown ? shown.lines : groupLines(facts, layout, group)).join('. ')}
        onPointerMove={(e) => e.pointerType === 'mouse' && point(e)}
        onPointerLeave={() => setPicked(null)}
        onClick={(e) => {
          const i = point(e);
          if (i >= 0) onPick?.(i);
        }}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && stepGroup(group)}
        onBlur={() => setPicked(null)}
        onKeyDown={(e) => {
          const to = { ArrowLeft: group - 1, ArrowRight: group + 1, Home: 0, End: groups.n - 1 }[e.key];
          if (e.key === 'Escape') return setPicked(null);
          if (e.key === 'Enter' && play >= 0) onPick?.(play);
          else if (e.key === 'ArrowDown') stepPlay(1);
          else if (e.key === 'ArrowUp') stepPlay(-1);
          else if (to !== undefined) stepGroup(to);
          else return;
          e.preventDefault();
        }}
      />
      <p id={`${id}-keys`} className="sr-only">
        Left and right arrows step through the groups. Up and down arrows step through the plays inside one.
        {onPick && ' Enter keeps a play selected.'}
      </p>
      {pinned !== null && (
        <svg className="dot-pick" width={size.w} height={size.h} aria-hidden="true">
          <Ring at={dotRect(pinned)} round />
        </svg>
      )}
      {shown && (
        <>
          <svg className="dot-pick" width={size.w} height={size.h} aria-hidden="true">
            <Ring at={shown.ring} round={shown.round} />
          </svg>
          <div
            className="dot-readout"
            aria-hidden="true"
            style={{
              left: Math.max(4, Math.min(size.w - 264, shown.ring.x + shown.ring.w / 2 - 130)),
              top: below ? Math.min(size.h - 110, shown.ring.y + shown.ring.h + 14) : shown.ring.y - 14,
              transform: below ? undefined : 'translateY(-100%)',
            }}
          >
            <strong>{shown.lines[0]}</strong>
            {shown.lines.slice(1).map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </>
      )}
    </>
  );
}

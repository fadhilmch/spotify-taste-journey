import React from 'react';
import { duration, moment, monthName, num, playsIn, type Facts } from './facts';
import { dotFinder, layoutScene, type Layout, type Rect, type Scene, type Size } from './layouts';
import { createRenderer, progress, type Palette, type Renderer } from './renderer';
import { ArtistSearch } from './ArtistSearch';

const MORPH_MS = 1500;
/** WebGL gets a second chance after a lost context; then the plain canvas takes over. */
const GL_TRIES = 2;
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Props {
  facts: Facts;
  scene: Scene;
  selected: number | null;
  onSelect: (artist: number | null) => void;
}

/** The sticky chart: every play on one canvas, with its labels, search box and readout on top. */
export function Stage({ facts, scene, selected, onSelect }: Props) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const size = useSize(stageRef);
  const layout = React.useMemo(
    () => (size ? layoutScene(facts, scene, size, selected) : null),
    [facts, scene, size, selected],
  );
  return (
    <div className="ex-stage" ref={stageRef}>
      {layout && (
        <svg className="ex-lines" aria-hidden="true">
          {layout.yTicks.map((t) => (
            <line key={t.text} x1={layout.plot.x} x2={layout.plot.x + layout.plot.w} y1={t.y} y2={t.y} />
          ))}
        </svg>
      )}
      {size && layout && <Dots layout={layout} size={size} />}
      {size && layout && <Labels layout={layout} size={size} selected={selected} />}
      {size && layout && <Readout facts={facts} layout={layout} size={size} />}
      <ArtistSearch facts={facts} selected={selected} onSelect={onSelect} />
    </div>
  );
}

function useSize(ref: React.RefObject<HTMLDivElement>): Size | null {
  const [size, setSize] = React.useState<Size | null>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const story = el.parentElement!.getBoundingClientRect().top + window.scrollY;
      const next = {
        w: el.clientWidth,
        h: el.clientHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 3),
        openingH: Math.max(320, el.clientHeight - story),
      };
      setSize((s) =>
        s && (Object.keys(next) as Array<keyof Size>).every((k) => s[k] === next[k]) ? s : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    // The title above changes height without changing the stage.
    if (el.parentElement?.previousElementSibling) observer.observe(el.parentElement.previousElementSibling);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/* ---------- Canvas ---------- */

function readPalette(el: Element): Palette {
  const probe = el.ownerDocument.createElement('span');
  el.append(probe);
  const rgb = (name: string) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe)
      .color.match(/[\d.]+/g)!
      .map((v) => Number(v) / 255);
  };
  const paper = rgb('--paper');
  /** A colour thinned with paper; dots stay opaque, so overlaps do not darken. */
  const thin = (name: string, share: number) =>
    rgb(name).map((v, k) => paper[k] + (v - paper[k]) * share) as Palette[number];
  const palette = [
    thin('--ink', 0.34),
    thin('--ink', 1),
    thin('--cobalt', 1),
    thin('--signal', 1),
    thin('--paper', 1),
  ];
  probe.remove();
  return palette;
}

const Dots = React.memo(function Dots({ layout, size }: { layout: Layout; size: Size }) {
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
      m.t = Math.min(1, (now - start) / MORPH_MS);
      // Read the ref each frame: a lost context swaps the renderer mid-move.
      renderer.current?.draw(m.t);
      if (m.t < 1) m.frame = requestAnimationFrame(tick);
    };
    m.frame = requestAnimationFrame(tick);
  }, [layout, size]);

  return <div ref={hostRef} className="ex-canvas" aria-hidden="true" />;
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

const Labels = React.memo(function Labels({
  layout,
  size,
  selected,
}: {
  layout: Layout;
  size: Size;
  selected: number | null;
}) {
  const { plot, xTicks, yTicks, windows, callouts, notes } = layout;
  const floor = plot.y + plot.h;
  const ring = selected !== null && layout.unit === 'artist' ? layout.mark(selected) : null;
  return (
    // A new key per layout restarts the fade, so labels arrive after the dots do.
    <div className="ex-labels" key={labelKey(layout)} aria-hidden="true">
      <svg width={size.w} height={size.h}>
        {windows.map((r, i) => (
          <rect key={i} className="ex-window" x={r.x} y={r.y} width={r.w} height={r.h} />
        ))}
        {callouts.map((c) =>
          c.x2 === undefined ? (
            <line
              key={c.text}
              className={`ex-leader is-${c.tone}`}
              x1={c.x}
              x2={c.x}
              y1={c.y + 18}
              y2={c.to}
            />
          ) : (
            <path key={c.text} className={`ex-leader is-${c.tone}`} d={`M${c.x} ${c.to}v-5H${c.x2}v5`} />
          ),
        )}
        {ring && <Ring at={ring} round />}
      </svg>
      {yTicks.map((t) => (
        <span key={t.text} className="ex-tick is-y" style={{ left: plot.x - 6, top: t.y }}>
          {t.text}
        </span>
      ))}
      {xTicks.map((t) => (
        <span key={t.text} className="ex-tick" style={{ left: t.x, top: floor + 6 }}>
          {t.text}
        </span>
      ))}
      {callouts.map((c) => (
        <span
          key={c.text}
          className={`ex-callout is-${c.tone}`}
          style={{ left: Math.max(4, Math.min(c.x, plot.x + plot.w - labelWidth(c.text))), top: c.y }}
        >
          {c.text}
        </span>
      ))}
      {notes.map((t) => (
        <span
          key={`${t.text}${t.x}`}
          className={`ex-note is-${t.tone} at-${t.align}`}
          style={{ left: t.x, top: t.y, ...(t.w ? { width: t.w, whiteSpace: 'normal' } : {}) }}
        >
          {t.text}
        </span>
      ))}
    </div>
  );
});
const labelKey = ({ callouts, notes, plot }: Layout) =>
  [plot.x, plot.h, ...callouts.map((c) => c.text), ...notes.map((t) => t.text)].join('|');

function Ring({ at, round }: { at: Rect; round: boolean }) {
  const pad = 3;
  if (round) {
    const r = Math.max(6, at.w / 2 + pad);
    return <circle className="ex-ring" cx={at.x + at.w / 2} cy={at.y + at.h / 2} r={r} />;
  }
  return (
    <rect className="ex-ring" x={at.x - pad} y={at.y - pad} width={at.w + pad * 2} height={at.h + pad * 2} />
  );
}

/* ---------- Pointer and keyboard ---------- */

type Pick = { layout: Layout; ring: Rect; round: boolean; lines: string[] };

function Readout({ facts, layout, size }: { facts: Facts; layout: Layout; size: Size }) {
  const { plays, months, monthOf } = facts;
  const [picked, setPicked] = React.useState<Pick | null>(null);
  const [month, setMonth] = React.useState(0);
  const [artist, setArtist] = React.useState(0);
  const finder = React.useRef<{ layout: Layout; find: (x: number, y: number) => number } | null>(null);

  const byArtist = layout.unit === 'artist';
  const at = byArtist ? artist : month;
  const last = (byArtist ? plays.artists.length : months.length) - 1;

  const describe = (i: number) => {
    if (byArtist)
      return [
        plays.artists[i],
        `${count(facts.artistPlays[i])}, ${hours(facts.artistHours[i])}, number ${num(i + 1)} of ${num(last + 1)}`,
      ];
    const m = months[i];
    return [
      monthName(m),
      `${count(playsIn(m))}, ${hours(m.hours)}`,
      ...(m.top >= 0 ? [`Most time: ${plays.artists[m.top]}`] : []),
    ];
  };
  const step = (to: number) => {
    const i = Math.max(0, Math.min(last, to));
    (byArtist ? setArtist : setMonth)(i);
    setPicked({ layout, ring: layout.mark(i), round: byArtist, lines: describe(i) });
  };
  const point = (e: React.MouseEvent<HTMLDivElement>) => {
    if (finder.current?.layout !== layout)
      finder.current = { layout, find: dotFinder(layout, size.w, size.h) };
    const box = e.currentTarget.getBoundingClientRect();
    const i = finder.current.find(e.clientX - box.left, e.clientY - box.top);
    if (i < 0) return setPicked(null);
    const a = plays.artist[i];
    const x = layout.xy[i * 2];
    const y = layout.xy[i * 2 + 1];
    setPicked({
      layout,
      ring: { x: x - 2, y: y - 2, w: 4, h: 4 },
      round: true,
      lines: [
        plays.artists[a],
        `${moment(plays.sec[i])}, ${duration(plays.ms[i])}`,
        byArtist ? describe(a)[1] : `${monthName(months[monthOf[i]])}: ${describe(monthOf[i])[1]}`,
      ],
    });
  };

  const shown = picked?.layout === layout ? picked : null;
  const below = shown !== null && shown.ring.y < 150;
  return (
    <>
      <div
        className="ex-surface"
        role="slider"
        tabIndex={0}
        aria-label={byArtist ? 'Artists, most hours first' : 'Months'}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={last + 1}
        aria-valuenow={at + 1}
        aria-valuetext={describe(at).join('. ')}
        onPointerMove={(e) => e.pointerType === 'mouse' && point(e)}
        onPointerLeave={() => setPicked(null)}
        onClick={point}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && step(at)}
        onBlur={() => setPicked(null)}
        onKeyDown={(e) => {
          const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key];
          if (e.key === 'Escape') setPicked(null);
          if (to === undefined) return;
          e.preventDefault();
          step(to);
        }}
      />
      {shown && (
        <>
          <svg className="ex-pick" width={size.w} height={size.h} aria-hidden="true">
            <Ring at={shown.ring} round={shown.round} />
          </svg>
          <div
            className="ex-readout"
            aria-hidden="true"
            style={{
              left: Math.max(
                layout.plot.x - 40,
                Math.min(size.w - 268, shown.ring.x + shown.ring.w / 2 - 130),
              ),
              top: below ? Math.min(size.h - 90, shown.ring.y + shown.ring.h + 14) : shown.ring.y - 14,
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
const count = (n: number) => `${num(n)} ${n === 1 ? 'play' : 'plays'}`;
const hours = (h: number) =>
  h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${num(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}`;

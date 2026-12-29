import {
  DAY,
  HANDFUL,
  TAIL_FROM,
  WINDOW_HOURS,
  argMax,
  clock,
  fullYears,
  hourOf,
  num,
  pct,
  playsIn,
  shortMonth,
  monthName,
  monthRange,
  spells,
  steadiestRun,
  tail,
  type Facts,
  type Year,
} from './facts';

export type SceneKind = 'field' | 'window' | 'peak' | 'season' | 'artists' | 'years';
export interface Scene {
  kind: SceneKind;
  /** The highlighted artist of a season scene. */
  artist?: string;
}

/** What a dot means in the current scene. Anything from SECOND up is drawn on top. */
export const TONE = { dim: 0, base: 1, second: 2, hot: 3 } as const;
export type ToneName = keyof typeof TONE;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A direct label with a line down to what it names; x2 makes it a bracket. */
export interface Callout {
  x: number;
  y: number;
  to: number;
  x2?: number;
  text: string;
  tone: ToneName;
}
export interface Note {
  x: number;
  y: number;
  text: string;
  align: 'left' | 'center' | 'right';
  tone: ToneName;
  /** Wrap width for names under the discs. */
  w?: number;
}
export interface Layout {
  /** x, y pairs in CSS pixels, one per play. */
  xy: Float32Array;
  tone: Uint8Array;
  /** Dot size in CSS pixels. */
  dot: number;
  plot: Rect;
  xTicks: Array<{ x: number; text: string }>;
  yTicks: Array<{ y: number; text: string }>;
  windows: Rect[];
  callouts: Callout[];
  notes: Note[];
  /** What the arrow keys step through, and where item i sits. */
  unit: 'month' | 'artist';
  mark: (i: number) => Rect;
}
export interface Size {
  w: number;
  h: number;
  dpr: number;
  /** Height left for the opening field under the title. */
  openingH: number;
}

/** From this width the captions sit beside the chart; same breakpoint in exhibit.css. */
export const WIDE = 1000;
const clamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Same numbers as --ex-pad and --ex-col in exhibit.css. */
export function plotRect(kind: SceneKind, { w, h, openingH }: Size): Rect {
  const pad = clamp(16, w * 0.025, 48);
  const wide = w >= WIDE;
  const left = !wide || kind === 'field' ? pad + 40 : pad + clamp(290, w * 0.24, 400) + 72;
  const top = 64;
  const bottom = (wide && kind === 'field' ? openingH : h) - (wide && kind !== 'field' ? 52 : 30);
  return { x: left, y: top, w: w - pad - left, h: Math.max(120, bottom - top) };
}

const YEAR_START = (y: number) => Date.UTC(y, 0, 1) / 1000;
const CALLOUT_ROW = 22;

export function layoutScene(f: Facts, scene: Scene, size: Size, selected: number | null): Layout {
  const plot = plotRect(scene.kind, size);
  const build = { field, window: field, peak, season, artists, years };
  return build[scene.kind](f, scene, size, plot, selected);
}

function empty(f: Facts, plot: Rect): Layout {
  return {
    xy: new Float32Array(f.plays.count * 2),
    tone: new Uint8Array(f.plays.count).fill(TONE.base),
    dot: 1,
    plot,
    xTicks: [],
    yTicks: [],
    windows: [],
    callouts: [],
    notes: [],
    unit: 'month',
    mark: () => plot,
  };
}

/** Light up one artist and dim the rest. */
function spotlight({ plays }: Facts, tone: Uint8Array, a: number) {
  for (let i = 0; i < plays.count; i++) tone[i] = plays.artist[i] === a ? TONE.hot : TONE.dim;
}

/* ---------- Every play by date and hour ---------- */

function field(f: Facts, scene: Scene, size: Size, plot: Rect, selected: number | null): Layout {
  const out = empty(f, plot);
  const { sec, count } = f.plays;
  const withWindows = scene.kind === 'window';
  const top = plot.y + (withWindows ? CALLOUT_ROW + 4 : 0);
  const h = plot.y + plot.h - top;
  const t0 = sec[0] - (sec[0] % DAY);
  const span = sec[count - 1] - t0;
  const x = (s: number) => plot.x + ((s - t0) / span) * plot.w;
  const y = (hour: number) => top + (hour / 24) * h;

  for (let i = 0; i < count; i++) {
    out.xy[i * 2] = x(sec[i]);
    out.xy[i * 2 + 1] = y((sec[i] % DAY) / 3600);
  }
  out.dot = clamp(1, Math.sqrt((plot.w * h) / count) * 0.8, 2.2);
  out.yTicks = [0, 6, 12, 18, 24].map((hour) => ({ y: y(hour), text: clock(hour) }));
  out.xTicks = yearTicks(f, size, (year) => x(Math.max(t0, YEAR_START(year))));
  out.mark = (m) => {
    const { year, month } = f.months[m];
    const from = x(Math.max(t0, Date.UTC(year, month, 1) / 1000));
    const to = x(Math.min(t0 + span, Date.UTC(year, month + 1, 1) / 1000));
    return { x: from, y: top, w: to - from, h };
  };

  if (withWindows) {
    const quarterAt = new Map(f.quarters.map((q) => [q.year * 4 + q.quarter - 1, q]));
    const quietOf = f.months.map((m) => quarterAt.get(m.year * 4 + Math.floor(m.month / 3))?.quiet ?? -1);
    for (let i = 0; i < count; i++) {
      const quiet = quietOf[f.monthOf[i]];
      const inside = quiet >= 0 && (hourOf(sec[i]) - quiet + 24) % 24 < WINDOW_HOURS;
      out.tone[i] = inside ? TONE.hot : TONE.dim;
    }
    for (const q of f.quarters) {
      const from = x(q.startSec);
      const w = x(q.endSec) - from;
      const end = q.quiet + WINDOW_HOURS;
      out.windows.push({ x: from, w, y: y(q.quiet), h: y(Math.min(24, end)) - y(q.quiet) });
      if (end > 24) out.windows.push({ x: from, w, y: y(0), h: y(end - 24) - y(0) });
    }
    const run = steadiestRun(f.quarters);
    out.callouts.push({
      x: x(f.quarters[run.from].startSec),
      x2: x(f.quarters[run.to].endSec),
      y: plot.y,
      to: top,
      text: `${run.to - run.from + 1} quarters, start ${clock(run.early)} to ${clock(run.late)}`,
      tone: 'hot',
    });
  }
  if (selected !== null) spotlight(f, out.tone, selected);
  return out;
}

function yearTicks(f: Facts, size: Size, x: (year: number) => number) {
  const years = [...new Set(f.months.map((m) => m.year))];
  const narrow = size.w < 600;
  const ticks = years.map((year) => ({ x: x(year), text: narrow ? `’${year % 100}` : String(year) }));
  // The first year is short; drop its label when the next one would touch it.
  return ticks.filter((t, k) => !ticks[k + 1] || ticks[k + 1].x - t.x > (narrow ? 22 : 34));
}

/* ---------- Stacks ---------- */

/**
 * Dot grid of one column, in device pixels: whole steps across, and rows that overlap a little when a screen
 * has fewer pixels than plays, so heights always stay in proportion.
 */
export function packing(colW: number, h: number, most: number) {
  let best = { cols: 1, px: 1, py: 0, score: 0 };
  for (let cols = 1; cols <= colW; cols++) {
    const px = Math.floor(colW / cols);
    const fit = h / Math.ceil(most / cols);
    // Whole rows look cleaner, unless rounding down would cost much height.
    const py = Math.floor(fit) / fit > 0.8 ? Math.floor(fit) : fit;
    const score = Math.min(px, py) + (px * cols) / colW / 100;
    if (score > best.score) best = { cols, px, py, score };
  }
  return best;
}

interface Stacks {
  dpr: number;
  /** Column width and total height, CSS pixels. */
  colW: number;
  h: number;
  base: number;
  most: number;
  /** Left edge of month m. */
  colX: (m: number) => number;
  /** Which plays to pile up; the rest stay where they are. */
  takes: (i: number) => boolean;
}

/** Piles plays up by month from a baseline. Returns the dot size, the column width and the height of n plays. */
function pile(f: Facts, out: Layout, { dpr, colW, h, base, most, colX, takes }: Stacks) {
  const pack = packing(Math.max(1, Math.floor(colW * dpr)), Math.floor(h * dpr), most);
  const dot = Math.min(Math.max(pack.px, 2), Math.ceil(pack.py));
  const seen = new Uint32Array(f.months.length);
  const x = f.months.map((_, m) => Math.round(colX(m) * dpr));
  const baseDev = Math.round(base * dpr);
  // Lit plays go to the bottom, where months are easy to compare.
  for (const lit of [true, false]) {
    for (let i = 0; i < f.plays.count; i++) {
      if ((out.tone[i] === TONE.hot) !== lit || !takes(i)) continue;
      const m = f.monthOf[i];
      const k = seen[m]++;
      out.xy[i * 2] = (x[m] + (k % pack.cols) * pack.px + dot / 2) / dpr;
      out.xy[i * 2 + 1] = (baseDev - Math.round(Math.floor(k / pack.cols) * pack.py) - dot / 2) / dpr;
    }
  }
  return {
    dot: dot / dpr,
    width: ((pack.cols - 1) * pack.px + dot) / dpr,
    height: (n: number) => (Math.ceil(n / pack.cols) * pack.py) / dpr,
  };
}

/** Month columns across the whole plot, on whole device pixels unless that would waste a tenth of the width. */
function monthColumns(f: Facts, plot: Rect, dpr: number) {
  const exact = (plot.w * dpr) / f.months.length;
  const step = ((exact % 1) / exact > 0.1 ? exact : Math.floor(exact)) / dpr;
  const gap = Math.max(1, Math.round(step * dpr * 0.12)) / dpr;
  return { colX: (m: number) => plot.x + m * step, colW: step - gap };
}

function peak(f: Facts, scene: Scene, size: Size, plot: Rect, selected: number | null): Layout {
  if (selected !== null) return season(f, scene, size, plot, selected);
  const out = empty(f, plot);
  const { months } = f;
  const biggest = argMax(months, playsIn);
  const longest = argMax(months, (m) => m.hours);
  out.tone.fill(TONE.dim);
  out.tone.fill(TONE.second, months[longest].from, months[longest].to);
  out.tone.fill(TONE.hot, months[biggest].from, months[biggest].to);

  const base = plot.y + plot.h;
  const most = playsIn(months[biggest]);
  const { colX, colW } = monthColumns(f, plot, size.dpr);
  const h = plot.h - CALLOUT_ROW * 2 - 6;
  const { dot, width, height } = pile(f, out, {
    dpr: size.dpr,
    colW,
    h,
    base,
    most,
    colX,
    takes: () => true,
  });
  out.dot = dot;
  out.mark = (m) => ({
    x: colX(m),
    y: base - height(playsIn(months[m])),
    w: width,
    h: height(playsIn(months[m])),
  });
  out.xTicks = yearTicks(f, size, (year) => colX(months.findIndex((m) => m.year === year)));
  out.yTicks = playTicks(most, base, height);
  const label = (m: number, value: string, tone: ToneName) => ({
    m,
    top: base - height(playsIn(months[m])),
    text: `${monthName(months[m])}: ${value}`,
    tone,
  });
  out.callouts = leaders(plot, (m) => colX(m) + width / 2, [
    label(biggest, `${num(most)} plays`, 'hot'),
    label(longest, `${num(months[longest].hours)} hours`, 'second'),
  ]);
  return out;
}

/** One artist's plays lifted out of the months, over a strip with everything else. */
function season(f: Facts, scene: Scene, size: Size, plot: Rect, selected: number | null): Layout {
  const out = empty(f, plot);
  const { months, plays, monthOf } = f;
  const artist = selected ?? plays.artists.indexOf(scene.artist!);
  spotlight(f, out.tone, artist);
  const perMonth = new Array<number>(months.length).fill(0);
  for (let i = 0; i < plays.count; i++) if (plays.artist[i] === artist) perMonth[monthOf[i]]++;

  const { dpr } = size;
  const floor = plot.y + plot.h;
  const stripH = Math.round(plot.h * 0.24);
  const base = floor - stripH - 14;
  const { colX, colW } = monthColumns(f, plot, dpr);
  // A scale of at least 20 plays keeps a rare artist from filling the chart.
  const most = Math.max(20, ...perMonth);
  const h = base - plot.y - CALLOUT_ROW * 2 - 6;
  const own = pile(f, out, { dpr, colW, h, base, most, colX, takes: (i) => out.tone[i] === TONE.hot });
  pile(f, out, {
    dpr,
    colW,
    h: stripH,
    base: floor,
    most: Math.max(...months.map(playsIn)),
    colX,
    takes: (i) => out.tone[i] !== TONE.hot,
  });
  out.dot = own.dot;
  out.mark = (m) => {
    const top = base - own.height(perMonth[m]);
    return { x: colX(m), y: top, w: own.width, h: floor - top };
  };
  out.xTicks = yearTicks(f, size, (year) => colX(months.findIndex((m) => m.year === year)));
  out.yTicks = playTicks(most, base, own.height);

  const labels = spells(f, artist)
    .slice(0, 2)
    .map((s) => ({
      m: s.peak,
      text: `${monthRange(months[s.from], months[s.to], shortMonth)}: ${num(s.hours)} hours`,
    }));
  if (!labels.length) {
    const m = argMax(perMonth, (n) => n);
    labels.push({
      m,
      text: `Most in ${shortMonth(months[m])}: ${num(perMonth[m])} ${perMonth[m] === 1 ? 'play' : 'plays'}`,
    });
  }
  // The caption may be about someone else, so a searched artist is named on the chart.
  labels.sort((a, b) => a.m - b.m);
  if (selected !== null) labels[0].text = `${plays.artists[artist]}, ${labels[0].text}`;
  out.callouts = leaders(
    plot,
    (m) => colX(m) + own.width / 2,
    labels.map((l) => ({ ...l, top: base - own.height(perMonth[l.m]), tone: 'hot' as const })),
  );
  return out;
}

/** Oldest on the upper row, so a leader never crosses the label below it. */
const leaders = (
  plot: Rect,
  x: (m: number) => number,
  labels: Array<{ m: number; top: number; text: string; tone: ToneName }>,
): Callout[] =>
  labels
    .sort((a, b) => a.m - b.m)
    .map((l, row) => ({
      x: x(l.m),
      y: plot.y + row * CALLOUT_ROW,
      to: l.top - 2,
      text: l.text,
      tone: l.tone,
    }));

/** Two to four round steps of plays. */
function playTicks(most: number, base: number, height: (n: number) => number) {
  const power = 10 ** Math.floor(Math.log10(most / 2));
  const step = [5, 2, 1].map((k) => k * power).find((s) => most / s >= 2)!;
  return Array.from({ length: Math.floor(most / step) + 1 }, (_, k) => ({
    y: base - height(k * step),
    text: num(k * step),
  }));
}

/* ---------- The low year beside the high year ---------- */

/** Highest and lowest full years by hours. */
export function yearPair(f: Facts) {
  const years = fullYears(f);
  const high = years[argMax(years, (y) => y.hours)];
  const low = years[argMax(years, (y) => -y.hours)];
  return { high, low };
}

function years(f: Facts, _: Scene, size: Size, plot: Rect, selected: number | null): Layout {
  const out = empty(f, plot);
  const { months, monthOf } = f;
  const { high, low } = yearPair(f);
  const inPair = months.map((m) => m.year === high.year || m.year === low.year);
  if (selected !== null) spotlight(f, out.tone, selected);
  else {
    for (const m of months)
      out.tone.fill(
        m.year === low.year ? TONE.hot : m.year === high.year ? TONE.base : TONE.dim,
        m.from,
        m.to,
      );
  }

  const { dpr } = size;
  const narrow = size.w < 600;
  const floor = plot.y + plot.h;
  const stripH = Math.round(plot.h * 0.14);
  const base = floor - stripH - 36;
  const group = Math.floor((plot.w * dpr) / 12) / dpr;
  const colW = Math.floor(group * dpr * 0.42) / dpr;
  const pairX = (m: number) => plot.x + months[m].month * group + (months[m].year === low.year ? colW : 0);
  const most = Math.max(...months.filter((_, m) => inPair[m]).map(playsIn));
  const big = pile(f, out, {
    dpr,
    colW: colW - 1,
    h: base - plot.y - (narrow ? CALLOUT_ROW * 2 : 0),
    base,
    most,
    colX: pairX,
    takes: (i) => inPair[monthOf[i]],
  });
  const strip = monthColumns(f, plot, dpr);
  const rest = pile(f, out, {
    dpr,
    colW: strip.colW,
    h: stripH,
    base: floor,
    most: Math.max(...months.map(playsIn)),
    colX: strip.colX,
    takes: (i) => !inPair[monthOf[i]],
  });
  out.dot = big.dot;
  out.mark = (m) => {
    const p = inPair[m] ? big : rest;
    const h = p.height(playsIn(months[m]));
    return { x: inPair[m] ? pairX(m) : strip.colX(m), y: (inPair[m] ? base : floor) - h, w: p.width, h };
  };
  out.xTicks = yearTicks(f, size, (year) => strip.colX(months.findIndex((m) => m.year === year)));
  out.yTicks = playTicks(most, base, big.height);
  for (let k = 0; k < 12; k++) {
    const name = shortMonth({ year: low.year, month: k }).slice(0, narrow ? 1 : 3);
    out.notes.push({ x: plot.x + k * group + colW, y: base + 4, text: name, align: 'center', tone: 'dim' });
  }
  const key = (row: number, y: Year, side: string, tone: ToneName) =>
    out.notes.push({
      x: plot.x + plot.w,
      y: plot.y + row * CALLOUT_ROW,
      text: `${y.year}, ${side} columns: ${num(y.hours / 12)} hours a month`,
      align: 'right',
      tone,
    });
  key(0, high, 'left', 'base');
  key(1, low, 'right', selected === null ? 'hot' : 'base');
  return out;
}

/* ---------- One disc per artist ---------- */

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function artists(f: Facts, _: Scene, size: Size, plot: Rect, selected: number | null): Layout {
  const out = empty(f, plot);
  const n = f.artistPlays.length;
  const cx = new Float32Array(n);
  const cy = new Float32Array(n);
  const wide = size.w >= 600;
  const named = wide ? HANDFUL : 3;
  const nameH = wide ? 44 : 30;
  const heading = 24;
  const blocks = [0, HANDFUL, TAIL_FROM, n];
  const headY: number[] = [];
  const nameY: number[] = [];

  // Discs run in reading order, most hours first; c is the dot spacing that fills the height exactly.
  const place = (c: number) => {
    let y = plot.y;
    for (let b = 0; b < 3; b++) {
      headY[b] = y;
      y += heading;
      let a = blocks[b];
      while (a < blocks[b + 1]) {
        const rowStart = a;
        let x = 0;
        let rowH = 0;
        for (; a < blocks[b + 1]; a++) {
          const d = 2 * c * Math.sqrt(f.artistPlays[a]) + 1.2 * c;
          const slot = a < named ? Math.max(d, wide ? 62 : 54) : d;
          if (x + slot > plot.w && a > rowStart) break;
          cx[a] = plot.x + x + slot / 2;
          x += slot;
          rowH = Math.max(rowH, d);
        }
        for (let k = rowStart; k < a; k++) {
          cy[k] = y + rowH / 2;
          if (k < named) nameY[k] = y + rowH + 2;
        }
        y += rowH + (rowStart < named ? nameH : 0);
      }
      y += b < 2 ? 8 : 0;
    }
    return y - plot.y;
  };
  let lo = 0.05;
  let hi = 4;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (place(mid) > plot.h) hi = mid;
    else lo = mid;
  }
  place(lo);
  const c = lo;
  const r = (a: number) => c * Math.sqrt(f.artistPlays[a]);

  for (let i = 0; i < f.plays.count; i++) {
    const a = f.plays.artist[i];
    const k = f.nthOfArtist[i];
    const d = f.artistPlays[a] === 1 ? 0 : c * Math.sqrt(k + 0.5);
    out.xy[i * 2] = cx[a] + d * Math.cos(k * GOLDEN);
    out.xy[i * 2 + 1] = cy[a] + d * Math.sin(k * GOLDEN);
    out.tone[i] = a < HANDFUL ? TONE.hot : a < TAIL_FROM ? TONE.base : TONE.second;
  }
  if (selected !== null) spotlight(f, out.tone, selected);
  out.dot = Math.max(1 / size.dpr, c * 1.35);
  out.unit = 'artist';
  out.mark = (a) => ({ x: cx[a] - r(a), y: cy[a] - r(a), w: 2 * r(a), h: 2 * r(a) });

  const t = tail(f);
  const line = (b: number, text: string, tone: ToneName) =>
    out.notes.push({ x: plot.x, y: headY[b], text, align: 'left', tone: selected === null ? tone : 'base' });
  line(0, `Top ${HANDFUL} artists: ${pct(t.handfulShare)} of hours`, 'hot');
  line(1, `Next ${num(TAIL_FROM - HANDFUL)}: ${pct(t.middleShare)}`, 'base');
  line(2, `Other ${num(t.tailArtists)}: ${pct(t.tailShare)}`, 'second');
  for (let a = 0; a < named; a++)
    out.notes.push({
      x: cx[a],
      y: nameY[a],
      text: f.plays.artists[a],
      align: 'center',
      tone: 'base',
      w: Math.max(58, 2 * r(a)),
    });
  return out;
}

/* ---------- Finding the dot under the pointer ---------- */

const CELL = 12;

/** Buckets the settled dots into a grid so a lookup reads a few cells, not every play. */
export function dotFinder({ xy }: Pick<Layout, 'xy'>, w: number, h: number) {
  const cols = Math.ceil(w / CELL) + 1;
  const rows = Math.ceil(h / CELL) + 1;
  const n = xy.length / 2;
  const cell = (i: number) =>
    clamp(0, Math.floor(xy[i * 2 + 1] / CELL), rows - 1) * cols +
    clamp(0, Math.floor(xy[i * 2] / CELL), cols - 1);
  const start = new Uint32Array(cols * rows + 1);
  for (let i = 0; i < n; i++) start[cell(i) + 1]++;
  for (let c = 0; c < cols * rows; c++) start[c + 1] += start[c];
  const next = start.slice();
  const items = new Uint32Array(n);
  for (let i = 0; i < n; i++) items[next[cell(i)]++] = i;

  /** Nearest dot within one cell size of the point, or -1. */
  return (x: number, y: number): number => {
    const c = Math.floor(x / CELL);
    const r = Math.floor(y / CELL);
    let best = -1;
    let bestD = CELL * CELL;
    for (let rr = Math.max(0, r - 1); rr <= Math.min(rows - 1, r + 1); rr++)
      for (let cc = Math.max(0, c - 1); cc <= Math.min(cols - 1, c + 1); cc++)
        for (let k = start[rr * cols + cc]; k < start[rr * cols + cc + 1]; k++) {
          const i = items[k];
          const d = (xy[i * 2] - x) ** 2 + (xy[i * 2 + 1] - y) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
    return best;
  };
}

import { LAND_H, WORLD_W, type CountryShape } from '../data/geo';
import {
  DAY,
  HANDFUL,
  WEEKDAYS,
  artistBlocks,
  clock,
  hourOf,
  monthName,
  num,
  pct,
  plural,
  shortMonth,
  weekdayOf,
  type Facts,
} from './facts';

/** The ways the same plays can be laid out. */
export type Arrangement = 'field' | 'months' | 'week' | 'length' | 'artists' | 'lifelines' | 'map';

/** What a dot means. Anything from SECOND up is drawn on top; from SLOTS on, one colour per genre. */
export const TONE = { dim: 0, base: 1, second: 2, hot: 3, slots: 4 } as const;
export type ToneName = 'dim' | 'base' | 'second' | 'hot';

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
  /** Longest width; `wrap` breaks the text there, otherwise it is cut with an ellipsis. */
  w?: number;
  wrap?: boolean;
}
/** What the arrow keys step through and the readout sums up: months, artists, hours of the week and so on. */
export interface Groups {
  /** Plural name, for the keyboard label. */
  label: string;
  n: number;
  /** Group of play i, -1 for none. */
  of: (i: number) => number;
  name: (g: number) => string;
  rect: (g: number) => Rect;
  round?: boolean;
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
  /** One thin line per lifeline, from the first play to the last. */
  spans: Array<{ x1: number; x2: number; y: number }>;
  callouts: Callout[];
  notes: Note[];
  /** Where the world map goes, in map units per pixel. */
  land?: { x: number; y: number; scale: number };
  groups: Groups;
}

export interface Size {
  w: number;
  h: number;
  dpr: number;
  /** Height left for the opening chart under the title. */
  openingH: number;
}

/** Where each artist is from, when that is known. */
export interface Homes {
  countries: CountryShape[];
  /** Index into `countries` per artist, -1 when unknown. */
  of: Int16Array;
}

export interface Frame {
  plot: Rect;
  dpr: number;
  /** Phone width. */
  narrow: boolean;
  homes?: Homes;
}

export const clamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Largest dot, CSS pixels: a history of twenty plays gets big dots, not one giant one. */
const DOT_CAP = 14;
const looseDot = (count: number, area: number) =>
  clamp(1, Math.sqrt(area / count) * 0.8, clamp(2.2, 11 - 2.2 * Math.log10(count), 8));

export function blank(f: Facts, { plot }: Frame, tone: Uint8Array): Layout {
  return {
    xy: new Float32Array(f.plays.count * 2),
    tone,
    dot: 1,
    plot,
    xTicks: [],
    yTicks: [],
    windows: [],
    spans: [],
    callouts: [],
    notes: [],
    groups: monthGroups(f, () => plot),
  };
}

export const monthGroups = (f: Facts, rect: (m: number) => Rect): Groups => ({
  label: 'Months',
  n: f.months.length,
  of: (i) => f.monthOf[i],
  name: (m) => monthName(f.months[m]),
  rect,
});

/** The tones in use, highest first. */
function tonesIn(tone: Uint8Array): number[] {
  const seen = new Uint8Array(256);
  for (let i = 0; i < tone.length; i++) seen[tone[i]] = 1;
  return [...seen.keys()].filter((t) => seen[t]).reverse();
}

/* ---------- Time axis ---------- */

const YEAR_START = (y: number) => Date.UTC(y, 0, 1) / 1000;

/** First day and last day of the history, whole days. */
function timeSpan({ plays: { local, count } }: Facts) {
  const t0 = local[0] - (local[0] % DAY);
  const last = Math.max(local[count - 1], local[0]);
  return { t0, t1: last - (last % DAY) + DAY };
}

/** Year, month or day labels: the finest step whose labels still fit. */
export function timeTicks(t0: number, t1: number, width: number, finest: 'day' | 'month' = 'day') {
  const pxPerDay = (width * DAY) / (t1 - t0);
  const narrow = width < 520;
  const from = new Date(t0 * 1000);
  const y0 = from.getUTCFullYear();
  const m0 = from.getUTCMonth();
  type Tick = { sec: number; text: string };
  const collect = (next: (k: number) => Tick) => {
    const out: Tick[] = [];
    for (let k = 0; k < 400; k++) {
      const t = next(k);
      if (t.sec >= t1) break;
      out.push({ ...t, sec: Math.max(t.sec, t0) });
    }
    return out;
  };
  const year = (step: number) =>
    collect((k) => {
      const y = y0 + k * step;
      return { sec: YEAR_START(y), text: narrow ? `\u2019${String(y % 100).padStart(2, '0')}` : String(y) };
    });
  const month = (step: number) =>
    collect((k) => {
      const at = { year: y0 + Math.floor((m0 + k * step) / 12), month: (m0 + k * step) % 12 };
      const name = shortMonth(at);
      // The year is written once, and again each January.
      return {
        sec: Date.UTC(at.year, at.month, 1) / 1000,
        text: k === 0 || at.month < step ? name : name.slice(0, 3),
      };
    });
  const day = (step: number) =>
    collect((k) => {
      const sec = t0 + k * step * DAY;
      const d = new Date(sec * 1000);
      return {
        sec,
        text: `${d.getUTCDate()} ${shortMonth({ year: 0, month: d.getUTCMonth() }).slice(0, 3)}`,
      };
    });
  const options: Array<[days: number, room: number, make: () => Tick[]]> = [
    ...(finest === 'day'
      ? ([1, 2, 7].map((s) => [s, 48, () => day(s)]) as Array<[number, number, () => Tick[]]>)
      : []),
    ...([1, 3].map((s) => [s * 30, 64, () => month(s)]) as Array<[number, number, () => Tick[]]>),
    ...([1, 2, 5].map((s) => [s * 365, narrow ? 26 : 40, () => year(s)]) as Array<
      [number, number, () => Tick[]]
    >),
  ];
  const pick = options.find(([days, room]) => days * pxPerDay >= room) ?? options[options.length - 1];
  const ticks = pick[2]();
  const x = (t: Tick) => ((t.sec - t0) / (t1 - t0)) * width;
  // The first step is often cut short; its label goes when the next one would touch it.
  return ticks.filter((t, k) => !ticks[k + 1] || x(ticks[k + 1]) - x(t) >= pick[1] * 0.85);
}

/** The same ticks for a chart with one column per month. */
export function monthTicks(f: Facts, colX: (m: number) => number, width: number) {
  const { months } = f;
  const start = (m: (typeof months)[number]) => Date.UTC(m.year, m.month, 1) / 1000;
  const last = months[months.length - 1];
  const end = Date.UTC(last.year, last.month + 1, 1) / 1000;
  return timeTicks(start(months[0]), end, width, 'month').map(({ sec, text }) => ({
    x: colX(months.findIndex((m) => start(m) >= sec)),
    text,
  }));
}

/* ---------- Every play by date and hour ---------- */

export function field(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot } = frame;
  const out = blank(f, frame, tone);
  const { local, count } = f.plays;
  const { x, y } = fieldScale(f, plot);
  for (let i = 0; i < count; i++) {
    out.xy[i * 2] = x(local[i]);
    out.xy[i * 2 + 1] = y((local[i] % DAY) / 3600);
  }
  const { t0, t1 } = timeSpan(f);
  out.dot = looseDot(count, plot.w * plot.h);
  out.yTicks = [0, 6, 12, 18, 24].map((hour) => ({ y: y(hour), text: clock(hour) }));
  out.xTicks = timeTicks(t0, t1, plot.w).map((t) => ({ x: x(t.sec), text: t.text }));
  out.groups = monthGroups(f, (m) => {
    const { year, month } = f.months[m];
    const from = x(Math.max(t0, Date.UTC(year, month, 1) / 1000));
    const to = x(Math.min(t1, Date.UTC(year, month + 1, 1) / 1000));
    return { x: from, y: plot.y, w: Math.max(1, to - from), h: plot.h };
  });
  return out;
}

export function fieldScale(f: Facts, plot: Rect) {
  const { t0, t1 } = timeSpan(f);
  return {
    x: (sec: number) => plot.x + ((sec - t0) / (t1 - t0)) * plot.w,
    y: (hour: number) => plot.y + (hour / 24) * plot.h,
  };
}

/* ---------- Stacks ---------- */

/**
 * Dot grid of one column, in device pixels: whole steps across, and rows that overlap a little when a screen
 * has fewer pixels than plays, so heights always stay in proportion. `cap` is the largest a dot may get.
 */
export function packing(colW: number, h: number, most: number, cap = Infinity) {
  let best = { cols: 1, px: 1, py: 0, score: 0 };
  for (let cols = 1; cols <= colW; cols++) {
    const px = Math.min(cap, Math.floor(colW / cols));
    const fit = Math.min(cap, h / Math.ceil(most / cols));
    // Whole rows look cleaner, unless rounding down would cost much height.
    const py = Math.floor(fit) / fit > 0.8 ? Math.floor(fit) : fit;
    const score = Math.min(px, py) + (px * cols) / colW / 100;
    if (score > best.score) best = { cols, px, py, score };
  }
  return best;
}

interface Stacks {
  dpr: number;
  columns: number;
  /** Column of play i, or -1 to leave it where it is. */
  col: (i: number) => number;
  /** Column width and total height, CSS pixels. */
  colW: number;
  h: number;
  /** Left edge and baseline of a column. */
  x: (c: number) => number;
  base: (c: number) => number;
  /** Plays at full height; by default the tallest column. */
  most?: number;
}

/** Piles plays up from a baseline, highest tones at the bottom, where columns are easy to compare. */
export function pile(out: Layout, { dpr, columns, col, colW, h, x, base, most }: Stacks) {
  const n = out.tone.length;
  const counts = new Uint32Array(columns);
  const colOf = new Int32Array(n);
  for (let i = 0; i < n; i++) if ((colOf[i] = col(i)) >= 0) counts[colOf[i]]++;
  const full = most ?? Math.max(1, ...counts);
  const wide = Math.max(1, Math.floor(colW * dpr));
  const pack = packing(wide, Math.floor(h * dpr), full, Math.round(DOT_CAP * dpr));
  const dot = Math.min(Math.max(pack.px, 2), Math.ceil(pack.py));
  const seen = new Uint32Array(columns);
  const left = Int32Array.from(counts, (_, c) => Math.round(x(c) * dpr));
  const floor = Int32Array.from(counts, (_, c) => Math.round(base(c) * dpr));
  for (const t of tonesIn(out.tone)) {
    for (let i = 0; i < n; i++) {
      const c = colOf[i];
      if (c < 0 || out.tone[i] !== t) continue;
      const k = seen[c]++;
      out.xy[i * 2] = (left[c] + (k % pack.cols) * pack.px + dot / 2) / dpr;
      out.xy[i * 2 + 1] = (floor[c] - Math.round(Math.floor(k / pack.cols) * pack.py) - dot / 2) / dpr;
    }
  }
  const height = (plays: number) => (Math.ceil(plays / pack.cols) * pack.py) / dpr;
  const width = ((pack.cols - 1) * pack.px + dot) / dpr;
  return {
    dot: dot / dpr,
    width,
    height,
    counts,
    most: full,
    rect: (c: number): Rect => ({
      x: x(c),
      y: base(c) - height(counts[c]),
      w: width,
      h: height(counts[c]),
    }),
  };
}

/** Month columns across the whole plot, on whole device pixels unless that would waste a tenth of the width. */
export function monthColumns(f: Facts, plot: Rect, dpr: number) {
  const exact = Math.min(plot.w / f.months.length, 96) * dpr;
  const step = ((exact % 1) / exact > 0.1 ? exact : Math.floor(exact)) / dpr;
  const gap = Math.max(1, Math.round(step * dpr * 0.12)) / dpr;
  return { x: (m: number) => plot.x + m * step, colW: step - gap, width: step * f.months.length };
}

/** Two to four round steps of plays. */
export function playTicks(most: number, base: number, height: (n: number) => number) {
  if (most < 2) return [0, 1].map((n) => ({ y: base - height(n), text: String(n) }));
  const power = 10 ** Math.floor(Math.log10(most / 2));
  const step = [5, 2, 1].map((k) => k * power).find((s) => most / s >= 2)!;
  return Array.from({ length: Math.floor(most / step) + 1 }, (_, k) => ({
    y: base - height(k * step),
    text: num(k * step),
  }));
}

export function months(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr } = frame;
  const out = blank(f, frame, tone);
  const base = plot.y + plot.h;
  const { x, colW, width } = monthColumns(f, plot, dpr);
  const stack = pile(out, {
    dpr,
    columns: f.months.length,
    col: (i) => f.monthOf[i],
    colW,
    h: plot.h,
    x,
    base: () => base,
  });
  out.dot = stack.dot;
  out.groups = monthGroups(f, stack.rect);
  out.xTicks = monthTicks(f, x, width);
  out.yTicks = playTicks(stack.most, base, stack.height);
  return out;
}

/** A small histogram of the day for each weekday, all on one scale. */
export function week(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr, narrow } = frame;
  const out = blank(f, frame, tone);
  const { local } = f.plays;
  const row = plot.h / 7;
  const step = plot.w / 24;
  const x = (c: number) => plot.x + (c % 24) * step;
  const base = (c: number) => plot.y + (Math.floor(c / 24) + 1) * row - 2;
  const stack = pile(out, {
    dpr,
    columns: 168,
    col: (i) => weekdayOf(local[i]) * 24 + hourOf(local[i]),
    colW: step - Math.max(1, step * 0.1),
    h: row - 8,
    x,
    base,
  });
  out.dot = stack.dot;
  out.yTicks = WEEKDAYS.map((d, k) => ({ y: plot.y + (k + 0.62) * row, text: d.slice(0, 3) }));
  out.spans = WEEKDAYS.map((_, k) => ({ x1: plot.x, x2: plot.x + plot.w, y: base(k * 24) }));
  out.xTicks = Array.from({ length: 24 / (narrow ? 6 : 3) }, (_, k) => k * (narrow ? 6 : 3)).map((h) => ({
    x: x(h),
    text: clock(h),
  }));
  out.groups = {
    label: 'Hours of the week',
    n: 168,
    of: (i) => weekdayOf(local[i]) * 24 + hourOf(local[i]),
    name: (c) => `${WEEKDAYS[Math.floor(c / 24)]}, ${clock(c % 24)} to ${clock((c + 1) % 24)}`,
    rect: stack.rect,
  };
  return out;
}

/** Ten-second bins up to eight minutes, then one bin for everything longer. */
export const LENGTH_BIN = 10;
const LENGTH_BINS = 48;
const lengthBin = (ms: number) => Math.min(LENGTH_BINS, Math.floor(ms / 1000 / LENGTH_BIN));

export function length(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr, narrow } = frame;
  const out = blank(f, frame, tone);
  const { ms } = f.plays;
  // The last bin stands apart: it is not ten seconds wide.
  const step = plot.w / (LENGTH_BINS + 2);
  const x = (c: number) => plot.x + (c === LENGTH_BINS ? c + 1 : c) * step;
  const base = plot.y + plot.h;
  const stack = pile(out, {
    dpr,
    columns: LENGTH_BINS + 1,
    col: (i) => lengthBin(ms[i]),
    colW: step - Math.max(1, step * 0.12),
    h: plot.h,
    x,
    base: () => base,
  });
  const text = (sec: number) => (sec % 60 ? `${Math.floor(sec / 60)}:${sec % 60}` : `${sec / 60} min`);
  out.dot = stack.dot;
  out.yTicks = playTicks(stack.most, base, stack.height);
  out.xTicks = [0, 1, 2, 3, 4, 5, 6, 7]
    .filter((m) => !narrow || m % 2 === 0)
    .map((m) => ({ x: x((m * 60) / LENGTH_BIN), text: m ? `${m} min` : '0' }));
  out.notes.push({
    x: plot.x + plot.w,
    y: base + 6,
    text: narrow ? '8+' : '8 or more',
    align: 'right',
    tone: 'dim',
  });
  out.groups = {
    label: 'Lengths',
    n: LENGTH_BINS + 1,
    of: (i) => lengthBin(ms[i]),
    name: (c) =>
      c === LENGTH_BINS
        ? '8 minutes or longer'
        : c === 0
          ? `Under ${LENGTH_BIN} seconds`
          : c * LENGTH_BIN < 60
            ? `${c * LENGTH_BIN} to ${(c + 1) * LENGTH_BIN} seconds`
            : `${text(c * LENGTH_BIN)} to ${text((c + 1) * LENGTH_BIN)}`,
    rect: stack.rect,
  };
  return out;
}

/* ---------- One disc per artist ---------- */

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Fills discs from the middle, highest tones first. `disc` is the disc of play i, -1 to skip it. */
function fillDiscs(
  out: Layout,
  c: number,
  cx: ArrayLike<number>,
  cy: ArrayLike<number>,
  disc: (i: number) => number,
) {
  const seen = new Uint32Array(cx.length);
  const only = (d: number) => counts[d] === 1;
  const counts = new Uint32Array(cx.length);
  const n = out.tone.length;
  for (let i = 0; i < n; i++) if (disc(i) >= 0) counts[disc(i)]++;
  for (const t of tonesIn(out.tone)) {
    for (let i = 0; i < n; i++) {
      const d = disc(i);
      if (out.tone[i] !== t || d < 0) continue;
      const k = seen[d]++;
      const r = only(d) ? 0 : c * Math.sqrt(k + 0.5);
      out.xy[i * 2] = cx[d] + r * Math.cos(k * GOLDEN);
      out.xy[i * 2 + 1] = cy[d] + r * Math.sin(k * GOLDEN);
    }
  }
}

export function artists(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr, narrow } = frame;
  const out = blank(f, frame, tone);
  const n = f.artistPlays.length;
  const cx = new Float32Array(n);
  const cy = new Float32Array(n);
  const named = narrow ? 3 : HANDFUL;
  const nameH = narrow ? 30 : 44;
  const heading = 24;
  const blocks = artistBlocks(f);
  const headY: number[] = [];
  const nameY: number[] = [];
  const slotOf = (a: number, d: number) => (a < named ? Math.max(d, narrow ? 54 : 62) : d);

  // Discs run in reading order, most hours first; c is the dot spacing that fills the height exactly.
  const place = (c: number) => {
    let y = plot.y;
    for (const [b, block] of blocks.entries()) {
      headY[b] = y;
      y += heading;
      let a = block.from;
      while (a < block.to) {
        const rowStart = a;
        let x = 0;
        let rowH = 0;
        for (; a < block.to; a++) {
          const d = 2 * c * Math.sqrt(f.artistPlays[a]) + 1.2 * c;
          const slot = slotOf(a, d);
          if (slot > plot.w) return Infinity;
          if (x + slot > plot.w && a > rowStart) break;
          cx[a] = plot.x + x + slot / 2;
          x += slot;
          rowH = Math.max(rowH, d);
        }
        // One disc left over from the top artists looks like a rank of its own: go a size smaller.
        if (b === 0 && rowStart > 0 && a === rowStart + 1 && a === block.to) return Infinity;
        for (let k = rowStart; k < a; k++) {
          cy[k] = y + rowH / 2;
          if (k < named) nameY[k] = y + rowH + 2;
        }
        y += rowH + (rowStart < named ? nameH : 0);
      }
      y += b < blocks.length - 1 ? 8 : 0;
    }
    return y - plot.y;
  };
  // Rows wrap as discs grow, so a larger size can fit where a smaller one does not: try from the top.
  let c = DOT_CAP / 1.35;
  while (c > 0.02 && place(c) > plot.h) c *= 0.985;
  const r = (a: number) => c * Math.sqrt(f.artistPlays[a]);

  fillDiscs(out, c, cx, cy, (i) => f.plays.artist[i]);
  out.dot = Math.max(1 / dpr, c * 1.35);
  out.groups = {
    label: 'Artists, most hours first',
    n,
    of: (i) => f.plays.artist[i],
    name: (a) => f.plays.artists[a],
    rect: (a) => ({ x: cx[a] - r(a), y: cy[a] - r(a), w: 2 * r(a), h: 2 * r(a) }),
    round: true,
  };
  for (const [b, { from, to, share }] of blocks.entries()) {
    const size = num(to - from);
    const lead = b === 0 ? (to === n ? 'All' : 'Top') : b === blocks.length - 1 && b > 1 ? 'Other' : 'Next';
    const who = b === 0 ? ` ${to - from === 1 ? 'artist' : 'artists'}` : '';
    out.notes.push({
      x: plot.x,
      y: headY[b],
      text:
        lead === 'All'
          ? `${size}${who}`
          : `${lead} ${size}${who}: ${pct(share)}${b === 0 ? ' of hours' : ''}`,
      align: 'left',
      tone: 'base',
    });
  }
  for (let a = 0; a < Math.min(named, n); a++)
    out.notes.push({
      x: cx[a],
      y: nameY[a],
      text: f.plays.artists[a],
      align: 'center',
      tone: 'base',
      w: Math.max(58, 2 * r(a)),
      wrap: true,
    });
  return out;
}

/* ---------- One row per artist, in the order they were found ---------- */

/** The most played artists that get a row, oldest first play at the top. */
export function lifelineArtists(f: Facts, rows: number): number[] {
  const out: number[] = [];
  for (let a = 0; a < f.artistPlays.length && out.length < rows; a++) if (f.artistPlays[a] > 1) out.push(a);
  return out.sort((a, b) => f.firstPlay[a] - f.firstPlay[b]);
}

const STRIP_COL = 6;

export function lifelines(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr, narrow } = frame;
  const out = blank(f, frame, tone);
  const { plays } = f;
  const nameW = narrow ? 104 : 176;
  const stripH = Math.max(28, Math.round(plot.h * 0.13));
  const rowsH = plot.h - stripH - 30;
  const picks = lifelineArtists(f, clamp(3, Math.floor(rowsH / (narrow ? 21 : 19)), 30));
  const rowH = Math.min(56, rowsH / Math.max(1, picks.length));
  // The names need more room than the other charts' numbers, and take it from the left of the plot.
  const left = plot.x - 40;
  const box: Rect = { ...plot, x: left + nameW, w: plot.w + 40 - nameW };
  const { t0, t1 } = timeSpan(f);
  const x = (s: number) => box.x + ((s - t0) / (t1 - t0)) * box.w;
  const y = (r: number) => plot.y + (r + 0.5) * rowH;

  const rowOf = new Int32Array(f.artistPlays.length).fill(-1);
  picks.forEach((a, r) => (rowOf[a] = r));
  const colPx = 4;
  const cols = Math.ceil(box.w / colPx) + 1;
  const cell = (i: number, r: number) => r * cols + Math.floor((x(plays.local[i]) - box.x) / colPx);
  const inCell = new Uint32Array(Math.max(1, picks.length * cols));
  for (let i = 0; i < plays.count; i++) {
    const r = rowOf[plays.artist[i]];
    if (r >= 0) inCell[cell(i, r)]++;
  }
  const most = inCell.reduce((a, b) => Math.max(a, b), 1);
  out.dot = Math.min(rowH * 0.5, looseDot(plays.count, box.w * rowsH * 0.5));
  // A row swells with the square root of its plays, so one play and a hundred in a week both show.
  const swell = Math.max(0, rowH * 0.94 - out.dot);
  const seen = new Uint32Array(inCell.length);
  for (let i = 0; i < plays.count; i++) {
    const r = rowOf[plays.artist[i]];
    if (r < 0) continue;
    const c = cell(i, r);
    const k = seen[c]++;
    const thick = inCell[c] < 2 ? 0 : swell * Math.sqrt(inCell[c] / most);
    out.xy[i * 2] = x(plays.local[i]);
    out.xy[i * 2 + 1] = y(r) + (((k + 0.5) * 0.618034) % 1) * thick - thick / 2;
  }
  out.spans = picks.map((a, r) => ({
    x1: x(plays.local[f.firstPlay[a]]),
    x2: x(plays.local[f.lastPlay[a]]),
    y: y(r),
  }));

  const floor = plot.y + plot.h;
  const others = f.artistPlays.length - picks.length;
  if (others > 0) {
    pile(out, {
      dpr,
      // Columns of equal time under the same axis, also in a history of a few days.
      columns: Math.floor(box.w / STRIP_COL) + 1,
      col: (i) => (rowOf[plays.artist[i]] < 0 ? Math.floor((x(plays.local[i]) - box.x) / STRIP_COL) : -1),
      colW: STRIP_COL - 1,
      h: stripH,
      x: (k) => box.x + k * STRIP_COL,
      base: () => floor,
    });
    out.notes.push({
      x: left,
      y: floor - stripH / 2 - 9,
      text: `${num(others)} more`,
      align: 'left',
      tone: 'dim',
      w: nameW - 8,
    });
  }
  for (const [r, a] of picks.entries())
    out.notes.push({
      x: left,
      y: y(r) - 9,
      text: plays.artists[a],
      align: 'left',
      tone: 'base',
      w: nameW - 8,
    });
  out.xTicks = timeTicks(t0, t1, box.w).map((t) => ({ x: x(t.sec), text: t.text }));
  out.groups = {
    label: 'Artists, first found at the top',
    n: picks.length + (others > 0 ? 1 : 0),
    of: (i) => (rowOf[plays.artist[i]] < 0 ? picks.length : rowOf[plays.artist[i]]),
    name: (r) => (r < picks.length ? plays.artists[picks[r]] : `${num(others)} more`),
    rect: (r) => {
      if (r === picks.length) return { x: box.x, y: floor - stripH, w: box.w, h: stripH };
      const { x1, x2 } = out.spans[r];
      return { x: x1, y: y(r) - rowH / 2 + 1, w: Math.max(4, x2 - x1), h: rowH - 2 };
    },
  };
  return out;
}

/* ---------- Origins: one disc per country, on the map ---------- */

const MAP = { w: WORLD_W, h: LAND_H };
/** Room for a name above or below a disc at the edge of the map. */
const NAME_H = 16;

export function map(f: Facts, frame: Frame, tone: Uint8Array): Layout {
  const { plot, dpr, narrow } = frame;
  const homes = frame.homes ?? { countries: [], of: new Int16Array(f.artistPlays.length).fill(-1) };
  const out = blank(f, frame, tone);
  const { plays } = f;
  const n = homes.countries.length;
  const counts = new Uint32Array(n + 1);
  for (let a = 0; a < f.artistPlays.length; a++)
    counts[homes.of[a] < 0 ? n : homes.of[a]] += f.artistPlays[a];
  const unknown = counts[n];

  const left = plot.x - 40;
  const width = plot.w + 40;
  const stripRoom = unknown ? 26 : 0;
  // Strip and discs share one dot spacing, so their areas can be compared.
  const landArea = (MAP.w * MAP.h * (width / MAP.w) ** 2) / (narrow ? 5 : 7);
  const largest = Math.max(1, ...counts.slice(0, n));
  let c = Math.min(
    DOT_CAP / 1.35,
    Math.sqrt(landArea / (Math.PI * Math.max(1, plays.count - unknown))),
    (plot.h * 0.19) / Math.sqrt(largest),
  );
  const cell = () => c * Math.sqrt(Math.PI);
  const stripH = () => (unknown ? Math.ceil(unknown / Math.floor(width / cell())) * cell() : 0);
  while (stripH() > plot.h * 0.3) c *= 0.96;
  const mapH = plot.h - stripH() - stripRoom;
  const scale = Math.min(width / MAP.w, mapH / MAP.h);
  const land = { x: left + (width - MAP.w * scale) / 2, y: plot.y + (mapH - MAP.h * scale) / 2, scale };
  out.land = land;

  const r = homes.countries.map((_, k) => c * Math.sqrt(counts[k]) + c * 0.6);
  const home = homes.countries.map((h) => [land.x + h.centroid[0] * scale, land.y + h.centroid[1] * scale]);
  const at = home.map((p) => [...p]);
  // Discs push each other apart just enough not to overlap, and drift back home.
  for (let round = 0; round < 120; round++) {
    for (let a = 0; a < n; a++) {
      at[a][0] += (home[a][0] - at[a][0]) * 0.05;
      at[a][1] += (home[a][1] - at[a][1]) * 0.05;
    }
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const dx = at[b][0] - at[a][0] || 0.01;
        const dy = at[b][1] - at[a][1];
        const d = Math.hypot(dx, dy);
        const push = r[a] + r[b] + 1 - d;
        if (push <= 0) continue;
        const share = r[b] / (r[a] + r[b]);
        at[a][0] -= (dx / d) * push * share;
        at[a][1] -= (dy / d) * push * share;
        at[b][0] += (dx / d) * push * (1 - share);
        at[b][1] += (dy / d) * push * (1 - share);
      }
    for (let a = 0; a < n; a++) {
      at[a][0] = clamp(left + r[a], at[a][0], left + width - r[a]);
      at[a][1] = clamp(plot.y + NAME_H + r[a], at[a][1], plot.y + mapH - NAME_H - r[a]);
    }
  }
  const discOf = (i: number) => homes.of[plays.artist[i]];
  fillDiscs(
    out,
    c,
    at.map((p) => p[0]),
    at.map((p) => p[1]),
    discOf,
  );
  out.dot = Math.max(1 / dpr, c * 1.35);
  const stripTop = plot.y + plot.h - stripH();
  if (unknown) {
    const perRow = Math.floor(width / cell());
    let k = 0;
    for (const t of tonesIn(tone))
      for (let i = 0; i < plays.count; i++) {
        if (tone[i] !== t || discOf(i) >= 0) continue;
        out.xy[i * 2] = left + ((k % perRow) + 0.5) * cell();
        out.xy[i * 2 + 1] = stripTop + (Math.floor(k++ / perRow) + 0.5) * cell();
      }
    out.notes.push({
      x: left,
      y: stripTop - 20,
      text: `No country known: ${plural(unknown, 'play')}, ${pct(unknown / plays.count)}`,
      align: 'left',
      tone: 'dim',
    });
  }
  const order = homes.countries.map((_, k) => k).sort((a, b) => counts[b] - counts[a]);
  out.notes.push(...discNames(order, homes.countries, at, r, { x: left, y: plot.y, w: width, h: mapH }));
  const strip: Rect = { x: left, y: stripTop, w: width, h: stripH() };
  out.groups = {
    label: 'Countries, most plays first',
    n: n + (unknown ? 1 : 0),
    of: (i) => {
      const d = discOf(i);
      return d < 0 ? n : rankOf[d];
    },
    name: (g) => (g < n ? homes.countries[order[g]].name : 'No country known'),
    rect: (g) => {
      const d = order[g];
      return g < n ? { x: at[d][0] - r[d], y: at[d][1] - r[d], w: 2 * r[d], h: 2 * r[d] } : strip;
    },
    round: true,
  };
  const rankOf = new Int32Array(n);
  order.forEach((d, g) => (rankOf[d] = g));
  return out;
}

/** Country names, biggest first: below the disc, or above, right or left. A name that would touch something is left out. */
function discNames(
  order: number[],
  countries: CountryShape[],
  at: number[][],
  r: number[],
  box: Rect,
): Note[] {
  type Box = [number, number, number, number];
  const taken: Box[] = [];
  const hits = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const out: Note[] = [];
  for (const d of order) {
    const { name } = countries[d];
    const w = name.length * 6.6 + 4;
    const [x, y] = at[d];
    const spots: Array<[Box, Pick<Note, 'x' | 'y' | 'align'>]> = [
      [[x - w / 2, y + r[d], x + w / 2, y + r[d] + 15], { x, y: y + r[d] + 1, align: 'center' }],
      [[x - w / 2, y - r[d] - 15, x + w / 2, y - r[d]], { x, y: y - r[d] - 15, align: 'center' }],
      [[x + r[d] + 3, y - 8, x + r[d] + 3 + w, y + 8], { x: x + r[d] + 4, y: y - 9, align: 'left' }],
      [[x - r[d] - 3 - w, y - 8, x - r[d] - 3, y + 8], { x: x - r[d] - 4, y: y - 9, align: 'right' }],
    ];
    for (const [b, spot] of spots) {
      if (b[0] < box.x || b[1] < box.y || b[2] > box.x + box.w || b[3] > box.y + box.h) continue;
      if (taken.some((t) => hits(b, t))) continue;
      if (at.some((p, k) => k !== d && hits(b, [p[0] - r[k], p[1] - r[k], p[0] + r[k], p[1] + r[k]])))
        continue;
      taken.push(b);
      out.push({ ...spot, text: name, tone: 'base' });
      break;
    }
  }
  return out;
}

export const ARRANGE: Record<Arrangement, (f: Facts, frame: Frame, tone: Uint8Array) => Layout> = {
  field,
  months,
  week,
  length,
  artists,
  lifelines,
  map,
};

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

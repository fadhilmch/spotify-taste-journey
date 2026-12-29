import {
  AWAY_DAYS,
  DAY,
  WEEKDAYS,
  WINDOW_HOURS,
  argMax,
  artistBlocks,
  clock,
  forwardShare,
  fullYears,
  hourOf,
  monthName,
  monthRange,
  num,
  pct,
  playsIn,
  plural,
  shortMonth,
  spellsIn,
  steadiestRun,
  weekdayOf,
  type Facts,
  type Year,
} from './facts';
import {
  TONE,
  artists,
  blank,
  clamp,
  field,
  fieldScale,
  length,
  lifelines,
  map,
  monthColumns,
  monthGroups,
  monthTicks,
  months,
  pile,
  playTicks,
  week,
  type Arrangement,
  type Callout,
  type Frame,
  type Homes,
  type Layout,
  type Rect,
  type Size,
  type ToneName,
} from './layouts';
import { END } from './plays';

const CALLOUT_ROW = 22;

/* ---------- Story scenes: an arrangement plus what the text points at ---------- */

export type SceneKind = Arrangement | 'window' | 'lifted' | 'years';
export interface Scene {
  kind: SceneKind;
  /** What a lifted scene is about: an artist, or one track. */
  artist?: number;
  track?: number;
}

/** From this width the captions sit beside the chart; same breakpoint in dots.css. */
export const WIDE = 1000;
export const isNarrow = (w: number) => w < 600;

/** Same numbers as --dot-pad and --dot-col in dots.css. */
export function plotRect(kind: SceneKind, { w, h, openingH }: Size): Rect {
  const pad = clamp(16, w * 0.025, 48);
  const wide = w >= WIDE;
  const left = !wide || kind === 'field' ? pad + 40 : pad + clamp(290, w * 0.24, 400) + 72;
  const top = 64;
  const bottom = (wide && kind === 'field' ? openingH : h) - (wide && kind !== 'field' ? 52 : 30);
  return { x: left, y: top, w: w - pad - left, h: Math.max(120, bottom - top) };
}

type Draw = (f: Facts, scene: Scene, frame: Frame, selected: number | null) => Layout;

export function layoutScene(
  f: Facts,
  scene: Scene,
  size: Size,
  selected: number | null,
  homes?: Homes,
): Layout {
  const frame: Frame = { plot: plotRect(scene.kind, size), dpr: size.dpr, narrow: isNarrow(size.w), homes };
  const special: Partial<Record<SceneKind, Draw>> = {
    window: windowScene,
    months: peakScene,
    lifted: liftedScene,
    years: yearsScene,
    week: weekScene,
    length: lengthScene,
    artists: artistsScene,
    lifelines: lifelinesScene,
    map: mapScene,
  };
  const draw = special[scene.kind];
  if (draw) return draw(f, scene, frame, selected);
  return field(f, frame, selected === null ? plain(f) : spotlight(f, selected));
}

const plain = (f: Facts) => new Uint8Array(f.plays.count).fill(TONE.base);

/** Light up one artist and dim the rest. */
function spotlight({ plays }: Facts, a: number, among: ArrayLike<number> = plays.artist): Uint8Array {
  const tone = new Uint8Array(plays.count);
  for (let i = 0; i < plays.count; i++) if (among[i] === a) tone[i] = TONE.hot;
  return tone;
}

/** A frame with room above the plot for rows of callouts. */
const under = (frame: Frame, room: number): Frame => ({
  ...frame,
  plot: { ...frame.plot, y: frame.plot.y + room, h: frame.plot.h - room },
});

const windowScene: Draw = (f, _, frame, selected) => {
  const inner = under(frame, CALLOUT_ROW + 4);
  const { plot } = inner;
  const { local, count } = f.plays;
  const { x, y } = fieldScale(f, plot);
  let tone: Uint8Array;
  if (selected !== null) tone = spotlight(f, selected);
  else {
    tone = new Uint8Array(count);
    const quarterAt = new Map(f.quarters.map((q) => [q.year * 4 + q.quarter - 1, q]));
    const quietOf = f.months.map((m) => quarterAt.get(m.year * 4 + Math.floor(m.month / 3))?.quiet ?? -1);
    for (let i = 0; i < count; i++) {
      const quiet = quietOf[f.monthOf[i]];
      if (quiet >= 0 && (hourOf(local[i]) - quiet + 24) % 24 < WINDOW_HOURS) tone[i] = TONE.hot;
    }
  }
  const out = field(f, inner, tone);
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
    y: frame.plot.y,
    to: plot.y,
    text: `${run.to - run.from + 1} quarters, start ${clock(run.early)} to ${clock(run.late)}`,
    tone: 'hot',
  });
  return out;
};

const peakScene: Draw = (f, scene, frame, selected) => {
  if (selected !== null) return liftedScene(f, { ...scene, artist: selected }, frame, selected);
  const all = f.months;
  const biggest = argMax(all, playsIn);
  const longest = argMax(all, (m) => m.hours);
  const tone = new Uint8Array(f.plays.count);
  tone.fill(TONE.second, all[longest].from, all[longest].to);
  tone.fill(TONE.hot, all[biggest].from, all[biggest].to);
  const out = months(f, under(frame, CALLOUT_ROW * 2 + 6), tone);
  const label = (m: number, value: string, t: ToneName) => ({
    m,
    rect: out.groups.rect(m),
    text: `${monthName(all[m])}: ${value}`,
    tone: t,
  });
  const labels = [label(biggest, plural(playsIn(all[biggest]), 'play'), 'hot')];
  if (longest !== biggest) labels.push(label(longest, plural(all[longest].hours, 'hour'), 'second'));
  out.callouts = leaders(frame.plot, labels);
  return out;
};

/** One artist's or track's plays lifted out of the months, over a strip with everything else. */
const liftedScene: Draw = (f, scene, frame, selected) => {
  const { plays, monthOf, months: all } = f;
  const { plot, dpr } = frame;
  const about = selected ?? scene.artist;
  const tone = about !== undefined ? spotlight(f, about) : spotlight(f, scene.track!, plays.track);
  const out = blank(f, frame, tone);
  const perMonth = new Uint32Array(all.length);
  const hours = new Float64Array(all.length);
  for (let i = 0; i < plays.count; i++)
    if (tone[i]) {
      perMonth[monthOf[i]]++;
      hours[monthOf[i]] += plays.ms[i] / 3_600_000;
    }

  const floor = plot.y + plot.h;
  const stripH = Math.round(plot.h * 0.24);
  const base = floor - stripH - 14;
  const { x, colW, width } = monthColumns(f, plot, dpr);
  const own = pile(out, {
    dpr,
    columns: all.length,
    col: (i) => (tone[i] ? monthOf[i] : -1),
    colW,
    h: base - plot.y - CALLOUT_ROW * 2 - 6,
    x,
    base: () => base,
    // A scale of at least 20 plays keeps a rare artist from filling the chart.
    most: Math.max(20, ...perMonth),
  });
  pile(out, {
    dpr,
    columns: all.length,
    col: (i) => (tone[i] ? -1 : monthOf[i]),
    colW,
    h: stripH,
    x,
    base: () => floor,
    most: Math.max(...all.map(playsIn)),
  });
  out.dot = own.dot;
  out.groups = monthGroups(f, (m) => {
    const top = base - own.height(perMonth[m]);
    return { x: x(m), y: top, w: own.width, h: floor - top };
  });
  out.xTicks = monthTicks(f, x, width);
  out.yTicks = playTicks(own.most, base, own.height);

  const labels =
    about === undefined
      ? []
      : spellsIn(hours)
          .slice(0, 2)
          // A second stretch is named only when it stands out next to the first.
          .filter((s, _, [first]) => s.hours >= first.hours / 4)
          .map((s) => ({
            m: s.peak,
            text: `${monthRange(all[s.from], all[s.to], shortMonth)}: ${plural(s.hours, 'hour')}`,
          }));
  if (!labels.length) {
    const m = argMax([...perMonth], (n) => n);
    labels.push({ m, text: `Most in ${shortMonth(all[m])}: ${plural(perMonth[m], 'play')}` });
  }
  // The caption may be about someone else, so a searched artist is named on the chart.
  labels.sort((a, b) => a.m - b.m);
  if (selected !== null) labels[0].text = `${plays.artists[selected]}, ${labels[0].text}`;
  out.callouts = leaders(
    plot,
    labels.map((l) => ({ ...l, rect: out.groups.rect(l.m), tone: 'hot' as const })),
  );
  return out;
};

/** Oldest on the upper row, so a leader never crosses the label below it. */
const leaders = (
  plot: Rect,
  labels: Array<{ m: number; rect: Rect; text: string; tone: ToneName }>,
): Callout[] =>
  labels
    .sort((a, b) => a.m - b.m)
    .map((l, row) => ({
      x: l.rect.x + l.rect.w / 2,
      y: plot.y + row * CALLOUT_ROW,
      to: l.rect.y - 2,
      text: l.text,
      tone: l.tone,
    }));

/** Plays per hour of the week, Monday 00:00 first. */
export function weekHours({ plays: { local, count } }: Facts): Uint32Array {
  const out = new Uint32Array(168);
  for (let i = 0; i < count; i++) out[weekdayOf(local[i]) * 24 + hourOf(local[i])]++;
  return out;
}

const weekScene: Draw = (f, _, frame, selected) => {
  const by = weekHours(f);
  const top = argMax([...by], (n) => n);
  let tone: Uint8Array;
  if (selected !== null) tone = spotlight(f, selected);
  else {
    tone = plain(f);
    const { local, count } = f.plays;
    for (let i = 0; i < count; i++)
      if (weekdayOf(local[i]) * 24 + hourOf(local[i]) === top) tone[i] = TONE.hot;
  }
  const out = week(f, under(frame, CALLOUT_ROW), tone);
  if (selected === null) {
    const at = out.groups.rect(top);
    out.callouts.push({
      x: at.x + at.w / 2,
      y: frame.plot.y,
      to: at.y - 2,
      text: `${WEEKDAYS[Math.floor(top / 24)]} ${clock(top % 24)}: ${plural(by[top], 'play')}`,
      tone: 'hot',
    });
  }
  return out;
};

const lengthScene: Draw = (f, _, frame, selected) => {
  const { end, count } = f.plays;
  let tone: Uint8Array;
  if (selected !== null) tone = spotlight(f, selected);
  else {
    tone = plain(f);
    for (let i = 0; i < count; i++) if (end[i] === END.forward) tone[i] = TONE.hot;
  }
  const out = length(f, frame, tone);
  if (selected === null) {
    const { share } = forwardShare(f);
    const key = (row: number, text: string, t: ToneName) =>
      out.notes.push({
        x: frame.plot.x + frame.plot.w,
        y: frame.plot.y + row * CALLOUT_ROW,
        text,
        align: 'right',
        tone: t,
      });
    key(0, `Ended on forward: ${pct(share)}`, 'hot');
    key(1, 'Ended any other way', 'base');
  }
  return out;
};

const artistsScene: Draw = (f, _, frame, selected) => {
  const { artist, count } = f.plays;
  if (selected !== null) return artists(f, frame, spotlight(f, selected));
  const tones = [TONE.hot, TONE.base, TONE.second];
  const blocks = artistBlocks(f);
  const tone = new Uint8Array(count);
  for (let i = 0; i < count; i++) tone[i] = tones[blocks.findIndex((b) => artist[i] < b.to)];
  const out = artists(f, frame, tone);
  blocks.forEach((_, b) => (out.notes[b].tone = (['hot', 'base', 'second'] as const)[b]));
  return out;
};

/** True for every artist with a play in the last year of the history. */
export function stillPlayed({ plays, lastPlay }: Facts): boolean[] {
  const since = plays.sec[plays.count - 1] - AWAY_DAYS * DAY;
  return Array.from(lastPlay, (i) => plays.sec[i] >= since);
}

const lifelinesScene: Draw = (f, _, frame, selected) => {
  if (selected !== null) return lifelines(f, frame, spotlight(f, selected));
  const still = stillPlayed(f);
  const { artist, count } = f.plays;
  const tone = plain(f);
  const inner = under(frame, CALLOUT_ROW + 2);
  const rows = lifelines(f, inner, tone);
  // Only the rows light up; the strip of everyone else stays grey.
  for (let i = 0; i < count; i++)
    tone[i] = rows.groups.of(i) < 0 ? TONE.dim : still[artist[i]] ? TONE.hot : TONE.base;
  rows.notes.push({
    x: frame.plot.x + frame.plot.w,
    y: frame.plot.y,
    text: 'Played in the last 12 months',
    align: 'right',
    tone: 'hot',
  });
  return rows;
};

const mapScene: Draw = (f, _, frame, selected) => {
  if (selected !== null) return map(f, frame, spotlight(f, selected));
  const tone = plain(f);
  const out = map(f, frame, tone);
  for (let i = 0; i < f.plays.count; i++) if (out.groups.of(i) === 0) tone[i] = TONE.hot;
  return out;
};

/* ---------- The low year beside the high year ---------- */

/** Highest and lowest full years by hours. */
export function yearPair(f: Facts) {
  const years = fullYears(f);
  const high = years[argMax(years, (y) => y.hours)];
  const low = years[argMax(years, (y) => -y.hours)];
  return { high, low };
}

const yearsScene: Draw = (f, _, frame, selected) => {
  const { plot, dpr, narrow } = frame;
  const { months: all, monthOf } = f;
  const { high, low } = yearPair(f);
  const inPair = all.map((m) => m.year === high.year || m.year === low.year);
  let tone: Uint8Array;
  if (selected !== null) tone = spotlight(f, selected);
  else {
    tone = new Uint8Array(f.plays.count);
    for (const m of all)
      tone.fill(m.year === low.year ? TONE.hot : m.year === high.year ? TONE.base : TONE.dim, m.from, m.to);
  }
  const out = blank(f, frame, tone);

  const floor = plot.y + plot.h;
  const stripH = Math.round(plot.h * 0.14);
  const base = floor - stripH - 36;
  const group = Math.floor((plot.w * dpr) / 12) / dpr;
  const colW = Math.floor(group * dpr * 0.42) / dpr;
  const big = pile(out, {
    dpr,
    columns: all.length,
    col: (i) => (inPair[monthOf[i]] ? monthOf[i] : -1),
    colW: colW - 1,
    h: base - plot.y - (narrow ? CALLOUT_ROW * 2 : 0),
    x: (m) => plot.x + all[m].month * group + (all[m].year === low.year ? colW : 0),
    base: () => base,
  });
  const strip = monthColumns(f, plot, dpr);
  const rest = pile(out, {
    dpr,
    columns: all.length,
    col: (i) => (inPair[monthOf[i]] ? -1 : monthOf[i]),
    colW: strip.colW,
    h: stripH,
    x: strip.x,
    base: () => floor,
    most: Math.max(...all.map(playsIn)),
  });
  out.dot = big.dot;
  out.groups = monthGroups(f, (m) => (inPair[m] ? big : rest).rect(m));
  out.xTicks = monthTicks(f, strip.x, strip.width);
  out.yTicks = playTicks(big.most, base, big.height);
  for (let k = 0; k < 12; k++) {
    const name = shortMonth({ year: low.year, month: k }).slice(0, narrow ? 1 : 3);
    out.notes.push({ x: plot.x + k * group + colW, y: base + 4, text: name, align: 'center', tone: 'dim' });
  }
  const key = (row: number, y: Year, side: string, t: ToneName) =>
    out.notes.push({
      x: plot.x + plot.w,
      y: plot.y + row * CALLOUT_ROW,
      text: `${y.year}, ${side} columns: ${num(y.hours / 12)} hours a month`,
      align: 'right',
      tone: t,
    });
  key(0, high, 'left', 'base');
  key(1, low, 'right', selected === null ? 'hot' : 'base');
  return out;
};

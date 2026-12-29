import {
  buildMonths,
  discoveries,
  endedOnForward,
  fmtHours,
  forwardByYear,
  hoursApart,
  hoursByYear,
  loopStats,
  monthYearOf,
  QUIET_HOURS,
  skipFlagGapYears,
  skipStats,
  type HourYear,
} from './stats';
import { clockIn, tsMs } from './zone';
import { artistFacts } from './artistFacts';
import { rediscoveries } from './rediscovery';
import { countryForAlpha2, worldShapes } from './geo';
import { normalizeArtistName } from './genreService';
import type { ArtistOrigin, PlayAggregate, PlayEvent } from './types';

/**
 * Listening habits as story chapters. Counted from play timestamps only,
 * read in the time zone the user picked.
 */

export interface CountryMapData {
  /** Countries with a name match, by minutes. `id` is the map shape id. */
  countries: Array<{ id: string; name: string; minutes: number; share: number }>;
  /** Share of all minutes (0-100, one decimal) with no country on the map. */
  unplacedShare: number;
}

export interface RiverBand {
  artist: string;
  /** Smoothed minutes per month, one value per month in `months`. */
  minutes: number[];
  total: number;
}
export interface RiverData {
  months: string[];
  bands: RiverBand[];
  /** Names that were a year's most played, in time order; these get labels. */
  leaders: string[];
}

export interface HabitBeat {
  id: string;
  label: string;
  title: string;
  /** Headline shown large, with its unit. */
  big: string;
  unit: string;
  caption: string;
  /** Minutes per bar. */
  values: number[];
  /** One label per bar. */
  labels: string[];
  /** Hours of the day, one row per year. */
  hours?: HourYear[];
  /** Artists left behind, most played first, with minutes per month over the whole history. */
  gone?: Array<{ artist: string; lastMonth: string; total: number; minutes: number[] }>;
  /** Special chapters that carry an action. */
  kind?: 'returned' | 'artist' | 'origins' | 'share' | 'map' | 'river';
  map?: CountryMapData;
  river?: RiverData;
  artist?: string;
  /** Index of the highlighted bar; -1 for none. */
  peak: number;
}

function argMax(v: number[]): number {
  let best = 0;
  for (let i = 1; i < v.length; i += 1) if (v[i] > v[best]) best = i;
  return best;
}
const hh = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;

/** Below this many hours apart, two quiet stretches count as the same one. */
const SHIFT_HOURS = 3;

/**
 * Hours chapter. The export has no time zone, so the headline is only what one fixed zone can support:
 * whether the quiet hours stay put from year to year. A busiest hour is named only when they do.
 */
function buildHoursBeat(events: PlayEvent[], zone: string): HabitBeat | null {
  const rows = hoursByYear(events, zone);
  if (rows.length === 0) return null;
  const clear = rows.filter((r): r is HourYear & { quietFrom: number } => r.quietFrom !== null);
  const base = { id: 'habit-hours', label: 'Hours', values: [], labels: [], peak: -1, hours: rows };
  const zoneNote = `An export records no time zone, so every year is read in one zone: ${zone}.`;
  const range = (from: number) => `${hh(from)} to ${hh(from + QUIET_HOURS)}`;
  if (clear.length === 0) {
    return {
      ...base,
      title: 'Music at every hour',
      big: '24 h',
      unit: 'with no clear quiet stretch in any year',
      caption: `In no year do the quietest six hours fall clearly below the rest. ${zoneNote}`,
    };
  }
  // The two years whose quiet stretches sit furthest apart.
  let first = clear[0];
  let far = clear[0];
  let gap = 0;
  clear.forEach((a, i) => {
    for (const b of clear.slice(i + 1)) {
      const d = hoursApart(a.quietFrom, b.quietFrom);
      if (d > gap) [first, far, gap] = [a, b, d];
    }
  });
  if (gap >= SHIFT_HOURS) {
    return {
      ...base,
      title: 'Your quiet hours moved',
      big: `${gap} h`,
      unit: `between the quietest hours of ${first.year} and ${far.year}`,
      caption: `In ${first.year} the quietest six hours ran from ${range(first.quietFrom)}; in ${far.year}, from ${range(far.quietFrom)}. ${zoneNote} That is why no single busiest hour is named here: an average over all years would blend rows that do not line up.`,
    };
  }
  const total = rows.reduce((t, r) => t + r.minutes, 0);
  const pooled = Array.from({ length: 24 }, (_, h) =>
    rows.reduce((t, r) => t + (r.share[h] * r.minutes) / total, 0),
  );
  const hp = argMax(pooled);
  return {
    ...base,
    title: clear.length > 1 ? 'Your quiet hours stay put' : 'Your quiet hours',
    big: range(clear[0].quietFrom),
    unit: `is the quietest stretch${clear.length > 1 ? ', year after year' : ''}`,
    caption: `${clear.length > 1 ? `Across ${clear.length} years the start of the quietest six hours ${gap === 0 ? 'does not move' : `moves by ${gap === 1 ? 'one hour' : `${gap} hours`} at most`}. ` : ''}The busiest hour starts at ${hh(hp)}, with ${Math.round(pooled[hp] * 100)}% of your minutes. ${zoneNote}`,
  };
}

const listOf = (xs: string[]): string =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0];

export function buildHabitBeats(events: PlayEvent[], aggs: PlayAggregate[], zone: string): HabitBeat[] {
  if (events.length === 0) return [];
  const hours = buildHoursBeat(events, zone);
  const beats: HabitBeat[] = hours ? [hours] : [];
  const sk = skipStats(events);
  if (sk.hasEnds) {
    const byYear = forwardByYear(events);
    const gap = skipFlagGapYears(events);
    const gapNote =
      gap.length > 0
        ? ` Spotify's own skipped flag reads zero for ${listOf(gap)} in this file, even though forward-button endings are recorded then, so the flag is not used here.`
        : '';
    const pctOf = (r: number): number => Math.round(r * 100);
    if (byYear.length >= 2) {
      const first = byYear[0];
      const last = byYear[byYear.length - 1];
      const rates = byYear.map((y) => pctOf(y.rate));
      const top = byYear[argMax(rates)];
      const arcText =
        top === first || top === last
          ? `It went from ${pctOf(first.rate)}% in ${first.year} to ${pctOf(last.rate)}% in ${last.year}.`
          : `It was ${pctOf(first.rate)}% in ${first.year}, highest in ${top.year} at ${pctOf(top.rate)}%, and ${pctOf(last.rate)}% in ${last.year}.`;
      beats.push({
        id: 'habit-skips',
        label: 'Forward',
        title: 'When you press forward',
        big: `${pctOf(sk.rate)}%`,
        unit: 'of plays ended on the forward button',
        caption: `A play counts when its recorded ending is the forward button; that includes moving on from a track you had already heard most of. ${arcText}${gapNote}`,
        values: rates,
        labels: byYear.map((y) => y.year.slice(2)),
        peak: argMax(rates),
      });
    } else {
      const plays = new Array<number>(24).fill(0);
      const moved = new Array<number>(24).fill(0);
      const at = clockIn(zone);
      for (const e of events) {
        const t = tsMs(e.ts);
        if (e.reasonEnd === null || Number.isNaN(t)) continue;
        const { hour } = at(t);
        plays[hour] += 1;
        if (endedOnForward(e)) moved[hour] += 1;
      }
      // Hours with fewer than 20 plays are left empty: too few to compare.
      const rates = plays.map((n, i) => (n >= 20 ? pctOf(moved[i] / n) : 0));
      beats.push({
        id: 'habit-skips',
        label: 'Forward',
        title: 'When you press forward',
        big: `${pctOf(sk.rate)}%`,
        unit: 'of plays ended on the forward button',
        caption: `A play counts when its recorded ending is the forward button. Bars are hours of the day in ${zone}; hours with under 20 plays are left empty.${gapNote}`,
        values: rates,
        labels: rates.map((_, i) => (i % 6 === 0 ? String(i) : '')),
        peak: rates.some((r) => r > 0) ? argMax(rates) : -1,
      });
    }
  }
  if (aggs.length > 0) {
    const dis = discoveries(aggs);
    const years = [...new Set(dis.byMonth.map((m) => m.month.slice(0, 4)))].sort();
    const perYear = years.map((y) =>
      dis.byMonth.filter((m) => m.month.startsWith(y)).reduce((a, m) => a + m.count, 0),
    );
    const total = dis.totalArtists.toLocaleString('en-US');
    // The first 12 months are skipped: almost every artist is "first heard" while a history begins.
    const settled = buildMonths(aggs).slice(12);
    const later = settled.length > 0 ? dis.byMonth.filter((m) => m.month >= settled[0].key) : [];
    // Months without a new name count as zero.
    const counts = settled.map((m) => later.find((x) => x.month === m.key)?.count ?? 0);
    const sortedCounts = [...counts].sort((a, b) => a - b);
    const median = sortedCounts.length > 0 ? sortedCounts[Math.floor(sortedCounts.length / 2)] : 0;
    const spike = later.reduce<{ month: string; count: number } | null>(
      (b, m) => (!b || m.count > b.count ? m : b),
      null,
    );
    if (spike && spike.count >= 20 && spike.count >= 3 * median) {
      beats.push({
        id: 'habit-new',
        label: 'New names',
        title: `${monthYearOf(`${spike.month}-01`)}: ${spike.count} new names in one month`,
        big: String(spike.count),
        unit: 'artists heard for the first time that month',
        caption: `That is the most in any month after your first year on record. Across all years you have played ${total} artists; ${dis.keepers.toLocaleString('en-US')} came back in three months or more.`,
        values: perYear,
        labels: years.map((y) => y.slice(2)),
        peak: Math.max(0, years.indexOf(spike.month.slice(0, 4))),
      });
    } else {
      beats.push({
        id: 'habit-new',
        label: 'New names',
        title: 'How often you find someone new',
        big: total,
        unit: 'artists in total',
        caption: `${dis.oneMonthWonders.toLocaleString('en-US')} were heard in a single month only, and ${dis.keepers.toLocaleString('en-US')} in three months or more.`,
        values: perYear,
        labels: years.map((y) => y.slice(2)),
        peak: argMax(perYear),
      });
    }
  }
  const lp = loopStats(events);
  if (lp.runs > 0 && lp.longest) {
    const barYears = lp.byYear.length >= 2;
    const vals = lp.byYear.map((y) => y.runs);
    beats.push({
      id: 'habit-loops',
      label: 'On loop',
      title: 'Songs on repeat',
      big: lp.runs.toLocaleString('en-US'),
      unit: 'times one track played 5 or more times in a row',
      caption: `Plays count as a run when each starts within 30 minutes of the last. The longest was ${lp.longest.count} plays of "${lp.longest.track}" by ${lp.longest.artist}, ending in ${lp.longest.endMonth}.`,
      values: barYears ? vals : [],
      labels: barYears ? lp.byYear.map((y) => y.year.slice(2)) : [],
      peak: barYears ? argMax(vals) : -1,
    });
  }
  const river = buildRiverBeat(aggs);
  if (river) beats.push(river);
  return beats;
}

/** Chapter for names that were played a lot and then went quiet (counted from plays). */
export function buildReturnedBeat(aggs: PlayAggregate[]): HabitBeat | null {
  const list = rediscoveries(aggs);
  if (list.length === 0) return null;
  const top = list.slice(0, 3).map((r) => `${r.artist} (peak ${r.peakYear})`);
  const months = buildMonths(aggs).map((m) => m.key);
  const at = new Map(months.map((m, i) => [m, i]));
  const gone = list.slice(0, 8).map((r) => {
    const minutes = new Array<number>(months.length).fill(0);
    for (const a of aggs) if (a.artist === r.artist) minutes[at.get(a.month)!] += a.ms / 60000;
    return { artist: r.artist, lastMonth: r.lastMonth, total: r.minutes, minutes };
  });
  return {
    id: 'habit-returned',
    kind: 'returned',
    label: 'Left behind',
    title: 'Names you left behind',
    big: String(list.length),
    unit: 'artists gone quiet for a year or more',
    caption: `Each had at least 2 hours and no plays for 12 months or more. The biggest: ${top.join(', ')}.`,
    values: [],
    labels: [],
    peak: -1,
    gone,
  };
}

/** Chapter for one artist, opened from the library. Minutes per year, from plays. */
export function buildArtistBeat(aggs: PlayAggregate[], artist: string): HabitBeat | null {
  const f = artistFacts(aggs, artist);
  if (!f) return null;
  const years = [...new Set(f.monthly.map((m) => m.month.slice(0, 4)))].sort();
  const values = years.map((y) =>
    f.monthly.filter((m) => m.month.startsWith(y)).reduce((a, m) => a + m.minutes / 60, 0),
  );
  return {
    id: `artist-${artist}`,
    kind: 'artist',
    artist,
    label: artist,
    title: artist,
    big: String(Math.round(f.minutes / 60)),
    unit: `h in total, ${f.firstMonth} to ${f.lastMonth}`,
    caption: `Biggest year ${f.peakYear}, ${fmtHours(f.peakYearMinutes)}. Bars show hours per year; the first and last years may be partly covered.`,
    values,
    labels: years.map((y) => y.slice(2)),
    peak: argMax(values),
  };
}

export const ORIGINS_BEAT: HabitBeat = {
  id: 'step-origins',
  kind: 'origins',
  label: 'Origins',
  title: 'Where your artists come from',
  big: 'Optional',
  unit: 'a lookup that you choose to start',
  caption: '',
  values: [],
  labels: [],
  peak: -1,
};

export const SHARE_BEAT: HabitBeat = {
  id: 'step-share',
  kind: 'share',
  label: 'Your card',
  title: 'Your card',
  big: 'Share',
  unit: 'you choose what goes on it',
  caption:
    'The card starts from the chapter you were on. You pick what is shown before anything leaves this device.',
  values: [],
  labels: [],
  peak: -1,
};

/**
 * Chapter: where the listening comes from, as a world map. Countries come from an imported
 * MusicBrainz collection by name match (not verified identity). Plays whose artist has no
 * accepted country on the map are one "not placed" share, so the placed share is visible.
 */
export function buildCountryMapBeat(
  aggs: PlayAggregate[],
  origins: Record<string, ArtistOrigin>,
  sourceLabel: 'file' | 'lookup' | 'demo' = 'file',
): HabitBeat | null {
  if (aggs.length === 0 || Object.keys(origins).length === 0) return null;
  const byId = new Map<string, number>();
  let grand = 0;
  let placed = 0;
  let offMap = 0;
  for (const a of aggs) {
    const min = a.ms / 60000;
    grand += min;
    const code = origins[normalizeArtistName(a.artist)]?.country;
    const shape = countryForAlpha2(code);
    if (!shape) {
      if (code) offMap += min;
      continue;
    }
    placed += min;
    byId.set(shape.id, (byId.get(shape.id) ?? 0) + min);
  }
  if (grand <= 0 || byId.size < 2) return null;
  const countries = [...byId.entries()]
    .map(([id, minutes]) => ({
      id,
      name: worldShapes().byNumeric.get(id)?.name ?? id,
      minutes,
      share: Math.round((minutes / grand) * 1000) / 10,
    }))
    .sort((a, b) => b.minutes - a.minutes);
  const placedShare = Math.round((placed / grand) * 1000) / 10;
  const unplacedShare = Math.round((100 - placedShare) * 10) / 10;
  const offShare = Math.round((offMap / grand) * 1000) / 10;
  const offMapNote = offShare > 0 ? `, or in a country this map has no shape for (${offShare}%)` : '';
  const months = [...new Set(aggs.map((a) => a.month))].sort();
  const lastMonth = months[months.length - 1];
  const partialNote = lastMonth.endsWith('-12')
    ? ''
    : ` The last year (${lastMonth.slice(0, 4)}) is partial and ends in ${lastMonth}.`;
  const sourcePhrase =
    sourceLabel === 'lookup'
      ? 'from the MusicBrainz lookup you ran'
      : sourceLabel === 'demo'
        ? 'from invented demo origins'
        : 'from the MusicBrainz file you added';
  return {
    id: 'habit-countrymap',
    kind: 'map',
    label: 'Where it comes from',
    title: `${countries[0].name} leads ${countries.length} countries`,
    big: `${placedShare}%`,
    unit: 'of your minutes are placed on the map',
    // Name-match and licence caveats live on the "How this is counted" page.
    caption:
      sourceLabel === 'demo'
        ? `${countries.length} countries, ${sourcePhrase}. The other ${unplacedShare}% of minutes has no country on record${offMapNote}. A country is where an artist is from, never where you listened.${partialNote}`
        : `${countries.length} countries, ${sourcePhrase}, matched by artist name. The other ${unplacedShare}% of minutes is not placed: no clear match, or no country on record${offMapNote}. A country is where an artist is from, never where you listened.${partialNote}`,
    values: [],
    labels: [],
    peak: -1,
    map: { countries, unplacedShare },
  };
}

/** One pass spreads a month over its neighbours; four passes turn single-month spikes into a readable band. */
function smooth(v: number[], passes = 4): number[] {
  let out = v;
  for (let p = 0; p < passes; p += 1) out = smooth3(out);
  return out;
}

function smooth3(v: number[]): number[] {
  return v.map((_, i) => {
    const a = v[Math.max(0, i - 1)];
    const b = v[i];
    const c = v[Math.min(v.length - 1, i + 1)];
    return (a + b * 2 + c) / 4;
  });
}

/**
 * Chapter: the top artists' months as one flowing river, oldest at the top. Band width is
 * minutes per month, smoothed; everything else is not drawn.
 */
export function buildRiverBeat(aggs: PlayAggregate[]): HabitBeat | null {
  if (aggs.length === 0) return null;
  const months = [...new Set(aggs.map((a) => a.month))].sort();
  if (months.length < 12) return null;
  const idx = new Map(months.map((m, i) => [m, i]));
  const per = new Map<string, number[]>();
  const all = new Array<number>(months.length).fill(0);
  for (const a of aggs) {
    const i = idx.get(a.month)!;
    all[i] += a.ms / 60000;
    let row = per.get(a.artist);
    if (!row) {
      row = new Array<number>(months.length).fill(0);
      per.set(a.artist, row);
    }
    row[i] += a.ms / 60000;
  }
  const all2 = [...per.entries()].map(([artist, minutes]) => ({
    artist,
    minutes,
    total: minutes.reduce((t, v) => t + v, 0),
  }));
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  // One pass per artist: minutes per year (same summation order as a per-year reduce).
  const yearly = all2.map((r) => {
    const by = new Map<string, number>();
    r.minutes.forEach((x, i) => by.set(months[i].slice(0, 4), (by.get(months[i].slice(0, 4)) ?? 0) + x));
    return by;
  });
  const chosen = new Map<string, boolean>();
  for (const yr of years) {
    const ranked = all2
      .map((r, k) => ({
        r,
        v: yearly[k].get(yr) ?? 0,
      }))
      .sort((x, y) => y.v - x.v);
    chosen.set(ranked[0].r.artist, true);
    if (ranked[1] && !chosen.has(ranked[1].r.artist)) chosen.set(ranked[1].r.artist, false);
  }
  const ranked = all2.filter((r) => chosen.has(r.artist));
  const leaders = ranked.filter((r) => chosen.get(r.artist)).length;
  const grand = all.reduce((t, v) => t + v, 0);
  if (ranked.length < 3 || grand <= 0) return null;
  const mid = (b: { minutes: number[] }) => {
    const t = b.minutes.reduce((acc, v) => acc + v, 0);
    return b.minutes.reduce((acc, v, i) => acc + v * i, 0) / t;
  };
  ranked.sort((x, y) => mid(x) - mid(y));
  const lastMonth = months[months.length - 1];
  const partialNote = lastMonth.endsWith('-12')
    ? ''
    : ` ${lastMonth.slice(0, 4)} is a partial year that ends in ${lastMonth}.`;
  const share = ranked.reduce((t, r) => t + r.total, 0) / grand;
  return {
    id: 'habit-river',
    kind: 'river',
    label: 'Your river',
    title: 'Your listening, one river',
    big: `${leaders} artists`,
    unit: `took turns as your most played, year after year`,
    caption: `Each year's top two artists: ${ranked.length} bands, ${leaders} of them a year's most played (labelled). Time runs down from ${months[0]} to ${months[months.length - 1]}. Width is minutes per month, smoothed across neighbouring months. Together they are ${Math.round(share * 100)}% of your minutes; everyone else is not drawn.${partialNote}`,
    values: [],
    labels: [],
    peak: -1,
    river: {
      months,
      bands: ranked.map((b) => ({ artist: b.artist, minutes: smooth(b.minutes), total: b.total })),
      leaders: ranked.filter((r) => chosen.get(r.artist)).map((r) => r.artist),
    },
  };
}

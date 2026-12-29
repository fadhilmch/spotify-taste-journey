/**
 * The story of any history. Each chapter has a rule for when the data can carry it; a chapter that does not
 * fit is left out. Every number is counted from the plays, and no sentence says why something happened.
 */
import { REPEAT_DAYS, repeats } from '../data/repeats';
import type { Chapter } from '../dots/DotStory';
import {
  DAY,
  HANDFUL,
  WEEKDAYS,
  WINDOW_HOURS,
  argMax,
  artistBlocks,
  artistsInHalf,
  clock,
  dayText,
  forwardShare,
  fullYears,
  hoursText,
  monthName,
  monthRange,
  num,
  pct,
  playsIn,
  plural,
  spells,
  steadiestRun,
  type Facts,
  type Spell,
} from '../dots/facts';
import type { Homes } from '../dots/layouts';
import { lifelineArtists } from '../dots/layouts';
import { stillPlayed, weekHours, yearPair } from '../dots/scenes';

/** What a history needs before a chapter is told. */
export const RULES = {
  /** Quiet hours: full quarters in a row, plays in each, and the most the quiet window may hold. */
  quietQuarters: 4,
  quarterPlays: 100,
  quietShare: 0.1,
  /** Hour of the week: plays, days, and the share of quarters whose quiet hours agree. */
  weekPlays: 500,
  weekDays: 56,
  weekSteady: 0.6,
  /** Biggest month. */
  peakMonths: 3,
  /** Most played artist. */
  topPlays: 10,
  /** A season: one stretch with this many hours and this share of the artist's time, and at most this many of them. */
  seasonHours: 10,
  seasonShare: 0.5,
  seasons: 2,
  /** A return: two stretches of this many hours, the smaller with this share of the larger, and this many months between. */
  returnHours: 8,
  returnShare: 0.25,
  returnGap: 6,
  /** Plays of one track in seven days. */
  repeatPlays: 15,
  /** Lifelines: months of history and artists played more than once. */
  lifelineMonths: 12,
  lifelineArtists: 10,
  lifelineRows: 30,
  /** Artist discs. */
  discArtists: 12,
  /** Endings: plays that record one, and their share of all plays. */
  endingPlays: 100,
  endingShare: 0.5,
  /** The fullest full year has at least this many times the hours of the quietest. */
  yearRatio: 1.1,
  /** Origins: countries, and share of plays with a country. */
  countries: 3,
  placedShare: 0.3,
} as const;

/** Artists looked at for seasons and returns, most hours first. */
const CANDIDATES = 60;

const quote = (name: string) => `\u201c${name}\u201d`;

export function storyChapters(f: Facts, homes?: Homes): Chapter[] {
  const { plays, months } = f;
  const { count, artists, tracks, local } = plays;
  const days = (plays.sec[count - 1] - plays.sec[0]) / DAY;
  const range = (s: Spell) => monthRange(months[s.from], months[s.to]);
  const out: Chapter[] = [];

  const first = tracks[plays.track[0]];
  out.push({
    scene: { kind: 'field' },
    title: 'How to read it',
    body: [
      `Each dot is one play. Left to right is the date. Top to bottom is the hour of the day, in ${plays.zone.replace(/_/g, ' ')} time.`,
      `The first dot is ${first ? `${quote(first.name)} by ` : ''}${artists[plays.artist[0]]}, on ${dayText(local[0])}. Point at any dot, or tap it, to see what it was.`,
    ],
  });

  /* Quiet hours. */
  const { quarters } = f;
  const run = quarters.length ? steadiestRun(quarters) : null;
  const inRun = run ? quarters.slice(run.from, run.to + 1) : [];
  if (
    run &&
    inRun.length >= RULES.quietQuarters &&
    inRun.every((q) => q.plays >= RULES.quarterPlays) &&
    inRun.reduce((s, q) => s + q.quietPlays, 0) / inRun.reduce((s, q) => s + q.plays, 0) <= RULES.quietShare
  ) {
    const quarter = (i: number) => `Q${quarters[i].quarter} ${quarters[i].year}`;
    const from = clock(run.early);
    const to = clock(run.late);
    out.push({
      scene: { kind: 'window' },
      figure: from === to ? from : `${from} to ${to}`,
      title: `is when your quiet hours begin, ${inRun.length} quarters in a row`,
      body: [
        `For each full quarter, the band marks the ${WINDOW_HOURS} hours in a row with the fewest plays.`,
        `From ${quarter(run.from)} to ${quarter(run.to)} it ${from === to ? `always starts at ${from}` : `always starts between ${from} and ${to}`}.` +
          (inRun.length < quarters.length
            ? ` That run covers ${inRun.length} of your ${quarters.length} full quarters.`
            : ''),
      ],
    });
  }

  /* Hour of the week. An average week says little when the quiet hours move around the clock. */
  if (
    count >= RULES.weekPlays &&
    days >= RULES.weekDays &&
    (!run || quarters.length < RULES.quietQuarters || inRun.length / quarters.length >= RULES.weekSteady)
  ) {
    const by = weekHours(f);
    const top = argMax([...by], (n) => n);
    const perDay = WEEKDAYS.map((_, d) => by.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0));
    const most = argMax(perDay, (n) => n);
    const least = argMax(perDay, (n) => -n);
    out.push({
      scene: { kind: 'week' },
      figure: `${WEEKDAYS[Math.floor(top / 24)]} ${clock(top % 24)}`,
      title: 'starts your busiest hour of the week',
      body: [
        `It holds ${plural(by[top], 'play')}. If your plays were spread evenly, every hour would hold ${num(count / 168)}.`,
        `Each row is a weekday and height is the number of plays. ${WEEKDAYS[most]} has the most, ${num(perDay[most])}, and ${WEEKDAYS[least]} the fewest, ${num(perDay[least])}.`,
      ],
    });
  }

  /* Biggest month. */
  if (months.length >= RULES.peakMonths) {
    const biggest = months[argMax(months, playsIn)];
    const longest = months[argMax(months, (m) => m.hours)];
    out.push({
      scene: { kind: 'months' },
      figure: num(playsIn(biggest)),
      title: `${playsIn(biggest) === 1 ? 'play' : 'plays'} in ${monthName(biggest)}, your biggest month`,
      body: [
        'The same dots, stacked by month. Height is the number of plays.',
        biggest === longest
          ? `It is also the month with the most time, ${hoursText(biggest.hours)}. ${artists[biggest.top]} had the most of it.`
          : `By time the biggest is ${monthName(longest)}, with ${hoursText(longest.hours)} against ${hoursText(biggest.hours)}. ${playsIn(longest) === playsIn(biggest) ? 'Both have the same number of plays, but these ran longer.' : 'It has fewer plays, but they ran longer.'}`,
      ],
    });
  }

  /* The most played artist, then artists with a season, then one who came back. */
  const lifted = 'Those plays are lifted out of the months here. The grey strip below is everything else.';
  const told = new Set<number>();
  if (f.artistPlays[0] >= RULES.topPlays && artists.length > 1) {
    const best = spells(f, 0)[0];
    told.add(0);
    out.push({
      scene: { kind: 'lifted', artist: 0 },
      figure: artists[0],
      title: `${hoursText(f.artistHours[0])}, more than any other artist`,
      body: [
        `That is ${pct(f.artistHours[0] / f.hours)} of all your listening.` +
          (best && best.hours >= 0.25 * f.artistHours[0] && best.hours < 0.95 * f.artistHours[0]
            ? ` ${pct(best.hours / f.artistHours[0])} of it falls in one stretch, ${range(best)}.`
            : ` The first play is on ${dayText(local[f.firstPlay[0]])}, the last on ${dayText(local[f.lastPlay[0]])}.`),
        lifted,
      ],
    });
  }
  const others = artists
    .slice(0, CANDIDATES)
    .map((_, a) => ({ a, found: spells(f, a) }))
    .filter(({ a, found }) => !told.has(a) && found.length > 0);
  const comeback = others
    .flatMap(({ a, found }) => {
      const [early, late] = found.slice(0, 2).sort((x, y) => x.from - y.from);
      return late &&
        late.from - early.to - 1 >= RULES.returnGap &&
        found[1].hours >= RULES.returnShare * found[0].hours
        ? [{ a, early, late, least: Math.min(early.hours, late.hours) }]
        : [];
    })
    .filter((c) => c.least >= RULES.returnHours)
    .sort((x, y) => y.least - x.least)[0];
  if (comeback) told.add(comeback.a);
  const seasons = others
    .filter(
      ({ a, found: [best] }) =>
        !told.has(a) &&
        best.hours >= RULES.seasonHours &&
        best.hours / f.artistHours[a] >= RULES.seasonShare &&
        best.to - best.from + 1 < months.length / 2,
    )
    .sort((x, y) => y.found[0].hours - x.found[0].hours)
    .slice(0, RULES.seasons)
    .sort((x, y) => x.found[0].from - y.found[0].from);
  for (const {
    a,
    found: [best],
  } of seasons)
    out.push({
      scene: { kind: 'lifted', artist: a },
      figure: artists[a],
      title: `${hoursText(best.hours)}, ${range(best)}`,
      body: [
        `That stretch holds ${pct(best.hours / f.artistHours[a])} of all your ${artists[a]} hours.`,
        'The scale changes from artist to artist, so compare the shapes, not the heights.',
      ],
    });
  if (comeback) {
    const { a, early, late } = comeback;
    out.push({
      scene: { kind: 'lifted', artist: a },
      figure: artists[a],
      title: 'One artist, two seasons',
      body: [
        `${range(early)}: ${hoursText(early.hours)}. ${range(late)}: ${hoursText(late.hours)}.`,
        `${late.from - early.to - 1} months lie between the two.`,
      ],
    });
  }

  /* One track, over and over. */
  const [loop] = repeats(f, RULES.repeatPlays);
  if (loop) {
    const { name, artist } = tracks[loop.track];
    out.push({
      scene: { kind: 'lifted', track: loop.track },
      figure: `${loop.count} times`,
      title: `${quote(name)} in ${REPEAT_DAYS} days`,
      body: [
        `By ${artists[artist]}, from ${dayText(local[loop.from])}. No other track has more plays in ${REPEAT_DAYS} days in a row.`,
        `You have played it ${num(loop.plays.length)} times in all.` +
          (loop.count / loop.plays.length >= 0.1
            ? ` ${pct(loop.count / loop.plays.length)} of them fall in that one week.`
            : ''),
      ],
    });
  }

  /* Lifelines. */
  const rows = lifelineArtists(f, RULES.lifelineRows);
  if (months.length > RULES.lifelineMonths && rows.length >= RULES.lifelineArtists) {
    const still = stillPlayed(f);
    out.push({
      scene: { kind: 'lifelines' },
      figure: `${rows.filter((a) => still[a]).length} of ${rows.length}`,
      title: 'of your most played artists had a play in the last 12 months',
      body: [
        'Each row is one artist, and the first you found is at the top. The line runs from the first play to the last. The chart has as many of them as fit.',
        'A row gets thicker where the plays are denser. An empty stretch means no plays.',
      ],
    });
  }

  /* All artists. */
  if (artists.length >= RULES.discArtists) {
    const half = artistsInHalf(f);
    const once = f.artistPlays.filter((p) => p === 1).length;
    out.push({
      scene: { kind: 'artists' },
      figure: num(half),
      title: `${half === 1 ? 'artist makes' : 'artists make'} up half of your hours`,
      body: [
        `Now every disc is an artist, and every dot is still one play. Discs run from most hours to fewest. The top ${HANDFUL} hold ${pct(artistBlocks(f)[0].share)}.`,
        once > 0
          ? `${num(once)} of the ${num(artists.length)} artists got a single play.`
          : `Each of the ${num(artists.length)} artists got more than one play.`,
      ],
    });
  }

  /* The forward button. */
  const forward = forwardShare(f);
  if (forward.known >= RULES.endingPlays && forward.known / count >= RULES.endingShare) {
    const byYear = fullYears(f)
      .map(({ year }) => {
        const of = months.filter((m) => m.year === year);
        return { year, ...forwardShare(f, of[0].from, of[of.length - 1].to) };
      })
      .filter((y) => y.known >= RULES.endingPlays);
    const high = byYear[argMax(byYear, (y) => y.share)];
    const low = byYear[argMax(byYear, (y) => -y.share)];
    out.push({
      scene: { kind: 'length' },
      figure: pct(forward.share),
      title: `of ${forward.known < count ? 'the plays with a recorded ending' : 'your plays'} ended on the forward button`,
      body: [
        'The dots are sorted by how long each play lasted, in steps of ten seconds. The shortest are on the left.' +
          (forward.known < count
            ? ` ${num(forward.known)} of your ${num(count)} plays have a recorded ending.`
            : ''),
        byYear.length >= 2 && pct(high.share) !== pct(low.share)
          ? `Of your full years, ${high.year} has the highest share, ${pct(high.share)}, and ${low.year} the lowest, ${pct(low.share)}.`
          : 'A play counts when the export says that it ended on the forward button, even near the end of a song.',
      ],
    });
  }

  /* Origins, when a lookup, a file or the demo has them. */
  if (homes && homes.countries.length >= RULES.countries) {
    const by = new Uint32Array(homes.countries.length);
    f.artistPlays.forEach((n, a) => homes.of[a] >= 0 && (by[homes.of[a]] += n));
    const placed = by.reduce((a, b) => a + b, 0);
    const top = argMax([...by], (n) => n);
    if (placed / count >= RULES.placedShare)
      out.push({
        scene: { kind: 'map' },
        figure: homes.countries[top].name,
        title: `is home to the artists behind ${pct(by[top] / count)} of your plays`,
        body: [
          `Your artists come from ${num(homes.countries.length)} countries. Each disc is one country, and every dot is still one play.`,
          `This is where the artists are from, never where you listened. ${pct(1 - placed / count)} of plays have no known country.`,
        ],
      });
  }

  /* Fullest against quietest year. */
  if (fullYears(f).length >= 2) {
    const { high, low } = yearPair(f);
    if (high.hours >= low.hours * RULES.yearRatio) {
      const playsOf = (year: number) => months.filter((m) => m.year === year).map(playsIn);
      const lowPlays = playsOf(low.year);
      const taller = playsOf(high.year).filter((n, k) => n > lowPlays[k]).length;
      out.push({
        scene: { kind: 'years' },
        figure: hoursText(low.hours),
        title: `${low.year} was your quietest full year`,
        body: [
          `${high.year} was the fullest, with ${hoursText(high.hours)}. Its column is the taller one in ${taller} of 12 months.`,
          'Height is plays again. Only years that your history covers from January to December are compared.',
        ],
      });
    }
  }
  return out;
}

/** The line under the title. */
export const byline = (f: Facts) => {
  const [from, to] = [f.months[0], f.months[f.months.length - 1]];
  return `Your Spotify history, ${monthRange(from, to)}. ${hoursText(f.hours)}, ${plural(f.artistHours.length, 'artist')}.`;
};

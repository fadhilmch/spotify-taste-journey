/**
 * Every word of the story, in one place. Edit freely: numbers come from the data through `f`,
 * so change the sentences around them and leave the ${...} parts to the code.
 */
import {
  HANDFUL,
  SPELL_HOURS,
  WINDOW_HOURS,
  argMax,
  clock,
  clockSpan,
  monthName,
  monthRange,
  num,
  pct,
  playsIn,
  spells,
  steadiestRun,
  artistBlocks,
  artistsInHalf,
  type Facts,
  type Spell,
} from '../dots/facts';
import type { Chapter } from '../dots/DotStory';
import { yearPair } from '../dots/scenes';

export const TITLE = 'plays, one dot each';
/** Stands in for the number when the plays do not load. */
export const NO_COUNT = 'My';
export const AUTHOR = 'Fadhil Mochammad';
export const byline = (f: Facts) =>
  `My Spotify history from ${monthName(f.months[0])} to ${monthName(f.months[f.months.length - 1])}. ` +
  `${num(f.hours)} hours, ${num(f.artistHours.length)} artists.`;

export const LOADING = 'Loading the plays…';
export const LOAD_FAILED = 'The plays did not load. Check your connection, then try again.';
export const RETRY = 'Try again';
export const OPEN_TOOL = 'Try it with your own Spotify data';
export const OPEN_TOOL_SHORT = 'Use your own data';

export function captions(f: Facts): Chapter[] {
  const { months, plays } = f;
  const range = (s: Spell) => monthRange(months[s.from], months[s.to]);
  /** An artist's numbers: total hours, spells with the most hours first. */
  const artist = (name: string) => {
    const a = plays.artists.indexOf(name);
    const found = spells(f, a);
    return {
      total: f.artistHours[a],
      best: found[0],
      spells: found,
      share: found[0].hours / f.artistHours[a],
    };
  };

  const run = steadiestRun(f.quarters);
  const after = f.quarters.slice(run.to + 1).map((q) => q.quiet);
  const later = after.length > 0 ? clockSpan(after) : null;
  const quarter = (i: number) => `Q${f.quarters[i].quarter} ${f.quarters[i].year}`;
  const biggest = months[argMax(months, playsIn)];
  const longest = months[argMax(months, (m) => m.hours)];
  const tom = artist('Tom Misch');
  const boney = artist('Boney James');
  const tulus = artist('Tulus');
  const [tulusFirst, tulusNext] = [...tulus.spells].sort((a, b) => a.from - b.from);
  const boneyBefore = boney.spells.find((s) => s.from < boney.best.from);
  const [handful] = artistBlocks(f);
  const once = f.artistPlays.filter((p) => p === 1).length;
  const { high, low } = yearPair(f);
  const playsOf = (year: number) => months.filter((m) => m.year === year).map(playsIn);
  const lowPlays = playsOf(low.year);
  const taller = playsOf(high.year).filter((n, k) => n > lowPlays[k]).length;

  return [
    {
      scene: { kind: 'field' },
      title: 'How to read it',
      body: [
        'Each dot is one play. Left to right is the date. Top to bottom is the hour of the day, in UTC.',
        'A dense patch means many plays. A gap means none. Point at a dot, or tap it, to see what it was.',
      ],
    },
    {
      scene: { kind: 'window' },
      figure: `${clock(run.early)} to ${clock(run.late)}`,
      title: `is when my quiet hours begin, ${run.to - run.from + 1} quarters in a row`,
      body: [
        `For each full quarter I marked the ${WINDOW_HOURS} hours in a row with the fewest plays.`,
        `From ${quarter(run.from)} to ${quarter(run.to)} that window always starts between ${clock(run.early)} and ${clock(run.late)} UTC. Before that, it moves around the clock.` +
          (later ? ` After, it starts between ${clock(later.early)} and ${clock(later.late)}.` : ''),
      ],
    },
    {
      scene: { kind: 'months' },
      figure: num(playsIn(biggest)),
      title: `plays in ${monthName(biggest)}, my biggest month`,
      body: [
        'The same dots, stacked by month. Height is the number of plays.',
        `By hours the winner is ${monthName(longest)}, with ${num(longest.hours)} against ${num(biggest.hours)}. It has fewer plays, but they ran longer.`,
      ],
    },
    {
      scene: { kind: 'lifted', artist: plays.artists.indexOf('Tom Misch') },
      figure: 'Tom Misch',
      title: `${num(tom.best.hours)} hours, ${range(tom.best)}`,
      body: [
        `Those months hold ${pct(tom.share)} of all my Tom Misch hours.`,
        'Those plays are lifted out of the months here. The grey strip below is everything else. The scale changes from artist to artist.',
      ],
    },
    {
      scene: { kind: 'lifted', artist: plays.artists.indexOf('Boney James') },
      figure: 'Boney James',
      title: `${num(boney.best.hours)} hours, ${range(boney.best)}`,
      body: [
        `My number one by hours, ${num(boney.total)} in all. ${pct(boney.share)} of them fall in this one stretch.`,
        ...(boneyBefore
          ? [`A shorter one came before it, ${range(boneyBefore)}: ${num(boneyBefore.hours)} hours.`]
          : []),
      ],
    },
    {
      scene: { kind: 'lifted', artist: plays.artists.indexOf('Tulus') },
      figure: 'Tulus',
      title: 'One artist, two seasons',
      body: [
        `${range(tulusFirst)}: ${num(tulusFirst.hours)} hours. ${range(tulusNext)}: ${num(tulusNext.hours)} hours.`,
        `In the ${tulusNext.from - tulusFirst.to - 1} months between them, no month reaches ${SPELL_HOURS} hours.`,
      ],
    },
    {
      scene: { kind: 'artists' },
      figure: num(artistsInHalf(f)),
      title: 'artists make up half of my hours',
      body: [
        `Now every disc is an artist, and every dot is still one play. Discs run from most hours to fewest. The top ${HANDFUL} hold ${pct(handful.share)}.`,
        `The other end is dust. ${num(once)} of the ${num(f.artistHours.length)} artists got a single play.`,
      ],
    },
    {
      scene: { kind: 'years' },
      figure: `${num(low.hours)} hours`,
      title: `${low.year} was my quietest full year`,
      body: [
        `${high.year} was the fullest, with ${num(high.hours)}. Its column is the taller one in ${taller} of 12 months.`,
        `Height is plays again. ${months[0].year} and ${months[months.length - 1].year} are partial years, so I left them out of this comparison.`,
      ],
    },
  ];
}

export const MADE_TITLE = 'How I made this';
export function madeOf(f: Facts): Array<{ title: string; text: string }> {
  const { ms, count } = f.plays;
  const short = ms.reduce((n, v) => n + (v < 30_000 ? 1 : 0), 0) / count;
  return [
    {
      title: 'One play, one mark',
      text:
        'Nothing is averaged away. The same dots move from chapter to chapter, so every stack and disc is made of plays you can point at. ' +
        'Position carries the data. Colour only marks what the text is about.',
    },
    {
      title: 'What the dots cannot show',
      text:
        `A dot is the same size for a skip and for a long track, and ${pct(short)} of plays are under 30 seconds. ` +
        'Times are UTC and mark when a play ended; the data has no time zone. On a small screen, dots overlap. ' +
        'The data does not say why I played something, so I do not guess.',
    },
    {
      title: 'What is counted',
      text:
        'The source is my extended streaming history from Spotify: time, length and artist of each music play. ' +
        'Some plays are left out by choice, so totals are lower than the full export. ' +
        'The numbers in the text are computed from the same file as the dots.',
    },
    {
      title: 'How it is drawn',
      text: `${num(count)} points in hand-written WebGL, with no chart library. The rest is React and SVG.`,
    },
  ];
}
export const SOURCE_LINK = 'Read the method and the code on GitHub';
export const SOURCE_URL = 'https://github.com/fadhilmch/spotify-taste-journey';
export const TABLE_TITLE = 'The monthly numbers as a table';
export const TOOL_PITCH = 'Your export is read in your browser. Nothing is uploaded.';

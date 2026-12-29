import { monthName, shortMonth, type Facts, type Month } from '../dots/facts';

export interface Rank {
  artist: number;
  /** 1 is first. */
  rank: number;
  hours: number;
}
export interface RankColumn {
  label: string;
  /** Set when the history covers only part of the period. */
  part: string | null;
  ranks: Rank[];
}
export interface Ranking {
  unit: 'year' | 'quarter' | 'month';
  columns: RankColumn[];
}

const UNITS = [
  { unit: 'year', of: (m: Month) => m.year, months: 12, label: (m: Month) => String(m.year) },
  {
    unit: 'quarter',
    of: (m: Month) => m.year * 4 + Math.floor(m.month / 3),
    months: 3,
    label: (m: Month) => `Q${Math.floor(m.month / 3) + 1} ${m.year}`,
  },
  { unit: 'month', of: (m: Month) => m.year * 12 + m.month, months: 1, label: shortMonth },
] as const;

/** The most played artists of every year; of every quarter or month when there are fewer than three years. */
export function ranking(f: Facts, top: number): Ranking {
  const { months, plays } = f;
  const spread = (of: (m: Month) => number) => new Set(months.map(of)).size;
  const { unit, of, months: full, label } = UNITS.find((u) => spread(u.of) >= 3) ?? UNITS[2];
  const groups: Month[][] = [];
  for (const m of months) {
    const last = groups[groups.length - 1];
    if (last && of(last[0]) === of(m)) last.push(m);
    else groups.push([m]);
  }
  return {
    unit,
    columns: groups.map((ms, g) => {
      const byArtist = new Map<number, number>();
      for (let i = ms[0].from; i < ms[ms.length - 1].to; i++)
        byArtist.set(plays.artist[i], (byArtist.get(plays.artist[i]) ?? 0) + plays.ms[i]);
      const short = ms.length < full;
      return {
        label: label(ms[0]),
        part: !short
          ? null
          : g === 0
            ? `from ${monthName(ms[0]).split(' ')[0]}`
            : `to ${monthName(ms[ms.length - 1]).split(' ')[0]}`,
        ranks: [...byArtist]
          .sort((a, b) => b[1] - a[1] || a[0] - b[0])
          .slice(0, top)
          .map(([artist, v], k) => ({ artist, rank: k + 1, hours: v / 3_600_000 })),
      };
    }),
  };
}

/** Every place an artist held, by column. */
export const placesOf = ({ columns }: Ranking, artist: number) =>
  columns.flatMap((c) => {
    const r = c.ranks.find((x) => x.artist === artist);
    return r ? [{ label: c.label, ...r }] : [];
  });

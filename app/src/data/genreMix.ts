import type { Facts } from '../dots/facts';

export interface GenreRow {
  /** Genre group, or null for artists without one. */
  group: string | null;
  hours: number;
  /** Share of all hours in each step, oldest first; steps are quarters, or months in a short history. */
  shares: number[];
  /** The artists of this group, most hours first. */
  artists: number[];
}
export interface GenreMix {
  unit: 'quarter' | 'month';
  /** First month of every step, as an index into the months. */
  steps: number[];
  rows: GenreRow[];
}

const SHORT = 24;

/** How each genre group's share of the listening moves. An artist counts under the first group its tags match. */
export function genreMix(f: Facts, genreOf: (artist: string) => string | null): GenreMix {
  const { months, monthOf, plays, artistHours } = f;
  const unit = months.length <= SHORT ? 'month' : 'quarter';
  const steps: number[] = [];
  const stepOf = months.map((m, i) => {
    if (i === 0 || unit === 'month' || m.month % 3 === 0) steps.push(i);
    return steps.length - 1;
  });
  const total = new Float64Array(steps.length);
  const groups = plays.artists.map(genreOf);
  const rows = new Map<string | null, GenreRow>();
  groups.forEach((group, a) => {
    let row = rows.get(group);
    if (!row)
      rows.set(group, (row = { group, hours: 0, shares: new Array(steps.length).fill(0), artists: [] }));
    row.hours += artistHours[a];
    row.artists.push(a);
  });
  for (let i = 0; i < plays.count; i++) {
    const s = stepOf[monthOf[i]];
    total[s] += plays.ms[i];
    rows.get(groups[plays.artist[i]])!.shares[s] += plays.ms[i];
  }
  const out = [...rows.values()].sort(
    (a, b) => Number(a.group === null) - Number(b.group === null) || b.hours - a.hours,
  );
  for (const r of out) r.shares = r.shares.map((v, s) => (total[s] ? v / total[s] : 0));
  return { unit, steps, rows: out };
}

export interface LabelWish {
  artist: string;
  /** Wanted vertical position (the artist's busiest month). */
  y: number;
}

export const LABEL_GAP = 17;
/** Average glyph width of the 12.5px bold label. */
const CHAR_W = 7.9;

/** Cut a name so it fits the width, with an ellipsis. */
export function fitName(name: string, maxW: number): string {
  const max = Math.max(4, Math.floor(maxW / CHAR_W));
  return name.length <= max ? name : `${name.slice(0, max - 1).trimEnd()}…`;
}

export const nameWidth = (name: string): number => name.length * CHAR_W;

/**
 * Stack one side's labels: each as close as possible to where it wants to be, at least LABEL_GAP
 * apart, and never past the top or bottom. Every wished label gets a place, so none is dropped.
 */
export function placeLabels<T extends LabelWish>(wishes: T[], top: number, bottom: number): T[] {
  const sorted = [...wishes].sort((a, b) => a.y - b.y);
  const ys: number[] = [];
  sorted.forEach((w, i) => {
    const want = Math.min(Math.max(w.y, top), bottom);
    ys.push(i === 0 ? want : Math.max(want, ys[i - 1] + LABEL_GAP));
  });
  // If the stack ran past the bottom, move it back up from the end.
  for (let i = ys.length - 1; i >= 0; i -= 1) {
    const limit = i === ys.length - 1 ? bottom : ys[i + 1] - LABEL_GAP;
    if (ys[i] > limit) ys[i] = limit;
  }
  return sorted.map((w, i) => ({ ...w, y: ys[i] }));
}

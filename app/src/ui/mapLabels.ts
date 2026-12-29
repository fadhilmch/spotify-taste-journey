export interface Pin {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
}

export interface PinLabel {
  id: string;
  name: string;
  x: number;
  /** Text baseline. */
  y: number;
  anchor: 'start' | 'middle' | 'end';
}

type Box = [left: number, top: number, right: number, bottom: number];

const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Circle area follows the share; sizes are CSS pixels, `unit` turns them into map units. */
export const pinRadius = (share: number, unit: number): number =>
  (3 + Math.min(17, 26 / unit) * Math.sqrt(share)) * unit;

/**
 * Names for the pins, biggest first: right of the pin, else left, below or above. A name that would touch
 * another name, another pin or the map edge is left off; the list under the map has every country.
 */
export function labelPins(pins: Pin[], unit: number, width: number, height: number): PinLabel[] {
  const size = 12 * unit;
  const gap = 4 * unit;
  const discs = pins.map((p): Box => [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r]);
  const taken: Box[] = [];
  const out: PinLabel[] = [];
  pins.forEach((p, i) => {
    const w = p.name.length * size * 0.62;
    const options: Array<Pick<PinLabel, 'x' | 'y' | 'anchor'>> = [
      { x: p.x + p.r + gap, y: p.y + size * 0.35, anchor: 'start' },
      { x: p.x - p.r - gap, y: p.y + size * 0.35, anchor: 'end' },
      { x: p.x, y: p.y + p.r + size, anchor: 'middle' },
      { x: p.x, y: p.y - p.r - gap, anchor: 'middle' },
    ];
    for (const o of options) {
      const left = o.anchor === 'start' ? o.x : o.anchor === 'end' ? o.x - w : o.x - w / 2;
      const box: Box = [left, o.y - size * 0.85, left + w, o.y + size * 0.25];
      const inside = box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height;
      if (!inside || taken.some((t) => overlaps(box, t))) continue;
      if (discs.some((d, j) => j !== i && overlaps(box, d))) continue;
      taken.push(box);
      out.push({ id: p.id, name: p.name, ...o });
      return;
    }
  });
  return out;
}

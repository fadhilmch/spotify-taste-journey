import { describe, expect, it } from 'vitest';
import { labelPins, pinRadius, type Pin } from '../ui/mapLabels';

const pin = (name: string, x: number, y: number, r = 6): Pin => ({ id: name, name, x, y, r });

describe('labelPins', () => {
  it('moves a name to a free side when a neighbour is in the way', () => {
    const out = labelPins([pin('Japan', 500, 200), pin('South Korea', 485, 203)], 1, 960, 430);
    expect(out.find((l) => l.name === 'Japan')!.anchor).toBe('start');
    expect(out.find((l) => l.name === 'South Korea')!.anchor).not.toBe('start');
  });
  it('keeps names inside the map', () => {
    const [l] = labelPins([pin('New Zealand', 950, 200)], 1, 960, 430);
    expect(l.anchor).toBe('end');
  });
  it('leaves a name off rather than overlap', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => pin(`Country number ${i}`, 400 + i * 4, 200));
    const out = labelPins(crowd, 1, 960, 430);
    expect(out.length).toBeGreaterThan(0);
    expect(out.length).toBeLessThan(crowd.length);
  });
});

describe('pinRadius', () => {
  it('grows area, not radius, with the share', () => {
    const base = pinRadius(0, 1);
    expect((pinRadius(1, 1) - base) / (pinRadius(0.25, 1) - base)).toBeCloseTo(2);
  });
});

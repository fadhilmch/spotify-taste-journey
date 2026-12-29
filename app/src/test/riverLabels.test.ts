import { describe, expect, it } from 'vitest';
import { LABEL_GAP, fitName, nameWidth, placeLabels } from '../ui/riverLabels';

describe('river labels', () => {
  it('places every wished label, spaced apart and inside the picture', () => {
    const wishes = [
      { artist: 'A', y: 100 },
      { artist: 'B', y: 102 },
      { artist: 'C', y: 430 },
      { artist: 'D', y: 432 },
      { artist: 'E', y: 434 },
    ];
    const out = placeLabels(wishes, 25, 430);
    expect(out).toHaveLength(5);
    for (let i = 1; i < out.length; i += 1) expect(out[i].y - out[i - 1].y).toBeGreaterThanOrEqual(LABEL_GAP);
    for (const l of out) {
      expect(l.y).toBeGreaterThanOrEqual(25);
      expect(l.y).toBeLessThanOrEqual(430);
    }
  });
  it('shortens a name that cannot fit', () => {
    expect(fitName('A very very very very very very long artist name indeed', 100).endsWith('…')).toBe(true);
    expect(nameWidth(fitName('A very long artist name', 100))).toBeLessThanOrEqual(100);
    expect(fitName('Short', 100)).toBe('Short');
  });
});

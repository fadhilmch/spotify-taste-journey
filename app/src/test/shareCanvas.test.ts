import { cardAlt, cardLayout, cardText, type CardArrangement, type CardOptions } from '../lib/shareCanvas';
import { TONE } from '../dots/layouts';
import { EDGES, factsOf, history } from './histories';

const options = (o: Partial<CardOptions> = {}): CardOptions => ({
  arrangement: 'field',
  light: { artist: null, months: null, key: null },
  topArtist: true,
  hours: true,
  source: 'export',
  ...o,
});
const SHAPES: CardArrangement[] = ['field', 'months', 'week', 'artists', 'lifelines'];

describe('share card', () => {
  it.each(EDGES)('puts every dot of %s on the card', (_, events) => {
    const f = factsOf(events);
    for (const arrangement of SHAPES) {
      const { xy } = cardLayout(f, options({ arrangement }));
      expect(xy).toHaveLength(events.length * 2);
      let lost = 0;
      for (let i = 0; i < xy.length; i += 2)
        if (!(xy[i] >= 0 && xy[i] <= 540 && xy[i + 1] >= 150 && xy[i + 1] <= 675 - 100)) lost++;
      expect(lost, arrangement).toBe(0);
    }
  });

  const f = factsOf(history({ plays: 5000, days: 700 }));

  it('counts its words from the same plays as its dots', () => {
    const light = { artist: 0, months: [2, 9] as const, key: null };
    const o = options({ light });
    const lit = cardLayout(f, o).tone.filter((t) => t === TONE.hot).length;
    const text = cardText(f, o);
    expect(text.figure).toBe(lit.toLocaleString('en-US'));
    expect(text.title).toBe(`plays of ${f.plays.artists[0]}`);
    expect(text.caption).toMatch(/^March to October 2015,/);
    expect(text.lines).toHaveLength(2);
  });

  it('leaves out the lines that were switched off, and says when it is demo data', () => {
    expect(cardText(f, options({ topArtist: false, hours: false })).lines).toEqual([]);
    expect(cardText(f, options()).lines[1]).toContain(f.plays.artists[0]);
    expect(cardText(f, options({ source: 'demo' })).footer).toContain('demo data');
    expect(cardAlt(cardText(f, options()))).toMatch(/^5,000 plays, one dot each\./);
  });
});

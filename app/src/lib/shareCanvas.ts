import { hoursText, monthRange, num, share, type Facts } from '../dots/facts';
import { ARRANGE, type Arrangement, type Layout } from '../dots/layouts';
import { paint, type Light } from '../dots/paint';
import { printDots, type Palette } from '../dots/renderer';

/** The card is a file, not a page, so it keeps one printed look: the light paper tokens. */
const PAPER = '#f1f2ef';
const INK = '#14161a';
const INK_2 = '#565b61';
const SIGNAL = '#bf3109';
const COBALT = '#2447d8';
const FONT = "'Plus Jakarta Sans Variable', system-ui, sans-serif";

const rgb = (hex: string) =>
  [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255) as [number, number, number];
const paper = rgb(PAPER);
const CARD_PALETTE: Palette = {
  paper,
  tones: [
    rgb(INK).map((v, k) => paper[k] + (v - paper[k]) * 0.24) as [number, number, number],
    rgb(INK),
    rgb(COBALT),
    rgb(SIGNAL),
  ],
};

/** Laid out at half size and drawn at double, so labels follow the same rules as on the page. */
const W = 540;
const H = 675;
const SCALE = 2;
const PAD = 36;

export type CardArrangement = Extract<Arrangement, 'field' | 'months' | 'week' | 'artists' | 'lifelines'>;
export interface CardOptions {
  arrangement: CardArrangement;
  light: Light;
  /** Lines under the dots that the person left on. */
  topArtist: boolean;
  hours: boolean;
  source: 'demo' | 'export';
}

const CAPTION: Record<CardArrangement, string> = {
  field: 'by date, and by hour of the day',
  months: 'stacked by month',
  week: 'by weekday and hour',
  artists: 'one disc per artist',
  lifelines: 'one line per artist, first found at the top',
};

export interface CardText {
  figure: string;
  title: string;
  caption: string;
  lines: string[];
  footer: string;
}

/** Every word on the card, counted from the same plays as its dots. */
export function cardText(f: Facts, o: CardOptions): CardText {
  const { lit, litHours } = paint(f, 'none', { ...o.light, key: null });
  const { months, plays } = f;
  const { artist } = o.light;
  const period = o.light.months ?? [0, months.length - 1];
  const picked = artist !== null || o.light.months !== null;
  const lines: string[] = [];
  if (o.hours) lines.push(`${hoursText(litHours)} of listening`);
  if (o.topArtist && artist === null) {
    const ms = new Float64Array(plays.artists.length);
    for (let i = months[period[0]].from; i < months[period[1]].to; i++) ms[plays.artist[i]] += plays.ms[i];
    const top = ms.indexOf(Math.max(...ms));
    lines.push(`Most played: ${plays.artists[top]}, ${hoursText(ms[top] / 3_600_000)}`);
  }
  if (picked) lines.push(`${share(lit / plays.count)} of ${num(plays.count)} plays`);
  return {
    figure: num(lit),
    title: `${lit === 1 ? 'play' : 'plays'}${artist !== null ? ` of ${plays.artists[artist]}` : ', one dot each'}`,
    caption: `${monthRange(months[period[0]], months[period[1]])}, ${CAPTION[o.arrangement]}`,
    lines,
    footer: `Taste Journey, from ${o.source === 'demo' ? 'demo data' : 'my Spotify export'}`,
  };
}

/** The dots of the card, in the space between its title and its lines. */
export function cardLayout(f: Facts, o: CardOptions): Layout {
  const wide = o.arrangement === 'artists' || o.arrangement === 'lifelines';
  const top = 176;
  const bottom = H - 128;
  return ARRANGE[o.arrangement](
    f,
    {
      // The lifelines reach 40 px to the left of their plot for the names.
      plot: {
        x: PAD + (o.arrangement === 'artists' ? 0 : wide ? 40 : 34),
        y: top,
        w: W - PAD * 2 - (o.arrangement === 'artists' ? 0 : wide ? 40 : 34),
        h: bottom - top,
      },
      dpr: SCALE,
      narrow: true,
    },
    paint(f, 'none', { ...o.light, key: null }).tone,
  );
}

/** Draws the card (1080 x 1350) on this device. The dots and the sums on it are all that leaves with it. */
export function renderShareCard(canvas: HTMLCanvasElement, f: Facts, o: CardOptions): void {
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported in this browser.');
  const text = cardText(f, o);
  const layout = cardLayout(f, o);
  const picked = o.light.artist !== null || o.light.months !== null;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(SCALE, SCALE);
  const write = (
    s: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    { align = 'left', max = W - PAD * 2 }: { align?: CanvasTextAlign; max?: number } = {},
  ) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    let shown = s;
    while (shown.length > 1 && ctx.measureText(shown).width > max)
      shown = `${shown.slice(0, -2).trimEnd()}\u2026`;
    ctx.fillText(shown, x, y);
  };
  ctx.textBaseline = 'alphabetic';

  // The number fills the width it can, up to a size that leaves room for the dots.
  ctx.font = `800 100px ${FONT}`;
  const size = Math.min(92, (100 * (W - PAD * 2)) / ctx.measureText(text.figure).width);
  write(text.figure, PAD - size * 0.04, 104, size, 800, picked ? SIGNAL : INK);
  write(text.title, PAD, 132, 20, 700, INK);
  write(text.caption, PAD, 153, 12.5, 500, INK_2);

  ctx.strokeStyle = '#c9ccc5';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  const { plot } = layout;
  if (layout.spans.length)
    for (const s of layout.spans) {
      ctx.moveTo(s.x1, s.y);
      ctx.lineTo(s.x2, s.y);
    }
  else
    for (const t of layout.yTicks) {
      ctx.moveTo(plot.x, t.y);
      ctx.lineTo(plot.x + plot.w, t.y);
    }
  ctx.stroke();
  ctx.restore();

  printDots(ctx, layout, CARD_PALETTE, SCALE);

  ctx.save();
  ctx.scale(SCALE, SCALE);
  for (const t of layout.yTicks) write(t.text, plot.x - 5, t.y + 3.5, 10, 500, INK_2, { align: 'right' });
  for (const t of layout.xTicks) write(t.text, t.x, plot.y + plot.h + 15, 10, 500, INK_2);
  for (const n of layout.notes)
    write(n.text, n.x, n.y + 12.5, n.wrap ? 9.5 : 11, n.wrap ? 500 : 700, n.tone === 'dim' ? INK_2 : INK, {
      align: n.align,
      max: n.w ? n.w + (n.wrap ? 14 : 0) : undefined,
    });
  text.lines.forEach((l, k) => write(l, PAD, H - 82 + k * 21, 15, 700, INK));
  write(text.footer, PAD, H - 18, 11, 500, INK_2);
  ctx.restore();
}

export const cardAlt = (t: CardText) => [`${t.figure} ${t.title}`, t.caption, ...t.lines].join('. ');

export function downloadShareCard(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

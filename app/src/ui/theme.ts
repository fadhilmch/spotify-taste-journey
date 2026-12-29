/** Categorical slots from tokens.css. Fixed order: neighbours stay apart for colour-blind readers too. */
const SLOTS = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7'].map((v) => `var(${v})`);

/** Genre groups in stacking order, each with its own colour in every view. */
export const GROUP_COLORS: Record<string, string> = {
  Rock: SLOTS[0],
  Pop: SLOTS[1],
  Electronic: SLOTS[2],
  'Hip-hop': SLOTS[3],
  'R&B & soul': SLOTS[4],
  Jazz: SLOTS[5],
  'Folk & acoustic': SLOTS[6],
  'Ambient & classical': 'var(--ink)',
  'Latin & world': 'var(--c8)',
};

export const GENRES = Object.keys(GROUP_COLORS);

/** Everyone past the last slot shares this grey; their names are always written out. */
export const OTHER_COLOR = 'var(--other)';

/** One slot per name, in the given order, and grey after the slots run out. Colours never repeat. */
export function nameColors(names: string[]): Map<string, string> {
  return new Map(names.map((n, i) => [n, SLOTS[i] ?? OTHER_COLOR]));
}

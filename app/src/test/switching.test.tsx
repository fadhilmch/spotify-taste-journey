import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DotStory, type Chapter } from '../dots/DotStory';
import { DotStage } from '../dots/DotStage';
import type { Size } from '../dots/layouts';
import { layoutScene } from '../dots/scenes';
import { useAppStore } from '../state/store';
import { ExploreView } from '../ui/ExploreView';
import { LibraryView } from '../ui/LibraryView';
import { RanksView } from '../ui/RanksView';
import { event, factsOf, history } from './histories';

/** What the pages must survive: other plays, other chapters or another width under a page that stays open. */

const drawn: Array<{ n: number; got: number }> = [];
vi.mock('../dots/renderer', async (actual) => ({
  ...(await actual<object>()),
  createRenderer: (_: unknown, n: number) => ({
    animates: false,
    setLayouts: (a: { tone: Uint8Array }, b: { tone: Uint8Array }) =>
      drawn.push({ n, got: a.tone.length }, { n, got: b.tone.length }),
    setPalette() {},
    resize() {},
    draw() {},
    dispose() {},
  }),
}));

let width = 1000;
const resizers = new Set<() => void>();
beforeEach(() => {
  width = 1000;
  useAppStore.getState().reset();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private measure: () => void) {}
      observe() {
        resizers.add(this.measure);
        this.measure();
      }
      disconnect() {
        resizers.delete(this.measure);
      }
    },
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ width, height: 600, x: 0, y: 0, left: 0, top: 0, right: width, bottom: 600 }) as DOMRect,
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const one = factsOf([event('2020-01-01T10:00:00Z', 'Ada'), event('2020-02-01T10:00:00Z', 'Ben', 'x', 1000)]);
const two = factsOf([
  event('2021-01-01T10:00:00Z', 'Cleo'),
  event('2021-02-01T10:00:00Z', 'Dov', 'x', 1000),
  event('2021-03-01T10:00:00Z', 'Dov', 'x', 900),
]);
const chapter = (title: string): Chapter => ({ scene: { kind: 'field' }, title, body: [] });

it('watches the captions of new chapters', () => {
  const watched = new Set<Element>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = (el: Element) => watched.add(el);
      disconnect = () => watched.clear();
    },
  );
  const { rerender } = render(<DotStory facts={one} chapters={[chapter('a'), chapter('b')]} />);
  rerender(<DotStory facts={one} chapters={[chapter('a'), chapter('map'), chapter('c')]} />);
  expect([...watched]).toEqual([...document.querySelectorAll('.dot-caption')]);
  expect(watched.size).toBe(3);
});

it('forgets a lit artist who is not in the new plays', async () => {
  const user = userEvent.setup();
  const chapters = [chapter('a')];
  const { rerender } = render(<DotStory facts={one} chapters={chapters} />);
  await user.type(screen.getByRole('combobox'), 'ben{Enter}');
  expect(screen.getByRole('combobox')).toHaveValue('Ben');
  rerender(<DotStory facts={two} chapters={chapters} />);
  expect(screen.getByRole('combobox')).toHaveValue('');
  rerender(<DotStory facts={one} chapters={chapters} />);
  expect(screen.getByRole('combobox')).toHaveValue('');
});

it('makes a new canvas for another number of plays', () => {
  drawn.length = 0;
  const draw = (f: typeof one) => (size: Size) => layoutScene(f, { kind: 'field' }, size, null);
  const { rerender } = render(<DotStage facts={one} draw={draw(one)} />);
  rerender(<DotStage facts={two} draw={draw(two)} />);
  expect(new Set(drawn.map((d) => d.n))).toEqual(new Set([2, 3]));
  expect(drawn.every((d) => d.n === d.got)).toBe(true);
});

it('keeps the ranking pick by name, and falls back when it has no place', async () => {
  const user = userEvent.setup();
  const plays = ['A', 'B', 'C', 'D', 'E', 'F'].flatMap((a, k) =>
    [2019, 2020, 2021, 2022].map((y) => event(`${y}-03-0${k + 1}T10:00:00Z`, a, 'x', (9 - k) * 100_000)),
  );
  const { rerender } = render(<RanksView facts={factsOf(plays)} />);
  await user.click(screen.getByRole('button', { name: /^2020, 6th: F/ }));
  expect(screen.getByRole('status')).toHaveTextContent('F: 6th in 2019');
  width = 400;
  act(() => resizers.forEach((measure) => measure()));
  expect(screen.getByRole('status')).toHaveTextContent('A: 1st in 2019');
  rerender(<RanksView facts={two} />);
  expect(screen.getByRole('status')).toHaveTextContent(/^(Cleo|Dov): 1st/);
});

it('gives the share of a recorded ending the same base as the story', () => {
  const f = factsOf(
    history({ plays: 1000, days: 200 }).map((e, i) => ({
      ...e,
      reasonEnd: i < 400 ? null : i < 880 ? 'fwdbtn' : 'trackdone',
    })),
  );
  useAppStore.getState().setLook({ colour: 'ending', key: 'Forward button' });
  render(<ExploreView facts={f} />);
  expect(screen.getByText(/80% of the 600 plays with a recorded ending/)).toBeInTheDocument();
});

it('puts focus on the dots when the play card closes', async () => {
  const user = userEvent.setup();
  render(<ExploreView facts={one} />);
  const dots = document.querySelector<HTMLElement>('.dot-surface')!;
  dots.focus();
  await user.keyboard('{ArrowDown}{Enter}');
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(dots).toHaveFocus();
});

it('counts every artist a search finds', async () => {
  const user = userEvent.setup();
  const many = Array.from({ length: 260 }, (_, i) =>
    event(new Date(Date.UTC(2020, 0, 1) + i * 3_600_000).toISOString(), `Band ${i}`),
  );
  render(<LibraryView facts={factsOf(many)} />);
  await user.type(screen.getByRole('searchbox'), 'band');
  expect(screen.getByRole('heading', { name: '260 artists' })).toBeInTheDocument();
});

it('drops a lit colour that no remaining play has', () => {
  const genre = (g: string) => ({
    groups: [g],
    tags: [],
    source: 'demo' as const,
    matchedName: '',
  });
  useAppStore.setState({ genres: { Ada: genre('Pop'), Ben: genre('Rock') } });
  useAppStore.getState().setLook({ colour: 'genre', key: 'Rock' });
  const { rerender } = render(<ExploreView facts={one} />);
  expect(screen.getByText(/50% of your plays/)).toBeInTheDocument();
  rerender(<ExploreView facts={factsOf([event('2020-01-01T10:00:00Z', 'Ada')])} />);
  expect(screen.queryByText(/of your plays/)).toBeNull();
});

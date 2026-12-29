import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { useAppStore } from '../state/store';
import { event } from './histories';

const openDemo = async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Open the demo' }));
  const go = (name: string | RegExp) => user.click(screen.getByRole('button', { name }));
  return { user, go };
};
const look = () => useAppStore.getState().look;

describe('App', () => {
  beforeEach(() => useAppStore.getState().reset());

  it('opens the demo as one story that leads to Explore', async () => {
    const { go } = await openDemo();
    expect(screen.getAllByText(/invented demo data/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: /plays, one dot each/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /your biggest month/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /your quietest full year/ })).toBeInTheDocument();
    await go('Open Explore');
    expect(screen.getByRole('heading', { name: 'When do you listen?' })).toBeInTheDocument();
  });

  it('keeps a lit artist and period while the arrangement changes', async () => {
    const { user, go } = await openDemo();
    await go('Explore');
    await user.type(screen.getByRole('combobox', { name: /artist/i }), 'senja{Enter}');
    await go('6 months');
    expect(look()).toMatchObject({ artist: 'Senja Radio', period: ['2022-06', '2022-11'] });
    const lit = screen.getByText('Senja Radio, June to November 2022').parentElement!.textContent;
    for (const name of ['Week', 'Artists', 'Lifelines', 'Countries']) {
      await go(name);
      expect(screen.getByText('Senja Radio, June to November 2022').parentElement!.textContent).toBe(lit);
    }
    await go('Show all plays');
    expect(look()).toMatchObject({ artist: null, period: null, arrangement: 'map' });
  });

  it('colours by how a play ended and isolates one kind from the key', async () => {
    const { user, go } = await openDemo();
    await go('Explore');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Colour' }), 'How the play ended');
    const key = screen.getByRole('group', { name: /Colour key/ });
    const forward = within(key).getByRole('button', { name: /^Forward button/ });
    await user.click(forward);
    expect(forward).toHaveAttribute('aria-pressed', 'true');
    expect(look().key).toBe('Forward button');
    // The kinds belong to one colour mode, so a new mode starts clean.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Colour' }), 'Genre');
    expect(look().key).toBeNull();
  });

  it('opens on new artists, and lets a picked artist take over the colour', async () => {
    const { user, go } = await openDemo();
    await go('Explore');
    const colour = screen.getByRole('combobox', { name: 'Colour' });
    expect(colour).toHaveValue('known');
    const search = screen.getByRole('combobox', { name: /artist/i });
    await user.type(search, 'senja{Enter}');
    expect(colour).toHaveValue('none');
    // A colour that was chosen stays.
    await user.selectOptions(colour, 'Genre');
    await go('Show all plays');
    expect(colour).toHaveValue('genre');
  });

  it('starts an open page afresh when the demo replaces an export', async () => {
    const plays = ['Ada', 'Ben'].flatMap((a, k) =>
      Array.from({ length: 6 - k }, (_, i) => event(`2020-03-0${i + 1}T1${k}:00:00Z`, a, `${a} song`)),
    );
    useAppStore.setState({ source: 'export', events: plays, view: 'repeats' });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /^Ben song/ }));
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    expect(document.body).not.toHaveTextContent(/Ben|undefined|NaN/);
    // The track that stands out is the one with the most plays, not the one that had the old index.
    const pressed = screen.getAllByRole('button', { pressed: true }).find((b) => b.closest('li'))!;
    const counts = [...document.querySelectorAll('.tj-repeats em')].map((e) => parseInt(e.textContent!));
    expect(parseInt(pressed.querySelector('em')!.textContent!)).toBe(Math.max(...counts));
  });

  it('sets the period from the keyboard', async () => {
    const { user, go } = await openDemo();
    await go('Explore');
    screen.getByRole('slider', { name: 'First month' }).focus();
    await user.keyboard('{PageUp}{ArrowRight}');
    expect(look().period).toEqual(['2013-04', '2022-11']);
    await user.keyboard('{Home}');
    expect(look().period).toBeNull();
  });

  it('follows an artist from the rankings into Explore', async () => {
    const { user, go } = await openDemo();
    await go('Close-ups');
    expect(screen.getByRole('heading', { name: 'Who was on top, year by year?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^2022, 1st:/ }));
    const name = screen
      .getByRole('button', { name: /^Follow/ })
      .textContent!.replace(/^Follow | in Explore$/g, '');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: /^2021, 1st:/ })).toHaveFocus();
    await go(/^Follow/);
    expect(look()).toMatchObject({ artist: name, arrangement: 'lifelines' });
  });

  it('opens a repeat and walks through its day', async () => {
    const { user, go } = await openDemo();
    await go('Close-ups');
    await go('On repeat');
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(12);
    await go(/^Open \d/);
    expect(screen.getByRole('heading', { name: 'What did one day sound like?' })).toBeInTheDocument();
    const [first, second] = [...document.querySelectorAll<HTMLElement>('[data-play]')];
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(second).toHaveFocus();
    await go('Day after');
    expect(screen.getByRole('button', { name: 'Day before' })).toBeEnabled();
  });

  it('shows origins and genres, with the unknown left unknown', async () => {
    const { user, go } = await openDemo();
    await go('Close-ups');
    await go('Origins and genres');
    expect(screen.getByText(/never where you listened/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Indonesia/ }));
    expect(screen.getByRole('button', { name: 'Senja Radio' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^No genre known/ }));
    expect(screen.getByText(/never guessed/)).toBeInTheDocument();
    await go('See No genre known in Explore');
    expect(look()).toMatchObject({ colour: 'genre', key: 'No genre known' });
  });

  it('lists artists, and their tracks once one is picked', async () => {
    const { user, go } = await openDemo();
    await go('Library');
    const artists = screen.getByRole('region', { name: /artists$/ });
    await user.type(screen.getByRole('searchbox', { name: 'Find an artist' }), 'arunika');
    await user.click(within(artists).getByRole('button', { name: /Arunika/ }));
    expect(screen.getByRole('heading', { name: /tracks by Arunika$/ })).toBeInTheDocument();
    await go('See Arunika in Explore');
    expect(look().artist).toBe('Arunika');
  });

  it('describes the card in words that follow the choices', async () => {
    const { user, go } = await openDemo();
    await go('Share');
    // jsdom has no canvas, so the page says that the card cannot be drawn.
    expect(screen.getByRole('alert')).toHaveTextContent('could not draw the card');
    expect(screen.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Hours' }));
    expect(screen.getByRole('checkbox', { name: 'Hours' })).not.toBeChecked();
  });

  it('shows the import guide from the empty state and the nav', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'How to get your Spotify export' }));
    expect(screen.getByText('Bring your listening history')).toBeInTheDocument();
    expect(screen.getByText('Pick Extended streaming history')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Understanding your data/i })).toHaveAttribute(
      'href',
      'https://support.spotify.com/us/article/understanding-your-data/',
    );
    await user.click(screen.getByRole('button', { name: 'How this is counted' }));
    expect(useAppStore.getState().view).toBe('method');
  });
});

describe('First screen', () => {
  beforeEach(() => {
    useAppStore.getState().reset();
    useAppStore.getState().setView('story');
  });

  it('shows the import, a moving demo and the way to pause it', async () => {
    const user = userEvent.setup();
    // Old links to the tool carry this hash and must keep working.
    window.location.hash = '#tool';
    render(<App />);
    expect(screen.getByRole('button', { name: 'Import your export' })).toBeInTheDocument();
    expect(await screen.findByText(/invented plays/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Artists' }));
    expect(screen.getByRole('button', { name: 'Artists' })).toHaveAttribute('aria-pressed', 'true');
    window.location.hash = '';
  });

  it('stands still for people who ask for less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Play' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('waits while its tab is hidden', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const every = vi.spyOn(window, 'setInterval');
    render(<App />);
    await screen.findByText(/invented plays/);
    const [step] = every.mock.calls.find(([, ms]) => ms === 5200)!;
    const on = () => screen.getByRole('button', { name: 'Date and hour' }).getAttribute('aria-pressed');
    act(() => (step as () => void)());
    expect(on()).toBe('true');
    hidden.mockReturnValue(false);
    act(() => (step as () => void)());
    expect(on()).toBe('false');
    vi.restoreAllMocks();
  });
});

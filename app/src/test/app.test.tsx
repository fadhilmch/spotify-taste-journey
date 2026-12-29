import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import Tool from '../Tool';
import { useAppStore } from '../state/store';

describe('Tool', () => {
  it('starts empty, then loads the demo and switches views', async () => {
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);
    expect(screen.getByText(/Your own listening, told the same way/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open the demo' }));
    expect(screen.getAllByText(/invented demo data/i).length).toBeGreaterThan(0);
    // The story flow is the first view: one chapter-by-chapter scroll.
    expect(screen.getByText('Your listening, as one story')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play story/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Explore' }));
    await user.click(screen.getByRole('button', { name: 'Month by month' }));
    expect(screen.getByRole('group', { name: 'Hours listened per month' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Origins and genres' }));
    expect(screen.getByRole('img', { name: /Stream of genre share per month/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Uncategorized/i).length).toBeGreaterThan(0);
    // Legend adjacent to the stream names every group.
    expect(screen.getAllByText(/Folk & acoustic/i).length).toBeGreaterThan(0);
    // Browse the mix: open a group to reveal its artists.
    await user.click(screen.getByRole('button', { name: /^Uncategorized/ }));
    expect(screen.getByText(/never guessed/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Library' }));
    expect(screen.getByText('Top artists')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tracks' }));
    expect(screen.getByText('Top tracks')).toBeInTheDocument();

    expect(useAppStore.getState().source).toBe('demo');
    expect(useAppStore.getState().genresAreDemo).toBe(true);
  });

  it('renders the Story and Map views on demo data', async () => {
    useAppStore.getState().reset();
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Open the demo' }));

    await user.click(screen.getByRole('button', { name: 'Explore' }));
    await user.click(screen.getByRole('button', { name: 'Habits' }));
    expect(screen.getByText('Your habits and discoveries')).toBeInTheDocument();
    // Artist chapters live in the Story, not here.
    expect(screen.queryByText(/First obsession/i)).toBeNull();
    // Hours by year: one row per year, in a zone the reader can change.
    const heat = screen.getByRole('table', { name: /hour of the day/i });
    expect(within(heat).getAllByRole('row').length).toBeGreaterThan(10);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Time zone' }), 'Asia/Tokyo');
    expect(screen.getByText('Hours in Asia/Tokyo')).toBeInTheDocument();
    expect(screen.getByText('All years, days in Asia/Tokyo')).toBeInTheDocument();
    // Discoveries: tapping a month reveals the artists first heard then.
    await user.click(screen.getAllByRole('button', { name: /[1-9]\d* new artist/i })[0]);
    expect(screen.getByText(/first listen/i)).toBeInTheDocument();
    expect(screen.queryByText(/Narration/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Origins and genres' }));
    expect(
      screen.getByRole('group', { name: /World map with one pin per artist origin country/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Where your music comes from/i)).toBeInTheDocument();
    expect(screen.getByText(/never where you listened/i)).toBeInTheDocument();
    expect(screen.getByText(/no origin on record/i)).toBeInTheDocument();
    // List alternative to the map pins, with accessible country rows.
    const list = screen.getByRole('list', { name: /Origins by country/i });
    await user.click(within(list).getByRole('button', { name: /^Indonesia/ }));
    expect(screen.getAllByText(/Senja Radio/i).length).toBeGreaterThan(0);
  });

  it('shows the import guide from the empty state and the nav', async () => {
    useAppStore.getState().reset();
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'How to get your Spotify export' }));
    expect(useAppStore.getState().view).toBe('guide');
    expect(screen.getByText('Bring your listening history')).toBeInTheDocument();
    expect(screen.getByText('Pick Extended streaming history')).toBeInTheDocument();
    expect(screen.getByText(/read in this tab and never uploaded/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Understanding your data/i })).toHaveAttribute(
      'href',
      'https://support.spotify.com/us/article/understanding-your-data/',
    );

    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByText('How to get your export')).toBeInTheDocument();
    // About has two pages; the method page is reachable from the section chips.
    await user.click(screen.getByRole('button', { name: 'How this is counted' }));
    expect(useAppStore.getState().view).toBe('method');
    await user.click(screen.getByRole('button', { name: 'Get your export' }));
    expect(screen.queryByRole('group', { name: 'Hours listened per month' })).not.toBeInTheDocument();
    useAppStore.getState().setView('journey');
  });

  it('switches time ranges', async () => {
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getByRole('button', { name: '6 months' }));
    expect(useAppStore.getState().range).toBe('6m');
  });

  it('shows time-range chips only on views they filter', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    expect(screen.queryByRole('button', { name: '6 months' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Explore' }));
    expect(screen.getByRole('button', { name: '6 months' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Habits' }));
    expect(screen.queryByRole('button', { name: '6 months' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Library' }));
    expect(screen.getByRole('button', { name: '6 months' })).toBeInTheDocument();
    // Share draws its card from the range, so the chips are shown there too.
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(screen.getByRole('button', { name: '6 months' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '6 months' }));
    // The Top genre toggle is not offered.
    expect(screen.queryByRole('checkbox', { name: /Top genre/i })).not.toBeInTheDocument();
    // Pages without chips say they cover all time.
    await user.click(screen.getByRole('button', { name: 'Explore' }));
    expect(screen.queryByText(/Scope:/)).not.toBeInTheDocument();
  });

  it('ends the story with links into the rest of the app', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getByRole('button', { name: 'See your habits' }));
    expect(useAppStore.getState().view).toBe('story');
    expect(screen.getByRole('button', { name: 'Habits' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens an artist panel from the library and jumps back into the story', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getByRole('button', { name: 'Library' }));
    await user.click(screen.getByRole('button', { name: 'Artists' }));
    const tile = document.querySelector('.tj-tile-btn') as HTMLElement;
    await user.click(tile);
    expect(document.querySelector('.tj-artist-panel')).not.toBeNull();
    expect(screen.getByText(/First heard/)).toBeInTheDocument();
  });

  it('adds habit chapters to the story when play events exist', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    expect(screen.getByText(/Your quiet hours/)).toBeInTheDocument();
  });

  it('links a story chapter to its artist in the library', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getAllByRole('button', { name: /^Library: / })[0]);
    expect(useAppStore.getState().view).toBe('artists');
    expect(document.querySelector('.tj-artist-panel')).not.toBeNull();
  });

  it('has a month strip, an optional origins step with a notice and Skip, and a contextual share chapter', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    expect(document.querySelectorAll('.tj-strip i').length).toBeGreaterThan(10);
    // The demo already has sample origins, so the cards must not claim to be locked.
    expect(screen.queryByRole('button', { name: 'Add artist origins' })).toBeNull();
    // ...and Act III shows the country map instead of the origins step.
    expect(screen.getByText('Indonesia leads 9 countries')).toBeInTheDocument();
    expect(screen.queryByText(/a lookup that you choose to start/i)).toBeNull();
    for (const act of ['Who you were', 'How you listen', 'Where it comes from']) {
      expect(screen.getByRole('heading', { name: act })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: /^Make a share card from / }));
    expect(useAppStore.getState().view).toBe('share');
    expect(useAppStore.getState().shareFocus).not.toBeNull();
  });

  it('opens an artist as a chapter from the library', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    await user.click(screen.getByRole('button', { name: 'Library' }));
    await user.click(screen.getByRole('button', { name: 'Artists' }));
    await user.click(document.querySelector('.tj-tile-btn') as HTMLElement);
    await user.click(screen.getByRole('button', { name: /as a chapter$/ }));
    expect(useAppStore.getState().view).toBe('flow');
    expect(document.querySelector('[data-beat] .tj-flow-links')).not.toBeNull();
    expect(useAppStore.getState().artistChapter).not.toBeNull();
  });

  it('labels an artist-start share card as the chapter artist, not the top artist', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    useAppStore.getState().setShareFocus('Senja Radio');
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(screen.getByRole('checkbox', { name: 'Chapter artist' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Top artist' })).toBeNull();
    expect(screen.getByText(/covers that artist over all time/)).toBeInTheDocument();
  });

  it('shows the origins step and the consent notice only while no origins exist', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setView('flow');
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    useAppStore.setState({ genres: {}, genresAreDemo: false });
    expect(await screen.findByRole('heading', { name: 'Where your artists come from' })).toBeInTheDocument();
    expect(screen.getByText(/artist names only, one request each to MusicBrainz/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add artist origins' })).toBeInTheDocument();
  });
});

describe('App screens', () => {
  it('opens the exhibition by default and links the tool by hash, both ways', async () => {
    const user = userEvent.setup();
    window.location.hash = '';
    render(<App />);
    await user.click((await screen.findAllByRole('button', { name: /your own|tool|export/i }))[0]);
    expect(window.location.hash).toBe('#tool');
    await user.click(await screen.findByRole('button', { name: /Back to the exhibition/ }));
    expect(window.location.hash).toBe('');
    expect(screen.queryByRole('button', { name: /Back to the exhibition/ })).toBeNull();
  });
  it('opens straight in the tool from a link', async () => {
    window.location.hash = '#tool';
    render(<App />);
    expect(await screen.findByRole('button', { name: /Back to the exhibition/ })).toBeInTheDocument();
    window.location.hash = '';
  });
});

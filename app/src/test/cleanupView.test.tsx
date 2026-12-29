import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Tool from '../Tool';
import { parseStreamingHistoryMulti } from '../data/parseExport';
import { useAppStore } from '../state/store';

const play = (day: number, artist: string, track: string) => ({
  ts: new Date(Date.UTC(2023, 0, day, 12)).toISOString(),
  ms_played: 180_000,
  master_metadata_track_name: track,
  master_metadata_album_artist_name: artist,
});

describe('leaving plays out, in the tool', () => {
  beforeEach(() => {
    useAppStore.getState().reset();
    const full = parseStreamingHistoryMulti([
      [
        ...Array.from({ length: 30 }, (_, i) => play(i * 9, `Nursery Rhymes Band ${i}`, 'Hop')),
        ...Array.from({ length: 60 }, (_, i) => play(i * 5, 'Quiet Harbour', `Song ${i % 7}`)),
        play(3, 'Quiet Harbour', 'Baby Shark'),
      ],
    ]);
    const { events, ...parseInfo } = full;
    useAppStore.setState({
      source: 'export',
      fullImport: full,
      events,
      parseInfo,
      view: 'library',
    });
  });

  it('suggests, summarises, applies and restores', async () => {
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);
    // The question belongs to the story; here only the way in is shown.
    expect(screen.queryByText(/sleep sounds in here/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Leave some plays out' }));

    expect(screen.getByRole('heading', { name: 'Leave plays out' })).toHaveFocus();
    expect(screen.getByText(/export has no label for either/)).toBeInTheDocument();
    // Nothing starts ticked.
    expect(screen.getByText('Nothing left out. All 91 plays count.')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    // An artist with one matching track is suggested for that track only.
    const list = screen.getByRole('list', { name: "Children's music" });
    expect(within(list).getAllByRole('checkbox')).toHaveLength(25);
    await user.click(screen.getByRole('button', { name: 'Show all 31' }));
    expect(within(list).getAllByRole('checkbox')).toHaveLength(31);
    const mixed = within(list).getByRole('checkbox', { name: /Quiet Harbour/ });
    expect(mixed).toHaveAccessibleDescription(
      'Only 1 track. 60 plays by this artist stay. "baby shark" is in the track name: Baby Shark.',
    );

    await user.click(screen.getByRole('button', { name: 'Select all 31' }));
    expect(screen.getByText('31 plays (1.6 h) will be left out. 60 plays stay.')).toBeInTheDocument();

    // Adding the last artist by hand would leave nothing.
    await user.type(screen.getByRole('searchbox', { name: 'Artist name' }), 'quiet');
    const results = screen.getByRole('list', { name: 'Search results' });
    const byHand = within(results).getByRole('checkbox', { name: /Quiet Harbour/ });
    await user.click(byHand);
    expect(screen.getByText(/would leave out every play/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await user.click(byHand);

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const change = await screen.findByRole('button', { name: 'Change or restore' });
    expect(change).toHaveFocus();
    expect(change).toHaveAccessibleDescription('31 plays left out by you.');
    expect(document.querySelector('.tj-meta-line')!.textContent).toMatch(/^60 plays, /);
    expect(screen.queryByText(/Nursery Rhymes Band/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.click(screen.getByRole('button', { name: 'How this is counted' }));
    expect(screen.getByText(/31 plays left out by you\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Library' }));
    await user.click(screen.getByRole('button', { name: 'Change or restore' }));
    await user.click(screen.getByRole('button', { name: 'Restore all 31 plays' }));
    expect(await screen.findByRole('button', { name: 'Leave some plays out' })).toHaveFocus();
    expect(useAppStore.getState().events).toHaveLength(91);
  });

  it('cancels without changing anything, and is not offered for the demo', async () => {
    const user = userEvent.setup();
    render(<Tool onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Leave some plays out' }));
    await user.click(screen.getByRole('button', { name: 'Select all 31' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(useAppStore.getState().events).toHaveLength(91);
    await user.click(screen.getByRole('button', { name: 'Demo data' }));
    expect(screen.queryByRole('button', { name: 'Leave some plays out' })).not.toBeInTheDocument();
  });
});

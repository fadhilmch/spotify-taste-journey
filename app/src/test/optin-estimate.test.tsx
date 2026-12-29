import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OptInGate, estimateLookup } from '../ui/OptIn';
import { useAppStore } from '../state/store';
import { event } from './histories';

describe('OptInGate estimate', () => {
  it('rounds the pacing to a readable duration', () => {
    expect(estimateLookup(3600)).toBe('roughly 1 hour');
    expect(estimateLookup(300)).toBe('roughly 5 minutes');
    expect(estimateLookup(10000)).toBe('roughly 3 hours');
  });

  it('shows the artist count and time for the loaded library', () => {
    useAppStore.getState().reset();
    const events = Array.from({ length: 3600 }, (_, i) => event('2024-01-01T10:00:00Z', `Artist ${i}`));
    useAppStore.setState({ events, matchState: 'idle' });
    render(<OptInGate what="Genres" plural />);
    const note = screen.getByTestId('optin-estimate');
    expect(note.textContent).toContain('About 3,600 artists');
    expect(note.textContent).toContain('roughly 1 hour');
  });
});

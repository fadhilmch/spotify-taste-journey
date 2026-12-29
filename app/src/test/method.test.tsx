import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MethodView } from '../ui/MethodView';

describe('MethodView', () => {
  it('states the counting rules', () => {
    render(<MethodView />);
    expect(screen.getByRole('heading', { name: 'Story chapters' })).toBeInTheDocument();
    expect(screen.getByText(/needs 10 hours and 50% of all your time/)).toBeInTheDocument();
    expect(screen.getByText(/15 plays within any 7 days/)).toBeInTheDocument();
    expect(screen.getByText(/does not say where you were/)).toBeInTheDocument();
    expect(screen.getByText(/30 minutes without a play/)).toBeInTheDocument();
    expect(screen.getByText(/CC BY-NC-SA 3.0/)).toBeInTheDocument();
    expect(screen.getByText(/name match, not a verified/)).toBeInTheDocument();
  });
});

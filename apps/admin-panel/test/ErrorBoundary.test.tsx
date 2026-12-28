import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from '../src/components/common/ErrorBoundary';

describe('ErrorBoundary', () => {
  it('renders the page when nothing throws', () => {
    render(<ErrorBoundary><p>Reservations</p></ErrorBoundary>);
    expect(screen.getByText('Reservations')).toBeInTheDocument();
  });

  it('shows the crash page when a child throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Boom(): never {
      throw new Error('render failed');
    }
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole('heading', { name: 'The desk could not show this page' })).toBeInTheDocument();
  });
});

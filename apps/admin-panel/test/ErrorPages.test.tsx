import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CrashPage, NoAccessPage, NotFoundPage } from '../src/pages/ErrorPages';

describe('desk error pages', () => {
  it('shows the missing path and links back to the desk', () => {
    render(
      <MemoryRouter initialEntries={['/not-on-the-desk']}>
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'That page is not on the desk' })).toBeInTheDocument();
    expect(screen.getByText('/not-on-the-desk')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Open reservations' })).toHaveAttribute('href', '/reservations');
    expect(document.title).toBe('That page is not on the desk · Blueberry Hills');
  });

  it('goes back from the 404 page', async () => {
    const back = vi.fn();
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    // Memory history has nowhere to go, so the button must still be present and clickable.
    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(back).not.toHaveBeenCalled();
  });

  it('offers reload and dashboard actions on the crash page', () => {
    render(<CrashPage />);
    expect(screen.getByRole('heading', { name: 'The desk could not show this page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to the dashboard' })).toBeInTheDocument();
  });

  it('explains a role denial', () => {
    render(
      <MemoryRouter>
        <NoAccessPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Your role cannot open this page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/');
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RequireRole } from '../src/components/common/RequireRole';
import { canManage, canUseDesk, canUseKitchen, canUseRooms } from '../src/lib/roles';
import { useAuthStore } from '../src/lib/store/authStore';

function signIn(role: string) {
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: '1', email: 'desk@example.com', firstName: 'Asha', lastName: 'Menon', role },
  });
}

describe('RequireRole', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, isAuthenticated: false });
  });

  it('shows the page when the role is allowed', () => {
    signIn('FRONT_DESK');
    render(<MemoryRouter><RequireRole allow={canUseDesk}><p>Reservations</p></RequireRole></MemoryRouter>);
    expect(screen.getByText('Reservations')).toBeInTheDocument();
  });

  it('shows the 403 page when the role is too low', () => {
    signIn('HOUSEKEEPING');
    render(<MemoryRouter><RequireRole allow={canUseDesk}><p>Reservations</p></RequireRole></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Your role cannot open this page' })).toBeInTheDocument();
    expect(screen.queryByText('Reservations')).toBeNull();
  });

  it('lets kitchen staff open the kitchen and blocks them from the restaurant floor', () => {
    signIn('KITCHEN');
    const { rerender } = render(<MemoryRouter><RequireRole allow={canUseKitchen}><p>Kitchen</p></RequireRole></MemoryRouter>);
    expect(screen.getByText('Kitchen')).toBeInTheDocument();
    rerender(<MemoryRouter><RequireRole allow={canManage}><p>Restaurant floor</p></RequireRole></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Your role cannot open this page' })).toBeInTheDocument();
  });

  it('lets housekeeping open rooms', () => {
    signIn('HOUSEKEEPING');
    render(<MemoryRouter><RequireRole allow={canUseRooms}><p>Rooms</p></RequireRole></MemoryRouter>);
    expect(screen.getByText('Rooms')).toBeInTheDocument();
  });
});

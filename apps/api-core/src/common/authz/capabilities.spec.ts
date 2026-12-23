import { UserRole } from '../enums/user-role.enum';
import { hasCapability } from './capabilities';

describe('capability deny-by-default', () => {
  it('lets front desk check a guest in and post to a folio', () => {
    expect(hasCapability(UserRole.FRONT_DESK, 'reservation.check_in')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'folio.post')).toBe(true);
  });

  it('refuses housekeeping folio posts and guest directory writes', () => {
    expect(hasCapability(UserRole.HOUSEKEEPING, 'folio.post')).toBe(false);
    expect(hasCapability(UserRole.HOUSEKEEPING, 'guest.write')).toBe(false);
    expect(hasCapability(UserRole.HOUSEKEEPING, 'room.write')).toBe(true);
  });

  it('gives a guest role no staff capability', () => {
    expect(hasCapability(UserRole.GUEST, 'reservation.read')).toBe(false);
    expect(hasCapability(undefined, 'folio.read')).toBe(false);
  });

  it('keeps kitchen on POS and KDS stubs only', () => {
    expect(hasCapability(UserRole.KITCHEN, 'kds.access')).toBe(true);
    expect(hasCapability(UserRole.KITCHEN, 'reservation.create')).toBe(false);
  });
});

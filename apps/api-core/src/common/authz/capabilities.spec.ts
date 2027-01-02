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

  it('lets only super admin and owner manage staff accounts', () => {
    expect(hasCapability(UserRole.SUPER_ADMIN, 'staff.manage')).toBe(true);
    expect(hasCapability(UserRole.OWNER, 'staff.manage')).toBe(true);
    expect(hasCapability(UserRole.MANAGER, 'staff.manage')).toBe(false);
    expect(hasCapability(UserRole.FRONT_DESK, 'staff.manage')).toBe(false);
    expect(hasCapability(UserRole.HOUSEKEEPING, 'staff.manage')).toBe(false);
    expect(hasCapability(UserRole.KITCHEN, 'staff.manage')).toBe(false);
    expect(hasCapability(UserRole.MAINTENANCE, 'staff.manage')).toBe(false);
  });

  it('gives a guest role no staff capability', () => {
    expect(hasCapability(UserRole.GUEST, 'reservation.read')).toBe(false);
    expect(hasCapability(undefined, 'folio.read')).toBe(false);
  });

  it('lets kitchen bump tickets and refuses reservation changes', () => {
    expect(hasCapability(UserRole.KITCHEN, 'kds.bump')).toBe(true);
    expect(hasCapability(UserRole.KITCHEN, 'pos.order')).toBe(false);
    expect(hasCapability(UserRole.MANAGER, 'pos.room_charge')).toBe(true);
    expect(hasCapability(UserRole.KITCHEN, 'reservation.create')).toBe(false);
  });

  it('lets a manager run night audit and refuses front desk purchasing', () => {
    expect(hasCapability(UserRole.MANAGER, 'night_audit.run')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'night_audit.run')).toBe(false);
    expect(hasCapability(UserRole.FRONT_DESK, 'inventory.purchase')).toBe(false);
    expect(hasCapability(UserRole.MANAGER, 'inventory.purchase')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'search.read')).toBe(true);
    expect(hasCapability(UserRole.HOUSEKEEPING, 'search.read')).toBe(false);
    expect(hasCapability(UserRole.OWNER, 'channel.manage')).toBe(true);
    expect(hasCapability(UserRole.MANAGER, 'channel.manage')).toBe(false);
    expect(hasCapability(UserRole.MANAGER, 'site.manage')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'site.manage')).toBe(false);
    expect(hasCapability(UserRole.MANAGER, 'signage.manage')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'signage.manage')).toBe(false);
    expect(hasCapability(UserRole.MANAGER, 'mail.manage')).toBe(true);
    expect(hasCapability(UserRole.FRONT_DESK, 'mail.manage')).toBe(false);
  });

  it('lets a manager read insights and refuses front desk export and property switching', () => {
    expect(hasCapability(UserRole.MANAGER, 'insights.read')).toBe(true);
    expect(hasCapability(UserRole.MANAGER, 'insights.refresh')).toBe(true);
    expect(hasCapability(UserRole.MANAGER, 'insights.export')).toBe(false);
    expect(hasCapability(UserRole.FRONT_DESK, 'insights.read')).toBe(false);
    expect(hasCapability(UserRole.OWNER, 'insights.export')).toBe(true);
    expect(hasCapability(UserRole.OWNER, 'property.switch')).toBe(true);
    expect(hasCapability(UserRole.MANAGER, 'property.switch')).toBe(false);
  });
});

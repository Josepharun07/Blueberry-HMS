import { UserRole } from '../enums/user-role.enum';
import { canReadProperty, canSwitchProperty } from './property-access';

describe('property access', () => {
  it('lets an owner switch properties and read any property', () => {
    expect(canSwitchProperty(UserRole.OWNER)).toBe(true);
    expect(canReadProperty(UserRole.OWNER, 'home', 'other')).toBe(true);
  });

  it('keeps a manager on the session property', () => {
    expect(canSwitchProperty(UserRole.MANAGER)).toBe(false);
    expect(canReadProperty(UserRole.MANAGER, 'home', 'home')).toBe(true);
    expect(canReadProperty(UserRole.MANAGER, 'home', 'other')).toBe(false);
  });
});

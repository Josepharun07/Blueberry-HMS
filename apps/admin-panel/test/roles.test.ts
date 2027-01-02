import { describe, expect, it } from 'vitest';
import { canManage, canManageStaff, canUseDesk, canUseKitchen, canUseRestaurant, canUseRooms, roleAtLeast } from '../src/lib/roles';

describe('roleAtLeast', () => {
  it.each([
    ['OWNER', 'MANAGER', true],
    ['MANAGER', 'MANAGER', true],
    ['FRONT_DESK', 'MANAGER', false],
    ['HOUSEKEEPING', 'FRONT_DESK', false],
    ['HOUSEKEEPING', 'HOUSEKEEPING', true],
    [undefined, 'FRONT_DESK', false],
    ['UNKNOWN', 'GUEST', false],
    ['OWNER', 'NOT_A_ROLE', false],
  ])('%s at least %s is %s', (role, required, allowed) => {
    expect(roleAtLeast(role, required)).toBe(allowed);
  });

  it('matches the desk pages each role can open', () => {
    expect(canUseDesk('FRONT_DESK')).toBe(true);
    expect(canUseDesk('HOUSEKEEPING')).toBe(false);
    expect(canUseRooms('HOUSEKEEPING')).toBe(true);
    expect(canUseRooms('KITCHEN')).toBe(true);
    expect(canUseRooms('GUEST')).toBe(false);
    expect(canManage('MANAGER')).toBe(true);
    expect(canManage('FRONT_DESK')).toBe(false);
    expect(canUseKitchen('KITCHEN')).toBe(true);
    expect(canUseKitchen('MANAGER')).toBe(true);
    expect(canUseKitchen('FRONT_DESK')).toBe(false);
    expect(canUseRestaurant('MANAGER')).toBe(true);
    expect(canUseRestaurant('FRONT_DESK')).toBe(false);
    expect(canUseRestaurant('FRONT_DESK', true)).toBe(true);
    expect(canUseRestaurant('KITCHEN')).toBe(false);
    expect(canManageStaff('SUPER_ADMIN')).toBe(true);
    expect(canManageStaff('OWNER')).toBe(true);
    expect(canManageStaff('MANAGER')).toBe(false);
  });
});

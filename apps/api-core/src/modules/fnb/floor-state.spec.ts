import { canEditDiningTables, canUseRestaurantFloor, floorStatusFor, tableBoxSize } from './floor-state';

describe('restaurant floor state', () => {
  it('maps open and fired checks onto floor colours', () => {
    expect(floorStatusFor(undefined)).toBe('VACANT');
    expect(floorStatusFor('OPEN')).toBe('OCCUPIED');
    expect(floorStatusFor('FIRED')).toBe('FIRED');
    expect(floorStatusFor('CLOSED')).toBe('VACANT');
  });

  it('grows the table box with the fixed seat count', () => {
    expect(tableBoxSize(2).width).toBeLessThan(tableBoxSize(8).width);
    expect(tableBoxSize(4).height).toBeLessThan(tableBoxSize(10).height);
  });

  it('lets staff managers and assigned editors change the floor', () => {
    expect(canEditDiningTables('SUPER_ADMIN', false)).toBe(true);
    expect(canEditDiningTables('OWNER', false)).toBe(true);
    expect(canEditDiningTables('MANAGER', false)).toBe(false);
    expect(canEditDiningTables('MANAGER', true)).toBe(true);
    expect(canUseRestaurantFloor('MANAGER', false)).toBe(true);
    expect(canUseRestaurantFloor('FRONT_DESK', false)).toBe(false);
    expect(canUseRestaurantFloor('FRONT_DESK', true)).toBe(true);
    expect(canUseRestaurantFloor('KITCHEN', false)).toBe(false);
  });
});

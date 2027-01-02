import { OutletOrderStatus } from './fnb-state';

export const FLOOR_STATUSES = ['VACANT', 'OCCUPIED', 'FIRED'] as const;
export type FloorStatus = (typeof FLOOR_STATUSES)[number];

export const DEFAULT_STATUS_COLOURS = {
  VACANT: '#3f9d4a',
  OCCUPIED: '#d4b106',
  FIRED: '#2b7fbf',
} as const;

export type DiningStatusColours = {
  VACANT: string;
  OCCUPIED: string;
  FIRED: string;
};

export const DEFAULT_ZONES = ['Main room', 'Patio', 'Terrace'];

export function floorStatusFor(orderStatus: string | null | undefined): FloorStatus {
  if (orderStatus === OutletOrderStatus.FIRED) return 'FIRED';
  if (orderStatus === OutletOrderStatus.OPEN) return 'OCCUPIED';
  return 'VACANT';
}

export function isHexColour(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

export function tableBoxSize(seats: number): { width: number; height: number } {
  const count = Math.max(1, Math.min(20, Math.floor(seats)));
  return {
    width: 64 + count * 12,
    height: 52 + count * 6,
  };
}

export function canManageStaffRole(role: string | undefined): boolean {
  return role === 'SUPER_ADMIN' || role === 'OWNER';
}

export function canEditDiningTables(role: string | undefined, assigned: boolean | undefined): boolean {
  return canManageStaffRole(role) || assigned === true;
}

export function canUseRestaurantFloor(role: string | undefined, assigned: boolean | undefined): boolean {
  if (assigned === true) return true;
  return role === 'MANAGER' || role === 'OWNER' || role === 'SUPER_ADMIN';
}

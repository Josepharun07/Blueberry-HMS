const RANK: Record<string, number> = {
  SUPER_ADMIN: 100,
  OWNER: 90,
  MANAGER: 70,
  FRONT_DESK: 50,
  HOUSEKEEPING: 30,
  KITCHEN: 30,
  MAINTENANCE: 30,
  GUEST: 10,
};

export function roleAtLeast(role: string | undefined, required: string): boolean {
  return (RANK[role ?? ''] ?? 0) >= (RANK[required] ?? 100);
}

export const canUseDesk = (role: string | undefined) => roleAtLeast(role, 'FRONT_DESK');
export const canUseRooms = (role: string | undefined) => roleAtLeast(role, 'HOUSEKEEPING');
export const canManage = (role: string | undefined) => roleAtLeast(role, 'MANAGER');
export const canUseKitchen = (role: string | undefined) => role === 'KITCHEN' || roleAtLeast(role, 'MANAGER');
export const canManageStaff = (role: string | undefined) => role === 'SUPER_ADMIN' || role === 'OWNER';
export const canUseRestaurant = (role: string | undefined, assigned?: boolean) =>
  canManage(role) || assigned === true;

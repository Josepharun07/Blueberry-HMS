import { UserRole } from '../enums/user-role.enum';

export function canSwitchProperty(role: UserRole | string | undefined): boolean {
  return role === UserRole.OWNER || role === UserRole.SUPER_ADMIN;
}

export function canReadProperty(
  role: UserRole | string | undefined,
  sessionPropertyId: string | undefined,
  targetPropertyId: string,
): boolean {
  if (canSwitchProperty(role)) {
    return true;
  }
  return Boolean(sessionPropertyId) && sessionPropertyId === targetPropertyId;
}

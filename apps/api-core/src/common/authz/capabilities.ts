import { UserRole } from '../enums/user-role.enum';

export const CAPABILITIES = [
  'reservation.read',
  'reservation.create',
  'reservation.check_in',
  'reservation.check_out',
  'folio.read',
  'folio.post',
  'guest.read',
  'guest.write',
  'room.read',
  'room.write',
  'staff.manage',
  'property.manage',
  'notification.read',
  'pos.access',
  'pos.order',
  'pos.room_charge',
  'kds.access',
  'kds.bump',
  'spa.access',
  'spa.book',
  'activity.book',
  'package.attach',
  'report.read',
  'night_audit.run',
  'inventory.read',
  'inventory.purchase',
  'lock.read',
  'lock.manage',
  'search.read',
  'channel.manage',
  'insights.read',
  'insights.refresh',
  'insights.export',
  'property.switch',
  'site.manage',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

const ALL: Capability[] = [...CAPABILITIES];

const ROLE_CAPABILITIES: Record<UserRole, readonly Capability[]> = {
  [UserRole.SUPER_ADMIN]: ALL,
  [UserRole.OWNER]: ALL,
  [UserRole.MANAGER]: [
    'reservation.read',
    'reservation.create',
    'reservation.check_in',
    'reservation.check_out',
    'folio.read',
    'folio.post',
    'guest.read',
    'guest.write',
    'room.read',
    'room.write',
    'notification.read',
    'pos.access',
    'pos.order',
    'pos.room_charge',
    'kds.access',
    'kds.bump',
    'spa.access',
    'spa.book',
    'activity.book',
    'package.attach',
    'report.read',
    'night_audit.run',
    'inventory.read',
    'inventory.purchase',
    'lock.read',
    'lock.manage',
    'search.read',
    'insights.read',
    'insights.refresh',
    'site.manage',
  ],
  [UserRole.FRONT_DESK]: [
    'reservation.read',
    'reservation.create',
    'reservation.check_in',
    'reservation.check_out',
    'folio.read',
    'folio.post',
    'guest.read',
    'guest.write',
    'room.read',
    'notification.read',
    'spa.access',
    'spa.book',
    'activity.book',
    'package.attach',
    'report.read',
    'lock.read',
    'search.read',
  ],
  [UserRole.HOUSEKEEPING]: ['room.read', 'room.write', 'notification.read'],
  [UserRole.KITCHEN]: ['pos.access', 'kds.access', 'kds.bump', 'notification.read'],
  [UserRole.MAINTENANCE]: ['room.read', 'room.write'],
  [UserRole.GUEST]: [],
};

export function capabilitiesFor(role: UserRole): readonly Capability[] {
  return ROLE_CAPABILITIES[role] ?? [];
}

export function hasCapability(role: UserRole | undefined, capability: Capability): boolean {
  if (!role) {
    return false;
  }
  return capabilitiesFor(role).includes(capability);
}

export function assertCapability(role: UserRole | undefined, capability: Capability): void {
  if (!hasCapability(role, capability)) {
    const error = new Error(`Missing capability ${capability}`);
    error.name = 'CapabilityDenied';
    throw error;
  }
}

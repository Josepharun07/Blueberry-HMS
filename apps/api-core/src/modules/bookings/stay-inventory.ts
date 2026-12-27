import { BookingStatus } from './entities/booking.entity';

/** Website requests hold a room until the desk confirms or the hold expires. */
export const PUBLIC_HOLD_HOURS = 24;

const CLOSED_FOR_SALE: readonly BookingStatus[] = [
  BookingStatus.CANCELLED,
  BookingStatus.NO_SHOW,
  BookingStatus.CHECKED_OUT,
];

export function publicHoldExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + PUBLIC_HOLD_HOURS * 60 * 60 * 1000);
}

export function stayOccupiesInventory(
  stay: { status: BookingStatus; holdExpiresAt?: Date | string | null },
  now: Date = new Date(),
): boolean {
  if (CLOSED_FOR_SALE.includes(stay.status)) {
    return false;
  }
  if (stay.status !== BookingStatus.PENDING) {
    return true;
  }
  if (!stay.holdExpiresAt) {
    return true;
  }
  const expires = stay.holdExpiresAt instanceof Date ? stay.holdExpiresAt : new Date(stay.holdExpiresAt);
  return expires.getTime() > now.getTime();
}

export function occupyingStaySql(alias = 'booking'): string {
  return `${alias}.status NOT IN ('CANCELLED', 'NO_SHOW', 'CHECKED_OUT')
    AND NOT (
      ${alias}.status = 'PENDING'
      AND ${alias}.hold_expires_at IS NOT NULL
      AND ${alias}.hold_expires_at <= NOW()
    )`;
}

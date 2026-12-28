import { BookingStatus } from './entities/booking.entity';
import { occupyingStaySql, publicHoldExpiresAt, stayOccupiesInventory } from './stay-inventory';

describe('stay inventory occupancy', () => {
  const now = new Date('2026-12-27T10:00:00.000Z');

  it('keeps confirmed and live pending holds on the room', () => {
    expect(stayOccupiesInventory({ status: BookingStatus.CONFIRMED }, now)).toBe(true);
    expect(stayOccupiesInventory({ status: BookingStatus.CHECKED_IN }, now)).toBe(true);
    expect(
      stayOccupiesInventory(
        { status: BookingStatus.PENDING, holdExpiresAt: '2026-12-28T10:00:00.000Z' },
        now,
      ),
    ).toBe(true);
    expect(stayOccupiesInventory({ status: BookingStatus.PENDING, holdExpiresAt: null }, now)).toBe(true);
  });

  it('releases cancelled, departed, and expired website holds', () => {
    expect(stayOccupiesInventory({ status: BookingStatus.CANCELLED }, now)).toBe(false);
    expect(stayOccupiesInventory({ status: BookingStatus.NO_SHOW }, now)).toBe(false);
    expect(stayOccupiesInventory({ status: BookingStatus.CHECKED_OUT }, now)).toBe(false);
    expect(
      stayOccupiesInventory(
        { status: BookingStatus.PENDING, holdExpiresAt: '2026-12-27T09:00:00.000Z' },
        now,
      ),
    ).toBe(false);
  });

  it('releases a hold at the exact expiry instant and accepts a Date value', () => {
    expect(stayOccupiesInventory({ status: BookingStatus.PENDING, holdExpiresAt: now }, now)).toBe(false);
    expect(stayOccupiesInventory({ status: BookingStatus.PENDING, holdExpiresAt: new Date('2026-12-27T10:00:00.001Z') }, now)).toBe(true);
  });

  it('sets a one-day public hold and names the occupancy predicate', () => {
    expect(publicHoldExpiresAt(now).toISOString()).toBe('2026-12-28T10:00:00.000Z');
    expect(occupyingStaySql('booking')).toContain('hold_expires_at');
    expect(occupyingStaySql('booking')).toContain("NOT IN ('CANCELLED', 'NO_SHOW', 'CHECKED_OUT')");
  });
});

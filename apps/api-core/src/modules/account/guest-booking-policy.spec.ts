import { BookingStatus } from '../bookings/entities/booking.entity';
import { guestBookingActions, type PolicyBooking } from './guest-booking-policy';

const now = new Date('2027-01-01T00:00:00Z');
const base: PolicyBooking = {
  status: BookingStatus.PENDING,
  holdExpiresAt: new Date('2027-01-02T00:00:00Z'),
  paidAmount: '0.00',
  discountAmount: '0.00',
  checkInDate: '2027-01-10',
};

describe('guestBookingActions', () => {
  it('lets a guest change or cancel a pending request', () => {
    expect(guestBookingActions(base, '2027-01-01', now)).toEqual({
      canEditRequests: true, canChangeStay: true, canCancel: true, holdExpired: false,
    });
  });

  it('keeps confirmed dates with the stay desk', () => {
    const actions = guestBookingActions({ ...base, status: BookingStatus.CONFIRMED, holdExpiresAt: null }, '2027-01-01', now);
    expect(actions.canChangeStay).toBe(false);
    expect(actions.canEditRequests).toBe(true);
    expect(actions.canCancel).toBe(true);
  });

  it('blocks online cancellation once money was received', () => {
    expect(guestBookingActions({ ...base, paidAmount: '100.00' }, '2027-01-01', now).canCancel).toBe(false);
  });

  it('closes expired holds and finished stays', () => {
    expect(guestBookingActions({ ...base, holdExpiresAt: new Date('2026-12-31T00:00:00Z') }, '2027-01-01', now))
      .toMatchObject({ holdExpired: true, canEditRequests: false, canCancel: false });
    expect(guestBookingActions({ ...base, status: BookingStatus.CHECKED_IN }, '2027-01-01', now).canEditRequests).toBe(false);
  });
});

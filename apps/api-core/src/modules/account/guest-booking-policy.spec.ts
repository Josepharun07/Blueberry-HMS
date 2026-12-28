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

  it('treats a hold that expires at the current instant as expired', () => {
    expect(guestBookingActions({ ...base, holdExpiresAt: now }, '2027-01-01', now).holdExpired).toBe(true);
  });

  it('keeps a pending hold with no expiry open', () => {
    expect(guestBookingActions({ ...base, holdExpiresAt: null }, '2027-01-01', now)).toMatchObject({
      holdExpired: false, canEditRequests: true, canCancel: true,
    });
  });

  it('allows changes on the check-in day and blocks a past check-in', () => {
    expect(guestBookingActions(base, '2027-01-10', now).canCancel).toBe(true);
    expect(guestBookingActions(base, '2027-01-11', now)).toMatchObject({ canEditRequests: false, canCancel: false, canChangeStay: false });
  });

  it('blocks an online date change when a discount was applied', () => {
    const actions = guestBookingActions({ ...base, discountAmount: '250.00' }, '2027-01-01', now);
    expect(actions.canChangeStay).toBe(false);
    expect(actions.canCancel).toBe(true);
  });

  it('blocks cancellation after any payment, including a confirmed paid stay', () => {
    expect(guestBookingActions({ ...base, status: BookingStatus.CONFIRMED, paidAmount: '1.00', holdExpiresAt: null }, '2027-01-01', now).canCancel).toBe(false);
  });

  it.each([BookingStatus.CHECKED_OUT, BookingStatus.CANCELLED, BookingStatus.NO_SHOW])('closes a %s stay', (status) => {
    expect(guestBookingActions({ ...base, status, holdExpiresAt: null }, '2027-01-01', now)).toMatchObject({
      canEditRequests: false, canChangeStay: false, canCancel: false, holdExpired: false,
    });
  });

  it('reads a hold expiry stored as a string', () => {
    expect(guestBookingActions({ ...base, holdExpiresAt: '2026-12-31T00:00:00Z' }, '2027-01-01', now).holdExpired).toBe(true);
  });
});

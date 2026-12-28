import { BookingStatus } from '../bookings/entities/booking.entity';
import { stayOccupiesInventory } from '../bookings/stay-inventory';

export interface PolicyBooking {
  status: BookingStatus;
  holdExpiresAt: Date | string | null;
  paidAmount: string;
  discountAmount: string;
  checkInDate: string;
}

export interface GuestBookingActions {
  canEditRequests: boolean;
  canChangeStay: boolean;
  canCancel: boolean;
  holdExpired: boolean;
}

export const MAX_OPEN_REQUESTS = 3;

/** What a signed-in guest may do with their own stay. */
export function guestBookingActions(booking: PolicyBooking, today: string, now = new Date()): GuestBookingActions {
  const holdExpired = booking.status === BookingStatus.PENDING && !stayOccupiesInventory(booking, now);
  const upcoming =
    (booking.status === BookingStatus.PENDING || booking.status === BookingStatus.CONFIRMED)
    && !holdExpired
    && booking.checkInDate >= today;
  const unpaid = Number(booking.paidAmount) === 0;
  return {
    canEditRequests: upcoming,
    canChangeStay: upcoming && booking.status === BookingStatus.PENDING && unpaid && Number(booking.discountAmount) === 0,
    canCancel: upcoming && unpaid,
    holdExpired,
  };
}

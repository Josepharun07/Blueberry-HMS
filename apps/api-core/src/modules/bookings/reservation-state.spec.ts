import { BookingStatus } from './entities/booking.entity';
import { assertTransition, canTransition } from './reservation-state';

describe('reservation state machine', () => {
  it('allows the stay desk path', () => {
    expect(canTransition(BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN)).toBe(true);
    expect(canTransition(BookingStatus.CHECKED_IN, BookingStatus.CHECKED_OUT)).toBe(true);
  });

  it('rejects checkout before check-in and edits after close', () => {
    expect(canTransition(BookingStatus.CONFIRMED, BookingStatus.CHECKED_OUT)).toBe(false);
    expect(canTransition(BookingStatus.CHECKED_OUT, BookingStatus.CANCELLED)).toBe(false);
    expect(canTransition(BookingStatus.CANCELLED, BookingStatus.CONFIRMED)).toBe(false);
    expect(() => assertTransition(BookingStatus.NO_SHOW, BookingStatus.CHECKED_IN)).toThrow(
      /Cannot move/,
    );
  });
});

import { appointmentEnd, canBookSeats, rangesOverlap, remainingSeats } from './wellness-capacity';

describe('wellness capacity', () => {
  it('treats touching appointments as free and overlapping ones as busy', () => {
    const start = new Date('2026-12-24T04:00:00.000Z');
    const end = new Date('2026-12-24T05:00:00.000Z');
    expect(rangesOverlap(start, end, end, new Date('2026-12-24T06:00:00.000Z'))).toBe(false);
    expect(rangesOverlap(start, end, new Date('2026-12-24T04:30:00.000Z'), new Date('2026-12-24T05:30:00.000Z'))).toBe(true);
  });

  it('ends an appointment after the service duration', () => {
    const start = new Date('2026-12-24T04:00:00.000Z');
    expect(appointmentEnd(start, 60).toISOString()).toBe('2026-12-24T05:00:00.000Z');
  });

  it('refuses more seats than remain', () => {
    expect(remainingSeats(8, 6)).toBe(2);
    expect(canBookSeats(8, 6, 2)).toBe(true);
    expect(canBookSeats(8, 6, 3)).toBe(false);
  });
});

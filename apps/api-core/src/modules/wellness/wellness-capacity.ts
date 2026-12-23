export function rangesOverlap(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
  return startA < endB && startB < endA;
}

export function appointmentEnd(startsAt: Date, durationMinutes: number): Date {
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
    throw new Error('Duration must be from 15 to 240 minutes');
  }
  return new Date(startsAt.getTime() + durationMinutes * 60_000);
}

export function remainingSeats(capacity: number, bookedSeats: number): number {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error('Capacity must be a positive integer');
  }
  if (!Number.isInteger(bookedSeats) || bookedSeats < 0) {
    throw new Error('Booked seats must be a non-negative integer');
  }
  return Math.max(0, capacity - bookedSeats);
}

export function canBookSeats(capacity: number, bookedSeats: number, requested: number): boolean {
  if (!Number.isInteger(requested) || requested < 1) {
    return false;
  }
  return remainingSeats(capacity, bookedSeats) >= requested;
}

export function occupancyRate(occupiedRooms: number, sellableRooms: number): number | null {
  if (sellableRooms <= 0) {
    return null;
  }
  return occupiedRooms / sellableRooms;
}

export function adrPaise(roomRevenuePaise: number, occupiedRooms: number): number | null {
  if (occupiedRooms <= 0) {
    return null;
  }
  return Math.round(roomRevenuePaise / occupiedRooms);
}

export function revparPaise(roomRevenuePaise: number, sellableRooms: number): number | null {
  if (sellableRooms <= 0) {
    return null;
  }
  return Math.round(roomRevenuePaise / sellableRooms);
}

export function toPaise(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.trunc(parsed);
}

export function allocateStayPaise(totalPaise: number, nights: number, nightIndex: number): number {
  const count = Math.max(nights, 1);
  const base = Math.trunc(totalPaise / count);
  if (nightIndex === count - 1) {
    return totalPaise - base * (count - 1);
  }
  return base;
}

export function csvCell(value: string | number | null): string {
  const text = value == null ? '' : String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export type FloorStatus = 'VACANT' | 'OCCUPIED' | 'FIRED';

export interface FloorTable {
  id: string;
  label: string;
  seats: number;
  zone: string;
  posX: number;
  posY: number;
  combinedGroupId: string | null;
  combinedLabels: string[];
  combinedSeats: number;
  status: FloorStatus;
  orderId: string | null;
  orderStatus: string | null;
}

export interface FloorPayload {
  canEdit: boolean;
  canAssignEditors: boolean;
  zones: string[];
  statusColours: Record<FloorStatus, string>;
  tables: FloorTable[];
}

export const STATUS_LABEL: Record<FloorStatus, string> = {
  VACANT: 'Vacant',
  OCCUPIED: 'Occupied',
  FIRED: 'In kitchen',
};

export interface FloorDesk {
  key: string;
  members: FloorTable[];
  primary: FloorTable;
  label: string;
  seatParts: number[];
  seats: number;
  posX: number;
  posY: number;
  status: FloorStatus;
}

export function tableBoxSize(seats: number): { width: number; height: number } {
  const count = Math.max(1, Math.min(40, Math.floor(seats)));
  return {
    width: 92 + count * 16,
    height: 68 + Math.ceil(count / 4) * 8,
  };
}

export function chairMarks(seats: number): Array<{ side: 'top' | 'right' | 'bottom' | 'left'; along: number }> {
  const count = Math.max(1, Math.min(40, Math.floor(seats)));
  const sides: Array<'top' | 'right' | 'bottom' | 'left'> = ['top', 'right', 'bottom', 'left'];
  return Array.from({ length: count }, (_, index) => {
    const side = sides[index % 4];
    const onSide = Math.floor(index / 4);
    const onThisSide = Math.ceil((count - (index % 4)) / 4);
    return { side, along: (onSide + 1) / (onThisSide + 1) };
  });
}

export function floorDesks(tables: FloorTable[]): FloorDesk[] {
  const seen = new Set<string>();
  const desks: FloorDesk[] = [];
  for (const table of tables) {
    if (table.combinedGroupId) {
      if (seen.has(table.combinedGroupId)) continue;
      seen.add(table.combinedGroupId);
      const members = tables
        .filter((item) => item.combinedGroupId === table.combinedGroupId)
        .sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true }));
      const primary = members[0];
      desks.push({
        key: table.combinedGroupId,
        members,
        primary,
        label: members.map((item) => item.label).join(' + '),
        seatParts: members.map((item) => item.seats),
        seats: members.reduce((sum, item) => sum + item.seats, 0),
        posX: Math.min(...members.map((item) => item.posX)),
        posY: Math.min(...members.map((item) => item.posY)),
        status: primary.status,
      });
      continue;
    }
    desks.push({
      key: table.id,
      members: [table],
      primary: table,
      label: table.label,
      seatParts: [table.seats],
      seats: table.seats,
      posX: table.posX,
      posY: table.posY,
      status: table.status,
    });
  }
  return desks;
}

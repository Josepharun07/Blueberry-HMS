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

export function tableBoxSize(seats: number): { width: number; height: number } {
  const count = Math.max(1, Math.min(20, Math.floor(seats)));
  return {
    width: 64 + count * 12,
    height: 52 + count * 6,
  };
}

export function chairMarks(seats: number, width: number, height: number): Array<{ x: number; y: number }> {
  const count = Math.max(1, Math.min(20, Math.floor(seats)));
  const marks: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    marks.push({
      x: width / 2 + Math.cos(angle) * (width / 2 + 10),
      y: height / 2 + Math.sin(angle) * (height / 2 + 10),
    });
  }
  return marks;
}

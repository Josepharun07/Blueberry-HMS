export enum NightAuditStatus {
  PENDING_EXCEPTIONS = 'PENDING_EXCEPTIONS',
  CLOSED = 'CLOSED',
}

export interface NightAuditException {
  code: 'DEPARTURE_STILL_IN_HOUSE' | 'OPEN_OUTLET_ORDER';
  message: string;
  refId: string;
}

export function canCloseNightAudit(exceptions: readonly NightAuditException[]): boolean {
  return exceptions.length === 0;
}

export function nextBusinessDate(businessDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate)) {
    throw new Error('Business date must be YYYY-MM-DD');
  }
  const next = new Date(`${businessDate}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

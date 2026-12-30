const TONES: Record<string, string> = {
  CONFIRMED: 'tone-info',
  CHECKED_IN: 'tone-ok',
  CHECKED_OUT: 'tone-neutral',
  CANCELLED: 'tone-danger',
  NO_SHOW: 'tone-danger',
  PAID: 'tone-ok',
  PARTIAL: 'tone-warn',
  PENDING: 'tone-danger',
};

const LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmed',
  CHECKED_IN: 'In house',
  CHECKED_OUT: 'Checked out',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
  PAID: 'Paid',
  PARTIAL: 'Part paid',
  PENDING: 'Unpaid',
};

export function StatusChip({ value, label }: Readonly<{ value: string; label?: string }>) {
  return (
    <span className={`status-chip ${TONES[value] ?? 'tone-neutral'}`}>
      {label ?? LABELS[value] ?? value}
    </span>
  );
}

export function bookingStatusLabel(status: string): string | undefined {
  return status === 'PENDING' ? 'Request' : undefined;
}

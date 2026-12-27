const TONES: Record<string, string> = {
  CONFIRMED: 'bg-[#e7eef3] text-[#1f4d6b]',
  CHECKED_IN: 'bg-[#e5f4ec] text-[#1d6a49]',
  CHECKED_OUT: 'bg-[#eeeae3] text-[#4d5968]',
  CANCELLED: 'bg-[#f8e8e8] text-[#8f2d2d]',
  NO_SHOW: 'bg-[#f8e8e8] text-[#8f2d2d]',
  PAID: 'bg-[#e5f4ec] text-[#1d6a49]',
  PARTIAL: 'bg-[#f8efd8] text-[#8a5a12]',
  PENDING: 'bg-[#f8e8e8] text-[#8f2d2d]',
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
    <span className={`status-chip ${TONES[value] ?? 'bg-[#eeeae3] text-[#4d5968]'}`}>
      {label ?? LABELS[value] ?? value}
    </span>
  );
}

export function bookingStatusLabel(status: string): string | undefined {
  return status === 'PENDING' ? 'Request' : undefined;
}

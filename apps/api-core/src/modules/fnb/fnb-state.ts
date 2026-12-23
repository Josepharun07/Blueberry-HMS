export enum OutletOrderStatus {
  OPEN = 'OPEN',
  FIRED = 'FIRED',
  CLOSED = 'CLOSED',
}

export enum KitchenTicketStatus {
  QUEUED = 'QUEUED',
  PREP = 'PREP',
  READY = 'READY',
  COMPLETED = 'COMPLETED',
}

const NEXT_TICKET: Record<KitchenTicketStatus, KitchenTicketStatus | null> = {
  [KitchenTicketStatus.QUEUED]: KitchenTicketStatus.PREP,
  [KitchenTicketStatus.PREP]: KitchenTicketStatus.READY,
  [KitchenTicketStatus.READY]: KitchenTicketStatus.COMPLETED,
  [KitchenTicketStatus.COMPLETED]: null,
};

export function nextTicketStatus(status: KitchenTicketStatus): KitchenTicketStatus {
  const next = NEXT_TICKET[status];
  if (!next) {
    throw new Error('Ticket is already complete');
  }
  return next;
}

export function ticketAgeSeconds(firedAt: Date, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - firedAt.getTime()) / 1000));
}

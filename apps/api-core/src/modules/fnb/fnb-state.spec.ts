import { KitchenTicketStatus, nextTicketStatus, ticketAgeSeconds } from './fnb-state';

describe('kitchen ticket flow', () => {
  it('moves a ticket from the queue through expo', () => {
    expect(nextTicketStatus(KitchenTicketStatus.QUEUED)).toBe(KitchenTicketStatus.PREP);
    expect(nextTicketStatus(KitchenTicketStatus.PREP)).toBe(KitchenTicketStatus.READY);
    expect(nextTicketStatus(KitchenTicketStatus.READY)).toBe(KitchenTicketStatus.COMPLETED);
  });

  it('refuses to bump a completed ticket', () => {
    expect(() => nextTicketStatus(KitchenTicketStatus.COMPLETED)).toThrow('Ticket is already complete');
  });

  it('reports ticket age in whole seconds', () => {
    const firedAt = new Date('2026-12-23T04:00:00.000Z');
    const now = new Date('2026-12-23T04:02:05.000Z');
    expect(ticketAgeSeconds(firedAt, now)).toBe(125);
  });
});

import { canCloseNightAudit, nextBusinessDate } from './night-audit-state';

describe('night audit close rules', () => {
  it('closes only when the exception list is empty', () => {
    expect(canCloseNightAudit([])).toBe(true);
    expect(canCloseNightAudit([
      { code: 'OPEN_OUTLET_ORDER', message: 'A check is still open', refId: 'order-1' },
    ])).toBe(false);
  });

  it('rolls the business date forward by one calendar day', () => {
    expect(nextBusinessDate('2026-12-31')).toBe('2027-01-01');
  });
});

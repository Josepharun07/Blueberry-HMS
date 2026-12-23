import { adrPaise, allocateStayPaise, csvCell, occupancyRate, revparPaise, toPaise } from './insights-metrics';

describe('insights metrics', () => {
  it('computes occupancy, ADR, and RevPAR from room nights and revenue', () => {
    expect(occupancyRate(3, 6)).toBe(0.5);
    expect(adrPaise(900_000, 3)).toBe(300_000);
    expect(revparPaise(900_000, 6)).toBe(150_000);
  });

  it('returns null when the denominator is zero', () => {
    expect(occupancyRate(1, 0)).toBeNull();
    expect(adrPaise(100, 0)).toBeNull();
    expect(revparPaise(100, 0)).toBeNull();
  });

  it('spreads a stay charge across nights and keeps the remainder on the last night', () => {
    expect(allocateStayPaise(1000, 3, 0)).toBe(333);
    expect(allocateStayPaise(1000, 3, 2)).toBe(334);
    expect(allocateStayPaise(500, 0, 0)).toBe(500);
  });

  it('truncates warehouse paise and quotes CSV cells', () => {
    expect(toPaise('1200')).toBe(1200);
    expect(toPaise('nope')).toBe(0);
    expect(csvCell('Hills, Munnar')).toBe('"Hills, Munnar"');
    expect(csvCell(12)).toBe('12');
  });
});

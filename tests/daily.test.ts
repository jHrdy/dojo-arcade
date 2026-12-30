import { describe, expect, it } from 'vitest';
import { createDailyRng, getDailyNumber, getLocalDateKey } from '../src/core/daily';

describe('daily deterministic utilities', () => {
  it('formats local date keys as YYYY-MM-DD', () => {
    const d = new Date(2026, 11, 30, 15, 30, 0);
    expect(getLocalDateKey(d)).toBe('2026-12-30');
  });

  it('computes monotonically increasing daily numbers', () => {
    expect(getDailyNumber('2026-01-01', '2026-01-01')).toBe(1);
    expect(getDailyNumber('2026-01-02', '2026-01-01')).toBe(2);
    expect(getDailyNumber('2026-12-30', '2026-01-01')).toBe(364);
  });

  it('produces identical sequence for same gameId and dateKey', () => {
    const a = createDailyRng('ronin-burger', '2026-12-30');
    const b = createDailyRng('ronin-burger', '2026-12-30');
    const seqA = Array.from({ length: 12 }, () => a.int(1, 1000));
    const seqB = Array.from({ length: 12 }, () => b.int(1, 1000));
    expect(seqA).toEqual(seqB);
  });

  it('produces distinct sequences for different games or dates', () => {
    const a = createDailyRng('ronin-burger', '2026-12-30');
    const b = createDailyRng('beach-dojo', '2026-12-30');
    const c = createDailyRng('ronin-burger', '2026-12-31');
    expect(a.int(1, 1_000_000)).not.toBe(b.int(1, 1_000_000));
    expect(a.int(1, 1_000_000)).not.toBe(c.int(1, 1_000_000));
  });
});

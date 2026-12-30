import { describe, expect, it } from 'vitest';
import { createDailyRng } from '../src/core/daily';
import {
  evaluatePizzaDelivery,
  generateDailyVespaLevel
} from '../src/games/vespa-pizza/logic';

describe('vespa-pizza logic', () => {
  it('awards perfect, standard, and miss based on horizontal distance', () => {
    expect(evaluatePizzaDelivery(200, 210)).toEqual({ hit: true, perfect: true, points: 250 });
    expect(evaluatePizzaDelivery(200, 240)).toEqual({ hit: true, perfect: false, points: 150 });
    expect(evaluatePizzaDelivery(200, 290)).toEqual({ hit: false, perfect: false, points: 0 });
  });

  it('generates deterministic daily Vespa level', () => {
    const a = generateDailyVespaLevel(createDailyRng('vespa-pizza', '2026-12-30'));
    const b = generateDailyVespaLevel(createDailyRng('vespa-pizza', '2026-12-30'));
    expect(a).toEqual(b);
  });
});

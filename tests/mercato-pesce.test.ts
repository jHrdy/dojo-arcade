import { describe, expect, it } from 'vitest';
import {
  evaluateBasketCatch,
  type MarketOrder
} from '../src/games/mercato-pesce/logic';

describe('mercato-pesce logic', () => {
  it('matches ordered fish, triggers completion tip, and handles golden tuna wildcard', () => {
    const order: MarketOrder = {
      buyer: { cs: 'Nonna', en: 'Nonna' },
      items: [
        { kind: 'tuna', filled: false },
        { kind: 'shrimp', filled: false }
      ]
    };

    const r1 = evaluateBasketCatch('tuna', order);
    expect(r1).toEqual({ type: 'order_match', eur: 20, orderCompleted: false });

    const r2 = evaluateBasketCatch('golden_tuna', order);
    expect(r2).toEqual({ type: 'order_match', eur: 45, orderCompleted: true });
  });

  it('triggers octopus ink when octopus is not in order and hazard on boot/urchin', () => {
    const order: MarketOrder = {
      buyer: { cs: 'Chef', en: 'Chef' },
      items: [{ kind: 'sardine', filled: false }]
    };

    expect(evaluateBasketCatch('octopus', order)).toEqual({ type: 'octopus_ink' });
    expect(evaluateBasketCatch('boot', order)).toEqual({ type: 'hazard' });
    expect(evaluateBasketCatch('urchin', order)).toEqual({ type: 'hazard' });
  });
});

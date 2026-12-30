import { describe, expect, it } from 'vitest';
import {
  FRAME_DATA,
  createFighter,
  resolveAttackInteraction,
  setFighterState
} from '../src/games/one-hit-dojo/logic';

describe('1-hit-dojo frame-data combat triangle', () => {
  it('light attack interrupts heavy startup for KO', () => {
    const p = createFighter('player', 300, 1, 'ronin', '#fff', '#f00');
    const e = createFighter('enemy', 380, -1, 'muaythai', '#fff', '#f00');

    setFighterState(p, 'LIGHT_ACTIVE', FRAME_DATA.LIGHT_ACTIVE);
    setFighterState(e, 'HEAVY_STARTUP', FRAME_DATA.HEAVY_STARTUP);

    const res = resolveAttackInteraction(p, e);
    expect(res).toBe('ko');
    expect(e.state).toBe('DEAD');
  });

  it('heavy attack breaks held block and stuns defender', () => {
    const p = createFighter('player', 300, 1, 'ronin', '#fff', '#f00');
    const e = createFighter('enemy', 400, -1, 'judoka', '#fff', '#f00');

    setFighterState(p, 'HEAVY_ACTIVE', FRAME_DATA.HEAVY_ACTIVE);
    setFighterState(e, 'BLOCK', 10);

    const res = resolveAttackInteraction(p, e);
    expect(res).toBe('guard_break');
    expect(e.state).toBe('STUNNED');
  });

  it('parry window reflects heavy attack and stuns attacker', () => {
    const p = createFighter('player', 300, 1, 'ronin', '#fff', '#f00');
    const e = createFighter('enemy', 395, -1, 'shadow', '#fff', '#f00');

    setFighterState(p, 'HEAVY_ACTIVE', FRAME_DATA.HEAVY_ACTIVE);
    setFighterState(e, 'PARRY_WINDOW', FRAME_DATA.PARRY_WINDOW);

    const res = resolveAttackInteraction(p, e);
    expect(res).toBe('parried');
    expect(p.state).toBe('STUNNED');
  });

  it('respects i-frames during dash', () => {
    const p = createFighter('player', 300, 1, 'ronin', '#fff', '#f00');
    const e = createFighter('enemy', 360, -1, 'boxer', '#fff', '#f00');
    setFighterState(p, 'LIGHT_ACTIVE', FRAME_DATA.LIGHT_ACTIVE);
    setFighterState(e, 'DASH', FRAME_DATA.DASH_FRAMES);
    e.iFrames = 5;

    expect(resolveAttackInteraction(p, e)).toBe('none');
  });
});

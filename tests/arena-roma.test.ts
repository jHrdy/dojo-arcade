import { describe, expect, it } from 'vitest';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_RX,
  ARENA_RY,
  clampToArena,
  isPointInSlashArc
} from '../src/games/arena-roma/logic';

describe('arena-roma logic', () => {
  it('clamps positions outside Colosseum ellipse cleanly back inside', () => {
    const inside = clampToArena(ARENA_CX + 50, ARENA_CY + 20, 20);
    expect(inside).toEqual({ x: ARENA_CX + 50, y: ARENA_CY + 20 });

    const outside = clampToArena(ARENA_CX + 900, ARENA_CY, 20);
    expect(outside.x).toBeCloseTo(ARENA_CX + ARENA_RX - 20, 3);
    expect(outside.y).toBeCloseTo(ARENA_CY, 3);
    expect(ARENA_RY).toBeGreaterThan(100);
  });

  it('detects enemies within gladius slash arc and rejects enemies behind', () => {
    expect(isPointInSlashArc(100, 100, 0, 150, 110, 75)).toBe(true);
    expect(isPointInSlashArc(100, 100, 0, 50, 100, 75)).toBe(false);
    expect(isPointInSlashArc(100, 100, 0, 200, 100, 75)).toBe(false);
  });
});

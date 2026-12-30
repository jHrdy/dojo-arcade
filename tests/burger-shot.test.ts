import { describe, expect, it } from 'vitest';
import {
  BURGER_GRAVITY,
  MAX_CHARGE_SEC,
  MAX_THROW_SPEED,
  MIN_THROW_SPEED,
  computeChickenSpread,
  computeThrowSpeed,
  createBurgerProjectile,
  resolveProjectileClashes,
  splitChickenBurger
} from '../src/games/burger-shot/logic';

describe('burger-shot physics & rules', () => {
  it('caps throw speed at MAX_THROW_SPEED regardless of hold duration', () => {
    expect(computeThrowSpeed(0)).toBe(MIN_THROW_SPEED);
    expect(computeThrowSpeed(MAX_CHARGE_SEC)).toBe(MAX_THROW_SPEED);
    expect(computeThrowSpeed(MAX_CHARGE_SEC * 10)).toBe(MAX_THROW_SPEED);
  });

  it('splits chicken burger wider when shot higher', () => {
    const lowSpread = computeChickenSpread(400, 340); // 60px altitude
    const highSpread = computeChickenSpread(400, 120); // 280px altitude
    expect(highSpread).toBeGreaterThan(lowSpread);

    let id = 10;
    const chicken = createBurgerProjectile(1, 'player', 'chicken', 300, 150, 220, 0);
    chicken.launchY = 400;
    chicken.minY = 140;
    const pieces = splitChickenBurger(chicken, () => id++);
    expect(pieces).toHaveLength(3);
    expect(pieces.every((p) => p.kind === 'chicken_piece')).toBe(true);
    expect(pieces.map((p) => p.pieceType)).toEqual(['bun', 'strip', 'lettuce']);
    expect(pieces[2]!.vx).toBeGreaterThan(pieces[1]!.vx);
    expect(pieces[0]!.vx).toBeLessThan(pieces[1]!.vx);
  });

  it('neutralizes colliding opposing projectiles in mid-air', () => {
    const p1 = createBurgerProjectile(1, 'player', 'beef', 400, 220, 300, -50);
    const p2 = createBurgerProjectile(2, 'bot', 'beef', 415, 225, -300, -50);
    const p3 = createBurgerProjectile(3, 'player', 'chicken', 100, 300, 200, -100);

    const res = resolveProjectileClashes([p1, p2, p3]);
    expect(res.clashes).toHaveLength(1);
    expect(res.remaining.map((p) => p.id)).toEqual([3]);
  });

  it('does not neutralize projectiles from the same owner', () => {
    const p1 = createBurgerProjectile(1, 'player', 'beef', 400, 220, 300, -50);
    const p2 = createBurgerProjectile(2, 'player', 'chicken', 405, 220, 300, -50);

    const res = resolveProjectileClashes([p1, p2]);
    expect(res.clashes).toHaveLength(0);
    expect(res.remaining).toHaveLength(2);
  });

  it('lands high-angle full-charge lobs cleanly inside the 960px arena', () => {
    const angle = (-70 * Math.PI) / 180;
    const speed = computeThrowSpeed(MAX_CHARGE_SEC);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const flightTime = (-2 * vy) / BURGER_GRAVITY;
    const landX = 180 + vx * flightTime;
    expect(landX).toBeGreaterThan(500);
    expect(landX).toBeLessThan(940);
  });
});

import { describe, expect, it } from 'vitest';
import {
  BALL_RADIUS,
  BEACH_FIGHTERS,
  GROUND_Y,
  MAX_BALL_SPEED,
  NET_X,
  resolvePlayerBallCollision,
  stepBallPhysics,
  type BallState,
  type BeachPlayer
} from '../src/games/beach-dojo/physics';

describe('beach-dojo volleyball physics', () => {
  it('slides ball off net cap instead of perching on top', () => {
    const ball: BallState = {
      x: NET_X + 0.5,
      y: GROUND_Y - 145 - BALL_RADIUS + 2,
      vx: 0,
      vy: 40,
      spin: 0,
      isSmashed: false,
      kiType: null,
      glitchUsed: false,
      lastTouchSide: null,
      touchesLeft: 0,
      touchesRight: 0
    };

    stepBallPhysics(ball, 1 / 60, { gravity: 900, windAccel: 0, netHeight: 145 });
    expect(Math.abs(ball.vx)).toBeGreaterThan(20);
  });

  it('clamps extreme ball speeds and detects ground point', () => {
    const ball: BallState = {
      x: 200,
      y: GROUND_Y - BALL_RADIUS + 5,
      vx: 2000,
      vy: 2000,
      spin: 0,
      isSmashed: false,
      kiType: null,
      glitchUsed: false,
      lastTouchSide: null,
      touchesLeft: 0,
      touchesRight: 0
    };

    const ev = stepBallPhysics(ball, 1 / 60, { gravity: 900, windAccel: 0, netHeight: 145 });
    expect(Math.hypot(ball.vx, ball.vy)).toBeLessThanOrEqual(MAX_BALL_SPEED + 25);
    expect(ev).toEqual({ type: 'ground', side: 'left' });
  });

  it('enforces 3-touch limit per side', () => {
    const player: BeachPlayer = {
      side: 'left',
      profile: BEACH_FIGHTERS.samurai,
      x: 200,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      grounded: true,
      ki: 0,
      dashFrames: 0,
      dashCooldown: 0,
      parryFrames: 0,
      smashCooldown: 0
    };

    const ball: BallState = {
      x: 200,
      y: GROUND_Y - 35,
      vx: 0,
      vy: 100,
      spin: 0,
      isSmashed: false,
      kiType: null,
      glitchUsed: false,
      lastTouchSide: 'left',
      touchesLeft: 3,
      touchesRight: 0
    };

    const res = resolvePlayerBallCollision(player, ball, false);
    expect(res).toBe('foul_3touches');
  });
});

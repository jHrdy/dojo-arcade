import { LOGICAL_WIDTH } from '../../core/canvas';

export const GROUND_Y = 472;
export const NET_X = LOGICAL_WIDTH / 2;
export const NET_HALF_W = 7;
export const BALL_RADIUS = 17;
export const PLAYER_RADIUS = 30;
export const MAX_BALL_SPEED = 960;

export type FighterClassId = 'samurai' | 'muaythai' | 'judoka' | 'cyberbot';

export interface FighterProfile {
  id: FighterClassId;
  name: { cs: string; en: string };
  kiName: { cs: string; en: string };
  moveSpeed: number;
  jumpVel: number;
  dashSpeed: number;
  parryFrames: number;
  color: string;
}

export const BEACH_FIGHTERS: Record<FighterClassId, FighterProfile> = {
  samurai: {
    id: 'samurai',
    name: { cs: 'Samuraj', en: 'Samurai' },
    kiName: { cs: 'Katanový Slash', en: 'Katana Slash' },
    moveSpeed: 335,
    jumpVel: -575,
    dashSpeed: 640,
    parryFrames: 12,
    color: '#38bdf8'
  },
  muaythai: {
    id: 'muaythai',
    name: { cs: 'Muay Thai', en: 'Muay Thai' },
    kiName: { cs: 'Meteor Knee', en: 'Meteor Knee' },
    moveSpeed: 325,
    jumpVel: -610,
    dashSpeed: 610,
    parryFrames: 10,
    color: '#f43f5e'
  },
  judoka: {
    id: 'judoka',
    name: { cs: 'Judoka', en: 'Judoka' },
    kiName: { cs: 'Drop Spin', en: 'Drop Spin' },
    moveSpeed: 315,
    jumpVel: -565,
    dashSpeed: 740,
    parryFrames: 16,
    color: '#f59e0b'
  },
  cyberbot: {
    id: 'cyberbot',
    name: { cs: 'Cyber-Bot', en: 'Cyber-Bot' },
    kiName: { cs: 'Glitch Curve', en: 'Glitch Curve' },
    moveSpeed: 365,
    jumpVel: -565,
    dashSpeed: 650,
    parryFrames: 11,
    color: '#10b981'
  }
};

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  isSmashed: boolean;
  kiType: FighterClassId | null;
  glitchUsed: boolean;
  lastTouchSide: 'left' | 'right' | null;
  touchesLeft: number;
  touchesRight: number;
}

export interface BeachPlayer {
  side: 'left' | 'right';
  profile: FighterProfile;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  ki: number; // 0..100
  dashFrames: number;
  dashCooldown: number;
  parryFrames: number;
  smashCooldown: number;
}

export interface PhysicsOptions {
  gravity: number;
  windAccel: number;
  netHeight: number;
}

export type BallEvent =
  | { type: 'none' }
  | { type: 'net_bounce' }
  | { type: 'wall_bounce' }
  | { type: 'ground'; side: 'left' | 'right' }
  | { type: 'foul_3touches'; side: 'left' | 'right' };

export function clampBallSpeed(ball: BallState): void {
  const spd = Math.hypot(ball.vx, ball.vy);
  if (spd > MAX_BALL_SPEED) {
    const scale = MAX_BALL_SPEED / spd;
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

export function stepBallPhysics(
  ball: BallState,
  dt: number,
  opts: PhysicsOptions
): BallEvent {
  const subSteps = 2;
  const subDt = dt / subSteps;
  let event: BallEvent = { type: 'none' };

  for (let s = 0; s < subSteps; s++) {
    ball.vx += opts.windAccel * subDt;
    ball.vy += opts.gravity * subDt;

    // Cyber-bot mid-air glitch curve after crossing net
    if (ball.kiType === 'cyberbot' && !ball.glitchUsed && ball.x > NET_X + 60) {
      ball.glitchUsed = true;
      ball.vy += 260;
      ball.vx *= 0.86;
    }

    clampBallSpeed(ball);
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;

    // Arena walls & ceiling
    if (ball.x - BALL_RADIUS < 0) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.9;
      event = { type: 'wall_bounce' };
    } else if (ball.x + BALL_RADIUS > LOGICAL_WIDTH) {
      ball.x = LOGICAL_WIDTH - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.9;
      event = { type: 'wall_bounce' };
    }

    if (ball.y - BALL_RADIUS < 12) {
      ball.y = 12 + BALL_RADIUS;
      ball.vy = Math.abs(ball.vy) * 0.75;
    }

    // Net collision: rounded cap at (NET_X, netTopY + NET_HALF_W) + vertical body
    const netTopY = GROUND_Y - opts.netHeight;
    const capY = netTopY + NET_HALF_W;

    // Check rounded top cap first
    const capDx = ball.x - NET_X;
    const capDy = ball.y - capY;
    const capDist = Math.hypot(capDx, capDy);
    const minCapDist = BALL_RADIUS + NET_HALF_W;

    if (ball.y <= capY && capDist < minCapDist) {
      const nx = capDist > 0.001 ? capDx / capDist : ball.vx >= 0 ? 1 : -1;
      const ny = capDist > 0.001 ? capDy / capDist : -1;
      ball.x = NET_X + nx * minCapDist;
      ball.y = capY + ny * minCapDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.82 * dot * nx;
        ball.vy -= 1.82 * dot * ny;
      }
      // Guarantee horizontal slide off exact top center
      if (Math.abs(ball.vx) < 40) {
        ball.vx += (nx >= 0 ? 1 : -1) * 75;
      }
      ball.isSmashed = false;
      event = { type: 'net_bounce' };
    } else if (ball.y > capY && ball.y < GROUND_Y) {
      // Side walls of the net
      if (Math.abs(ball.x - NET_X) < BALL_RADIUS + NET_HALF_W) {
        const pushRight = ball.x >= NET_X;
        ball.x = NET_X + (pushRight ? 1 : -1) * (BALL_RADIUS + NET_HALF_W);
        ball.vx = (pushRight ? 1 : -1) * Math.max(90, Math.abs(ball.vx) * 0.78);
        ball.isSmashed = false;
        event = { type: 'net_bounce' };
      }
    }

    // Ground contact -> rally point ends
    if (ball.y + BALL_RADIUS >= GROUND_Y) {
      ball.y = GROUND_Y - BALL_RADIUS;
      return { type: 'ground', side: ball.x < NET_X ? 'left' : 'right' };
    }
  }

  return event;
}

export function resolvePlayerBallCollision(
  player: BeachPlayer,
  ball: BallState,
  isSmashInput: boolean
): 'none' | 'hit' | 'smash' | 'parry' | 'ki_special' | 'foul_3touches' {
  const centerY = player.y - PLAYER_RADIUS;
  const dx = ball.x - player.x;
  const dy = ball.y - centerY;
  const dist = Math.hypot(dx, dy);
  const minDist = PLAYER_RADIUS + BALL_RADIUS;

  if (dist >= minDist) return 'none';

  const nx = dist > 0.001 ? dx / dist : 0;
  const ny = dist > 0.001 ? dy / dist : -1;
  ball.x = player.x + nx * (minDist + 1);
  ball.y = centerY + ny * (minDist + 1);

  // Touch counter
  if (player.side === 'left') {
    if (ball.lastTouchSide !== 'left') {
      ball.touchesLeft = 1;
      ball.touchesRight = 0;
    } else {
      ball.touchesLeft += 1;
    }
    ball.lastTouchSide = 'left';
    if (ball.touchesLeft > 3) {
      return 'foul_3touches';
    }
  } else {
    if (ball.lastTouchSide !== 'right') {
      ball.touchesRight = 1;
      ball.touchesLeft = 0;
    } else {
      ball.touchesRight += 1;
    }
    ball.lastTouchSide = 'right';
    if (ball.touchesRight > 3) {
      return 'foul_3touches';
    }
  }

  const towardOpponent = player.side === 'left' ? 1 : -1;

  // Ki Parry on fast incoming ball
  if (player.parryFrames > 0) {
    player.ki = Math.min(100, player.ki + 35);
    ball.vx = nx * 240 + player.vx * 0.35;
    ball.vy = -520;
    ball.isSmashed = false;
    ball.kiType = null;
    clampBallSpeed(ball);
    return 'parry';
  }

  // Airborne Smash / Ki Special
  if (!player.grounded && isSmashInput && player.smashCooldown <= 0) {
    player.smashCooldown = 0.35;
    ball.isSmashed = true;

    if (player.ki >= 100) {
      player.ki = 0;
      ball.kiType = player.profile.id;
      ball.glitchUsed = false;

      if (player.profile.id === 'samurai') {
        ball.vx = towardOpponent * 790;
        ball.vy = -120;
      } else if (player.profile.id === 'muaythai') {
        ball.vx = towardOpponent * 660;
        ball.vy = 240;
      } else if (player.profile.id === 'judoka') {
        ball.vx = towardOpponent * 340;
        ball.vy = -380;
      } else {
        ball.vx = towardOpponent * 640;
        ball.vy = -260;
      }
      clampBallSpeed(ball);
      return 'ki_special';
    }

    player.ki = Math.min(100, player.ki + 20);
    ball.vx = towardOpponent * 620 + nx * 120;
    ball.vy = Math.max(-220, ny * 380 + 40);
    ball.kiType = null;
    clampBallSpeed(ball);
    return 'smash';
  }

  // Standard arc bounce
  player.ki = Math.min(100, player.ki + 12);
  ball.isSmashed = false;
  ball.kiType = null;
  ball.vx = nx * 360 + player.vx * 0.45;
  ball.vy = Math.min(-340, ny * 480 - 150);
  clampBallSpeed(ball);
  return 'hit';
}

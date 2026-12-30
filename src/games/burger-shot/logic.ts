import { LOGICAL_WIDTH } from '../../core/canvas';
import type { SeededRNG } from '../../core/daily';
import type { Lang, LocalizedText } from '../../core/i18n';
import type { GameMode, RankGrade } from '../../core/types';

export const BURGER_GRAVITY = 560;
export const MAX_CHARGE_SEC = 1.05;
export const MIN_THROW_SPEED = 320;
export const MAX_THROW_SPEED = 860;
export const PLAYER_MAX_HP = 100;
export const THROW_COOLDOWN_SEC = 0.42;

export const LEFT_MIN_X = 38;
export const LEFT_MAX_X = 430;
export const RIGHT_MIN_X = 530;
export const RIGHT_MAX_X = LOGICAL_WIDTH - 38;

export type BurgerAmmo = 'beef' | 'chicken' | 'chicken_piece';
export type ChickenPieceKind = 'bun' | 'strip' | 'lettuce';

export interface TerrainWave {
  amp: number;
  freq: number;
  phase: number;
}

export interface TerrainProfile {
  baseY: number;
  centerHillAmp: number;
  waves: [TerrainWave, TerrainWave, TerrainWave];
}

export interface BurgerShotLevel {
  level: number;
  title: LocalizedText;
  botName: LocalizedText;
  botHp: number;
  botMoveSpeed: number;
  botFireInterval: number;
  botAimJitter: number;
  windAccel: number;
  skyTop: string;
  skyBot: string;
  groundTop: string;
  groundBot: string;
  terrain: TerrainProfile;
}

export interface BurgerProjectile {
  id: number;
  owner: 'player' | 'bot';
  kind: BurgerAmmo;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  splashRadius: number;
  launchY: number;
  minY: number;
  hasSplit: boolean;
  rot: number;
  pieceType?: ChickenPieceKind;
}

export interface ClashPoint {
  x: number;
  y: number;
}

export const BURGER_SHOT_LEVELS: BurgerShotLevel[] = [
  {
    level: 1,
    title: { cs: 'Zelené kopce', en: 'Green Hills' },
    botName: { cs: 'Učeň Bento', en: 'Apprentice Bento' },
    botHp: 100,
    botMoveSpeed: 155,
    botFireInterval: 1.75,
    botAimJitter: 75,
    windAccel: 0,
    skyTop: '#0f172a',
    skyBot: '#1d4ed8',
    groundTop: '#22c55e',
    groundBot: '#14532d',
    terrain: {
      baseY: 425,
      centerHillAmp: 58,
      waves: [
        { amp: 24, freq: 0.0085, phase: 0.4 },
        { amp: 14, freq: 0.019, phase: 1.8 },
        { amp: 8, freq: 0.036, phase: 0.2 }
      ]
    }
  },
  {
    level: 2,
    title: { cs: 'Větrný hřeben', en: 'Windy Ridge' },
    botName: { cs: 'Veterán Katsu', en: 'Veteran Katsu' },
    botHp: 115,
    botMoveSpeed: 185,
    botFireInterval: 1.4,
    botAimJitter: 48,
    windAccel: -65,
    skyTop: '#1e1b4b',
    skyBot: '#7c2d12',
    groundTop: '#eab308',
    groundBot: '#713f12',
    terrain: {
      baseY: 420,
      centerHillAmp: 92,
      waves: [
        { amp: 34, freq: 0.0105, phase: 1.2 },
        { amp: 18, freq: 0.023, phase: 3.1 },
        { amp: 9, freq: 0.041, phase: 0.9 }
      ]
    }
  },
  {
    level: 3,
    title: { cs: 'Sopečný průsmyk', en: 'Volcanic Pass' },
    botName: { cs: 'Shogun Grill', en: 'Shogun Grill' },
    botHp: 130,
    botMoveSpeed: 215,
    botFireInterval: 1.15,
    botAimJitter: 28,
    windAccel: 85,
    skyTop: '#09090b',
    skyBot: '#7f1d1d',
    groundTop: '#f97316',
    groundBot: '#431407',
    terrain: {
      baseY: 416,
      centerHillAmp: 112,
      waves: [
        { amp: 40, freq: 0.012, phase: 2.3 },
        { amp: 20, freq: 0.026, phase: 0.5 },
        { amp: 10, freq: 0.044, phase: 2.1 }
      ]
    }
  }
];

export function generateDailyBurgerShotLevel(rng: SeededRNG): BurgerShotLevel {
  const windSign = rng.chance(0.5) ? 1 : -1;
  const windMag = rng.int(25, 95);
  return {
    level: 0,
    title: { cs: 'Denní kopce', en: 'Daily Hills' },
    botName: { cs: 'Denní Ronin', en: 'Daily Ronin' },
    botHp: 120,
    botMoveSpeed: 195,
    botFireInterval: 1.3,
    botAimJitter: 40,
    windAccel: windSign * windMag,
    skyTop: '#0f172a',
    skyBot: '#4c1d95',
    groundTop: '#10b981',
    groundBot: '#064e3b',
    terrain: {
      baseY: 422,
      centerHillAmp: rng.float(65, 110),
      waves: [
        { amp: rng.float(22, 38), freq: rng.float(0.008, 0.013), phase: rng.float(0, Math.PI * 2) },
        { amp: rng.float(12, 22), freq: rng.float(0.018, 0.028), phase: rng.float(0, Math.PI * 2) },
        { amp: rng.float(6, 11), freq: rng.float(0.035, 0.048), phase: rng.float(0, Math.PI * 2) }
      ]
    }
  };
}

export function getTerrainY(x: number, terrain: TerrainProfile): number {
  const clampedX = Math.max(0, Math.min(LOGICAL_WIDTH, x));
  let y = terrain.baseY;
  for (const w of terrain.waves) {
    y += Math.sin(clampedX * w.freq + w.phase) * w.amp;
  }
  // Central ridge / hill bump around x = 480
  const distFromCenter = (clampedX - LOGICAL_WIDTH / 2) / 145;
  y -= terrain.centerHillAmp * Math.exp(-(distFromCenter * distFromCenter));
  return Math.max(230, Math.min(495, y));
}

export function getTerrainSlope(x: number, terrain: TerrainProfile): number {
  const y1 = getTerrainY(x - 4, terrain);
  const y2 = getTerrainY(x + 4, terrain);
  return Math.atan2(y2 - y1, 8);
}

export function computeThrowSpeed(chargeSec: number): number {
  const clamped = Math.max(0, Math.min(MAX_CHARGE_SEC, chargeSec));
  const ratio = clamped / MAX_CHARGE_SEC;
  return MIN_THROW_SPEED + (MAX_THROW_SPEED - MIN_THROW_SPEED) * ratio;
}

export function computeChickenSpread(launchY: number, minY: number): number {
  const apexAltitude = Math.max(15, launchY - minY);
  // Wider spread the higher the chicken burger flew before apex
  return Math.max(38, Math.min(230, apexAltitude * 0.72));
}

export function createBurgerProjectile(
  id: number,
  owner: 'player' | 'bot',
  kind: 'beef' | 'chicken',
  x: number,
  y: number,
  vx: number,
  vy: number
): BurgerProjectile {
  if (kind === 'beef') {
    return {
      id,
      owner,
      kind: 'beef',
      x,
      y,
      vx,
      vy,
      radius: 15,
      damage: 26,
      splashRadius: 46,
      launchY: y,
      minY: y,
      hasSplit: false,
      rot: 0
    };
  }
  return {
    id,
    owner,
    kind: 'chicken',
    x,
    y,
    vx,
    vy,
    radius: 13,
    damage: 13,
    splashRadius: 30,
    launchY: y,
    minY: y,
    hasSplit: false,
    rot: 0
  };
}

export function splitChickenBurger(
  p: BurgerProjectile,
  allocId: () => number
): BurgerProjectile[] {
  const spread = computeChickenSpread(p.launchY, p.minY);
  const parts: Array<{ dvx: number; pieceType: ChickenPieceKind }> = [
    { dvx: -spread, pieceType: 'bun' },
    { dvx: 0, pieceType: 'strip' },
    { dvx: spread, pieceType: 'lettuce' }
  ];
  return parts.map(({ dvx, pieceType }) => ({
    id: allocId(),
    owner: p.owner,
    kind: 'chicken_piece',
    x: p.x,
    y: p.y,
    vx: p.vx + dvx,
    vy: p.vy - 30,
    radius: 10,
    damage: 11,
    splashRadius: 28,
    launchY: p.launchY,
    minY: p.minY,
    hasSplit: true,
    rot: p.rot,
    pieceType
  }));
}

/**
 * Checks all opposing projectile pairs; colliding pairs are both neutralized and removed.
 */
export function resolveProjectileClashes(projectiles: BurgerProjectile[]): {
  remaining: BurgerProjectile[];
  clashes: ClashPoint[];
} {
  const dead = new Set<number>();
  const clashes: ClashPoint[] = [];

  for (let i = 0; i < projectiles.length; i++) {
    const a = projectiles[i]!;
    if (dead.has(a.id)) continue;
    for (let j = i + 1; j < projectiles.length; j++) {
      const b = projectiles[j]!;
      if (dead.has(b.id)) continue;
      if (a.owner === b.owner) continue;

      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist <= a.radius + b.radius + 4) {
        dead.add(a.id);
        dead.add(b.id);
        clashes.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        break;
      }
    }
  }

  return {
    remaining: projectiles.filter((p) => !dead.has(p.id)),
    clashes
  };
}

export function predictBallisticVelocity(
  fromX: number,
  fromY: number,
  targetX: number,
  targetY: number,
  windAccel: number,
  flightTime: number
): { vx: number; vy: number } {
  const t = Math.max(0.55, Math.min(2.1, flightTime));
  const vx = (targetX - fromX - 0.5 * windAccel * t * t) / t;
  const vy = (targetY - fromY - 0.5 * BURGER_GRAVITY * t * t) / t;
  const spd = Math.hypot(vx, vy);
  if (spd > MAX_THROW_SPEED) {
    const scale = MAX_THROW_SPEED / spd;
    return { vx: vx * scale, vy: vy * scale };
  }
  return { vx, vy };
}

export function computeBurgerShotRank(hpLeft: number, won: boolean, clashes: number): RankGrade {
  if (!won) return 'C';
  if (hpLeft >= 75 || (hpLeft >= 55 && clashes >= 3)) return 'S';
  if (hpLeft >= 45) return 'A';
  return 'B';
}

export function buildBurgerShotShareText(
  mode: GameMode,
  dailyNumber: number,
  level: number,
  won: boolean,
  hpLeft: number,
  clashes: number,
  lang: Lang
): string {
  const title =
    mode === 'daily'
      ? `🍔🏹 Burger Shot #${dailyNumber}`
      : `🍔🏹 Burger Shot Lv.${level}`;
  const line2 =
    lang === 'cs'
      ? `❤️ HP: ${Math.max(0, Math.round(hpLeft))} | 💥 Srážky ve vzduchu: ${clashes}`
      : `❤️ HP: ${Math.max(0, Math.round(hpLeft))} | 💥 Mid-Air Clashes: ${clashes}`;
  return [title, line2, won ? '🥷🥩🍗🏆' : '🥷💥'].join('\n');
}

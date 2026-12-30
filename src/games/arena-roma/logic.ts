import type { SeededRNG } from '../../core/daily';
import type { Lang, LocalizedText } from '../../core/i18n';
import type { GameMode, RankGrade } from '../../core/types';

export const ARENA_CX = 480;
export const ARENA_CY = 294;
export const ARENA_RX = 408;
export const ARENA_RY = 202;

export type EnemyKind = 'spearman' | 'retiarius' | 'archer' | 'murmillo';

export interface ArenaLevelConfig {
  level: number;
  title: LocalizedText;
  waves: EnemyKind[][];
  hasSpikeTraps: boolean;
}

export const ARENA_LEVELS: ArenaLevelConfig[] = [
  {
    level: 1,
    title: { cs: 'Zkouška nováčka', en: 'Novice Trial' },
    hasSpikeTraps: false,
    waves: [
      ['spearman', 'spearman', 'spearman'],
      ['spearman', 'spearman', 'archer', 'archer'],
      ['spearman', 'retiarius', 'archer', 'spearman']
    ]
  },
  {
    level: 2,
    title: { cs: 'Hry boha Marta', en: 'Games of Mars' },
    hasSpikeTraps: true,
    waves: [
      ['spearman', 'spearman', 'retiarius', 'archer'],
      ['retiarius', 'retiarius', 'archer', 'spearman', 'spearman'],
      ['spearman', 'archer', 'archer', 'retiarius', 'murmillo']
    ]
  },
  {
    level: 3,
    title: { cs: 'Císařovo finále', en: "Emperor's Finale" },
    hasSpikeTraps: true,
    waves: [
      ['spearman', 'retiarius', 'archer', 'spearman', 'archer'],
      ['retiarius', 'retiarius', 'murmillo', 'archer'],
      ['spearman', 'retiarius', 'archer', 'murmillo', 'murmillo']
    ]
  }
];

export function generateDailyArenaLevel(rng: SeededRNG): ArenaLevelConfig {
  const pool: EnemyKind[] = ['spearman', 'retiarius', 'archer'];
  const waves: EnemyKind[][] = [];
  for (let w = 0; w < 3; w++) {
    const count = 4 + w;
    const wave: EnemyKind[] = [];
    for (let i = 0; i < count; i++) {
      wave.push(rng.pick(pool));
    }
    if (w === 2) wave.push('murmillo');
    waves.push(wave);
  }
  return {
    level: 0,
    title: { cs: 'Denní Koloseum', en: 'Daily Colosseum' },
    hasSpikeTraps: rng.chance(0.65),
    waves
  };
}

/**
 * Clamps any (x, y) position cleanly inside the elliptical Colosseum sand boundary.
 */
export function clampToArena(
  x: number,
  y: number,
  margin: number = 22
): { x: number; y: number } {
  const rx = ARENA_RX - margin;
  const ry = ARENA_RY - margin;
  const nx = (x - ARENA_CX) / rx;
  const ny = (y - ARENA_CY) / ry;
  const dist = Math.hypot(nx, ny);
  if (dist <= 1) return { x, y };
  return {
    x: ARENA_CX + (nx / dist) * rx,
    y: ARENA_CY + (ny / dist) * ry
  };
}

export function isPointInSlashArc(
  px: number,
  py: number,
  aimAngle: number,
  tx: number,
  ty: number,
  reach: number,
  halfArcRad: number = Math.PI * 0.36
): boolean {
  const dx = tx - px;
  const dy = ty - py;
  const dist = Math.hypot(dx, dy);
  if (dist > reach) return false;
  const ang = Math.atan2(dy, dx);
  let diff = ang - aimAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= halfArcRad;
}

export function computeArenaRank(won: boolean, hpLeft: number, kills: number): RankGrade {
  if (!won) return 'C';
  if (hpLeft >= 75 || kills >= 15) return 'S';
  if (hpLeft >= 45) return 'A';
  return 'B';
}

export function buildArenaShareText(
  mode: GameMode,
  dailyNumber: number,
  level: number,
  won: boolean,
  kills: number,
  hpLeft: number,
  lang: Lang
): string {
  const title =
    mode === 'daily'
      ? `🏛️⚔️ Arena Roma #${dailyNumber}`
      : `🏛️⚔️ Arena Roma Lv.${level}`;
  const line2 =
    lang === 'cs'
      ? `⚔️ Porazil: ${kills} | ❤️ HP: ${Math.max(0, Math.round(hpLeft))}`
      : `⚔️ Defeated: ${kills} | ❤️ HP: ${Math.max(0, Math.round(hpLeft))}`;
  return [title, line2, won ? '🏛️👍⚔️🏆' : '🏛️👎💥'].join('\n');
}

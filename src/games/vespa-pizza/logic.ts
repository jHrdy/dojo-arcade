import type { SeededRNG } from '../../core/daily';
import type { Lang, LocalizedText } from '../../core/i18n';
import type { GameMode, RankGrade } from '../../core/types';

export const LANE_YS = [294, 372, 450] as const;
export const VESPA_X = 185;
export const CUSTOMER_Y = 208;

export type ObstacleKind = 'pothole' | 'cat' | 'cone' | 'fiat';

export interface VespaLevelConfig {
  level: number;
  title: LocalizedText;
  targetDeliveries: number;
  baseSpeed: number;
  obstacleInterval: number;
  customerInterval: number;
  heatDecayPerSec: number;
  skyTop: string;
  skyBot: string;
  buildingTint: string;
}

export const VESPA_LEVELS: VespaLevelConfig[] = [
  {
    level: 1,
    title: { cs: 'Neapolské uličky', en: 'Naples Alleys' },
    targetDeliveries: 8,
    baseSpeed: 280,
    obstacleInterval: 1.55,
    customerInterval: 2.8,
    heatDecayPerSec: 1.8,
    skyTop: '#0284c7',
    skyBot: '#bae6fd',
    buildingTint: '#d97706'
  },
  {
    level: 2,
    title: { cs: 'Pobřeží Amalfi', en: 'Amalfi Coast' },
    targetDeliveries: 10,
    baseSpeed: 330,
    obstacleInterval: 1.25,
    customerInterval: 2.55,
    heatDecayPerSec: 2.2,
    skyTop: '#0369a1',
    skyBot: '#fde68a',
    buildingTint: '#ea580c'
  },
  {
    level: 3,
    title: { cs: 'Řím ve špičce', en: 'Rome Rush Hour' },
    targetDeliveries: 12,
    baseSpeed: 380,
    obstacleInterval: 1.0,
    customerInterval: 2.35,
    heatDecayPerSec: 2.5,
    skyTop: '#4c1d95',
    skyBot: '#fb7185',
    buildingTint: '#b45309'
  }
];

export function generateDailyVespaLevel(rng: SeededRNG): VespaLevelConfig {
  return {
    level: 0,
    title: { cs: 'Denní rozvážka', en: 'Daily Delivery' },
    targetDeliveries: rng.int(9, 12),
    baseSpeed: rng.int(315, 365),
    obstacleInterval: rng.float(1.08, 1.35),
    customerInterval: 2.45,
    heatDecayPerSec: 2.15,
    skyTop: '#0f172a',
    skyBot: '#f59e0b',
    buildingTint: '#c2410c'
  };
}

export interface DeliveryEval {
  hit: boolean;
  perfect: boolean;
  points: number;
}

export function evaluatePizzaDelivery(boxX: number, customerX: number): DeliveryEval {
  const dist = Math.abs(boxX - customerX);
  if (dist <= 24) {
    return { hit: true, perfect: true, points: 250 };
  }
  if (dist <= 56) {
    return { hit: true, perfect: false, points: 150 };
  }
  return { hit: false, perfect: false, points: 0 };
}

export function computeVespaRank(
  won: boolean,
  livesLeft: number,
  perfects: number,
  heatLeft: number
): RankGrade {
  if (!won) return 'C';
  if (livesLeft === 3 && (perfects >= 4 || heatLeft >= 50)) return 'S';
  if (livesLeft >= 2) return 'A';
  return 'B';
}

export function buildVespaShareText(
  mode: GameMode,
  dailyNumber: number,
  level: number,
  won: boolean,
  delivered: number,
  perfects: number,
  score: number,
  lang: Lang
): string {
  const title =
    mode === 'daily'
      ? `🛵🍕 Vespa Express #${dailyNumber}`
      : `🛵🍕 Vespa Express Lv.${level}`;
  const line2 =
    lang === 'cs'
      ? `📦 Doručeno: ${delivered} | ✨ Perfektní: ${perfects} | Score: ${score}`
      : `📦 Delivered: ${delivered} | ✨ Perfect: ${perfects} | Score: ${score}`;
  return [title, line2, won ? '🛵🍕🇮🇹🏆' : '🛵💨🍕'].join('\n');
}

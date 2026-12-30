import type { SeededRNG } from '../../core/daily';
import type { Lang, LocalizedText } from '../../core/i18n';
import type { GameMode, RankGrade } from '../../core/types';

export type CatchKind =
  | 'tuna'
  | 'sardine'
  | 'shrimp'
  | 'octopus'
  | 'golden_tuna'
  | 'boot'
  | 'urchin';

export type OrderFishKind = 'tuna' | 'sardine' | 'shrimp' | 'octopus';

export interface CatchSpec {
  kind: CatchKind;
  label: LocalizedText;
  valueEur: number;
  color: string;
  accent: string;
  isHazard: boolean;
}

export const CATCH_SPECS: Record<CatchKind, CatchSpec> = {
  tuna: {
    kind: 'tuna',
    label: { cs: 'Tuňák', en: 'Tuna' },
    valueEur: 20,
    color: '#38bdf8',
    accent: '#0284c7',
    isHazard: false
  },
  sardine: {
    kind: 'sardine',
    label: { cs: 'Sardinka', en: 'Sardine' },
    valueEur: 14,
    color: '#cbd5e1',
    accent: '#64748b',
    isHazard: false
  },
  shrimp: {
    kind: 'shrimp',
    label: { cs: 'Kreveta', en: 'Shrimp' },
    valueEur: 18,
    color: '#fb7185',
    accent: '#f43f5e',
    isHazard: false
  },
  octopus: {
    kind: 'octopus',
    label: { cs: 'Chobotnice', en: 'Octopus' },
    valueEur: 24,
    color: '#a855f7',
    accent: '#7e22ce',
    isHazard: false
  },
  golden_tuna: {
    kind: 'golden_tuna',
    label: { cs: 'Zlatý tuňák', en: 'Golden Tuna' },
    valueEur: 45,
    color: '#fde047',
    accent: '#d97706',
    isHazard: false
  },
  boot: {
    kind: 'boot',
    label: { cs: 'Stará bota', en: 'Old Boot' },
    valueEur: 0,
    color: '#78350f',
    accent: '#451a03',
    isHazard: true
  },
  urchin: {
    kind: 'urchin',
    label: { cs: 'Mořský ježek', en: 'Sea Urchin' },
    valueEur: 0,
    color: '#1e1b4b',
    accent: '#e11d48',
    isHazard: true
  }
};

export interface MercatoLevelConfig {
  level: number;
  title: LocalizedText;
  targetEur: number;
  timeLimitSec: number;
  spawnInterval: number;
  hazardChance: number;
  orderSize: number;
  skyTop: string;
  skyBot: string;
}

export const MERCATO_LEVELS: MercatoLevelConfig[] = [
  {
    level: 1,
    title: { cs: 'Sicilské ráno', en: 'Sicilian Morning' },
    targetEur: 260,
    timeLimitSec: 60,
    spawnInterval: 1.05,
    hazardChance: 0.14,
    orderSize: 3,
    skyTop: '#0284c7',
    skyBot: '#fef08a',
    },
  {
    level: 2,
    title: { cs: 'Benátský kanál', en: 'Venetian Canal' },
    targetEur: 360,
    timeLimitSec: 65,
    spawnInterval: 0.88,
    hazardChance: 0.2,
    orderSize: 3,
    skyTop: '#1d4ed8',
    skyBot: '#fda4af'
  },
  {
    level: 3,
    title: { cs: 'Velká rybí dražba', en: 'Grand Fish Auction' },
    targetEur: 480,
    timeLimitSec: 70,
    spawnInterval: 0.74,
    hazardChance: 0.25,
    orderSize: 4,
    skyTop: '#312e81',
    skyBot: '#f97316'
  }
];

export interface MarketOrder {
  buyer: LocalizedText;
  items: Array<{ kind: OrderFishKind; filled: boolean }>;
}

const BUYERS: LocalizedText[] = [
  { cs: 'Nonna Lucia', en: 'Nonna Lucia' },
  { cs: 'Chef Marco', en: 'Chef Marco' },
  { cs: 'Trattoria Bella', en: 'Trattoria Bella' },
  { cs: 'Signor Rossi', en: 'Signor Rossi' }
];

const ORDER_POOL: OrderFishKind[] = ['tuna', 'sardine', 'shrimp', 'octopus'];

export function generateMarketOrder(rng: SeededRNG, size: number): MarketOrder {
  const items: Array<{ kind: OrderFishKind; filled: boolean }> = [];
  for (let i = 0; i < size; i++) {
    items.push({ kind: rng.pick(ORDER_POOL), filled: false });
  }
  return {
    buyer: rng.pick(BUYERS),
    items
  };
}

export function generateDailyMercatoLevel(rng: SeededRNG): MercatoLevelConfig {
  return {
    level: 0,
    title: { cs: 'Denní úlovek', en: 'Daily Catch' },
    targetEur: rng.int(340, 440),
    timeLimitSec: 65,
    spawnInterval: 0.82,
    hazardChance: 0.22,
    orderSize: 3,
    skyTop: '#0f172a',
    skyBot: '#06b6d4'
  };
}

export type CatchOutcome =
  | { type: 'hazard' }
  | { type: 'order_match'; eur: number; orderCompleted: boolean }
  | { type: 'octopus_ink' }
  | { type: 'wrong_fish' };

export function evaluateBasketCatch(kind: CatchKind, order: MarketOrder): CatchOutcome {
  const spec = CATCH_SPECS[kind];
  if (spec.isHazard) {
    return { type: 'hazard' };
  }

  if (kind === 'golden_tuna') {
    const firstOpen = order.items.find((it) => !it.filled);
    if (firstOpen) firstOpen.filled = true;
    const done = order.items.every((it) => it.filled);
    return { type: 'order_match', eur: spec.valueEur, orderCompleted: done };
  }

  const match = order.items.find((it) => !it.filled && it.kind === kind);
  if (match) {
    match.filled = true;
    const done = order.items.every((it) => it.filled);
    return { type: 'order_match', eur: spec.valueEur, orderCompleted: done };
  }

  if (kind === 'octopus') {
    return { type: 'octopus_ink' };
  }

  return { type: 'wrong_fish' };
}

export function computeMercatoRank(won: boolean, eur: number, targetEur: number): RankGrade {
  if (!won) return 'C';
  if (eur >= targetEur + 120) return 'S';
  if (eur >= targetEur + 50) return 'A';
  return 'B';
}

export function buildMercatoShareText(
  mode: GameMode,
  dailyNumber: number,
  level: number,
  won: boolean,
  eur: number,
  ordersDone: number,
  lang: Lang
): string {
  const title =
    mode === 'daily'
      ? `🐟⚓ Mercato del Pesce #${dailyNumber}`
      : `🐟⚓ Mercato del Pesce Lv.${level}`;
  const line2 =
    lang === 'cs'
      ? `💶 Tržba: €${eur} | 📦 Objednávky: ${ordersDone}`
      : `💶 Earned: €${eur} | 📦 Orders: ${ordersDone}`;
  return [title, line2, won ? '🐟🦐🦑🇮🇹🏆' : '🥾🐙💨'].join('\n');
}

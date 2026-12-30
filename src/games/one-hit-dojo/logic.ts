import type { SeededRNG } from '../../core/daily';
import type { Lang, LocalizedText } from '../../core/i18n';
import type { GameMode, RankGrade } from '../../core/types';

export type FighterState =
  | 'IDLE'
  | 'WALK'
  | 'DASH'
  | 'LIGHT_STARTUP'
  | 'LIGHT_ACTIVE'
  | 'LIGHT_RECOVERY'
  | 'HEAVY_STARTUP'
  | 'HEAVY_ACTIVE'
  | 'HEAVY_RECOVERY'
  | 'BLOCK'
  | 'PARRY_WINDOW'
  | 'STUNNED'
  | 'DEAD';

export type ArchetypeId = 'ronin' | 'boxer' | 'muaythai' | 'judoka' | 'shadow';
export type DailyDojoMod = 'slipperyRain' | 'parryCounterOnly' | 'narrowArena' | 'turbo15';

export interface Fighter {
  id: 'player' | 'enemy';
  x: number;
  vx: number;
  facing: 1 | -1;
  state: FighterState;
  stateFrames: number;
  hasHitThisSwing: boolean;
  dashCooldownFrames: number;
  iFrames: number;
  color: string;
  accent: string;
  archetype: ArchetypeId;
}

export interface ArenaConfig {
  level: number;
  title: LocalizedText;
  archetype: ArchetypeId;
  enemyName: LocalizedText;
  skyTop: string;
  skyBot: string;
  floorColor: string;
  enemyColor: string;
}

export const FRAME_DATA = {
  LIGHT_STARTUP: 8,
  LIGHT_ACTIVE: 4,
  LIGHT_RECOVERY: 12,
  LIGHT_REACH: 98,
  HEAVY_STARTUP: 16,
  HEAVY_ACTIVE: 5,
  HEAVY_RECOVERY: 18,
  HEAVY_REACH: 124,
  PARRY_WINDOW: 8,
  DASH_FRAMES: 10,
  DASH_IFRAMES: 6,
  DASH_COOLDOWN: 54,
  STUN_PARRY: 42,
  STUN_GUARD_BREAK: 46
} as const;

export const ONE_HIT_ARENAS: ArenaConfig[] = [
  {
    level: 1,
    title: { cs: 'Bambusový háj', en: 'Bamboo Grove' },
    archetype: 'ronin',
    enemyName: { cs: 'Učeň Kenji', en: 'Disciple Kenji' },
    skyTop: '#0f292e',
    skyBot: '#1b4332',
    floorColor: '#2d3a2e',
    enemyColor: '#38bdf8'
  },
  {
    level: 2,
    title: { cs: 'Deštivý most', en: 'Rainy Bridge' },
    archetype: 'boxer',
    enemyName: { cs: 'Rychlý Takeshi', en: 'Swift Takeshi' },
    skyTop: '#111827',
    skyBot: '#1e293b',
    floorColor: '#334155',
    enemyColor: '#f59e0b'
  },
  {
    level: 3,
    title: { cs: 'Červený chrám', en: 'Crimson Temple' },
    archetype: 'muaythai',
    enemyName: { cs: 'Nak Muay Somchai', en: 'Nak Muay Somchai' },
    skyTop: '#2b0b16',
    skyBot: '#4c1121',
    floorColor: '#3b1d26',
    enemyColor: '#ef4444'
  },
  {
    level: 4,
    title: { cs: 'Městský ring', en: 'City Ring' },
    archetype: 'boxer',
    enemyName: { cs: 'Železný Viktor', en: 'Iron Viktor' },
    skyTop: '#0f172a',
    skyBot: '#312e81',
    floorColor: '#1e1b4b',
    enemyColor: '#a855f7'
  },
  {
    level: 5,
    title: { cs: 'Podzimní dvůr', en: 'Autumn Courtyard' },
    archetype: 'judoka',
    enemyName: { cs: 'Mistr Sato', en: 'Master Sato' },
    skyTop: '#2c1810',
    skyBot: '#5c2c16',
    floorColor: '#422006',
    enemyColor: '#fb923c'
  },
  {
    level: 6,
    title: { cs: 'Zasněžený vrchol', en: 'Snowy Peak' },
    archetype: 'ronin',
    enemyName: { cs: 'Ledový Kuro', en: 'Frost Kuro' },
    skyTop: '#0c1824',
    skyBot: '#1e3a5f',
    floorColor: '#cbd5e1',
    enemyColor: '#22d3ee'
  },
  {
    level: 7,
    title: { cs: 'Shadow Dojo', en: 'Shadow Dojo' },
    archetype: 'shadow',
    enemyName: { cs: 'AI Shadow Sensei', en: 'AI Shadow Sensei' },
    skyTop: '#09090b',
    skyBot: '#27102a',
    floorColor: '#18181b',
    enemyColor: '#f43f5e'
  }
];

export type HitResolution =
  | 'none'
  | 'ko'
  | 'parried'
  | 'blocked'
  | 'guard_break'
  | 'clash';

export function createFighter(
  id: 'player' | 'enemy',
  x: number,
  facing: 1 | -1,
  archetype: ArchetypeId,
  color: string,
  accent: string
): Fighter {
  return {
    id,
    x,
    vx: 0,
    facing,
    state: 'IDLE',
    stateFrames: 0,
    hasHitThisSwing: false,
    dashCooldownFrames: 0,
    iFrames: 0,
    color,
    accent,
    archetype
  };
}

export function setFighterState(f: Fighter, state: FighterState, frames: number = 0): void {
  f.state = state;
  f.stateFrames = frames;
  if (state === 'LIGHT_STARTUP' || state === 'HEAVY_STARTUP') {
    f.hasHitThisSwing = false;
  }
}

export function resolveAttackInteraction(
  attacker: Fighter,
  defender: Fighter,
  parryCounterOnly: boolean = false
): HitResolution {
  const isLight = attacker.state === 'LIGHT_ACTIVE';
  const isHeavy = attacker.state === 'HEAVY_ACTIVE';
  if (!isLight && !isHeavy) return 'none';
  if (attacker.hasHitThisSwing) return 'none';

  const reach = isLight ? FRAME_DATA.LIGHT_REACH : FRAME_DATA.HEAVY_REACH;
  const dx = (defender.x - attacker.x) * attacker.facing;
  if (dx < -10 || dx > reach) return 'none';

  if (defender.iFrames > 0 || defender.state === 'DEAD') return 'none';

  attacker.hasHitThisSwing = true;

  // Simultaneous active clash
  if (
    (isLight && defender.state === 'LIGHT_ACTIVE') ||
    (isHeavy && defender.state === 'HEAVY_ACTIVE')
  ) {
    return 'clash';
  }

  // Light interrupts Heavy startup
  if (isLight && defender.state === 'HEAVY_STARTUP') {
    if (parryCounterOnly) return 'blocked';
    setFighterState(defender, 'DEAD', 60);
    return 'ko';
  }

  // Perfect Parry reflects both Light and Heavy
  if (defender.state === 'PARRY_WINDOW') {
    setFighterState(attacker, 'STUNNED', FRAME_DATA.STUN_PARRY);
    return 'parried';
  }

  // Held Block
  if (defender.state === 'BLOCK') {
    if (isHeavy) {
      setFighterState(defender, 'STUNNED', FRAME_DATA.STUN_GUARD_BREAK);
      return 'guard_break';
    }
    return 'blocked';
  }

  if (parryCounterOnly && defender.state !== 'STUNNED') {
    return 'blocked';
  }

  setFighterState(defender, 'DEAD', 60);
  return 'ko';
}

export function generateDailyGauntlet(rng: SeededRNG): {
  modifier: DailyDojoMod;
  arenas: ArenaConfig[];
} {
  const mods: DailyDojoMod[] = ['slipperyRain', 'parryCounterOnly', 'narrowArena', 'turbo15'];
  const modifier = rng.pick(mods);
  const pool = rng.shuffle(ONE_HIT_ARENAS);
  return {
    modifier,
    arenas: pool.slice(0, 5)
  };
}

export function computeOneHitRank(score: number, won: boolean, parries: number): RankGrade {
  if (!won) return 'C';
  if (score >= 1600 || parries >= 4) return 'S';
  if (score >= 1100) return 'A';
  return 'B';
}

export function buildOneHitShareText(
  mode: GameMode,
  dailyNumber: number,
  level: number,
  won: boolean,
  score: number,
  parries: number,
  stagesCleared: number,
  lang: Lang
): string {
  const header =
    mode === 'daily'
      ? `⚔️🥊 1-Hit Dojo #${dailyNumber} — ${won ? 'MASTER' : `${stagesCleared}/5`}`
      : `⚔️🥊 1-Hit Dojo Lv.${level} — ${won ? 'WIN' : 'KO'}`;
  const line2 =
    lang === 'cs'
      ? `⚡ Skóre: ${score} | 🛡️ Parry: ${parries}`
      : `⚡ Score: ${score} | 🛡️ Parries: ${parries}`;
  return [header, line2, won ? '🥷⚔️🏆' : '🥷💥'].join('\n');
}

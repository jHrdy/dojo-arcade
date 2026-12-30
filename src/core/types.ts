import type { SoundEngine } from './audio';
import type { SeededRNG } from './daily';
import type { Lang, LocalizedText } from './i18n';
import type { GameStorage } from './storage';

export type GameMode = 'daily' | 'campaign' | 'endless';
export type GameCategory = 'action' | 'sports' | 'puzzle' | 'fighting';
export type GameRegion = 'jp' | 'it';
export type RankGrade = 'S' | 'A' | 'B' | 'C';

export interface GameMeta {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  category: GameCategory;
  region: GameRegion;
  tags: LocalizedText[];
  accentColor: string;
  iconSvg: string;
  supportsDaily: boolean;
  supportsCampaign: boolean;
  supportsEndless: boolean;
  totalLevels: number;
  controls: {
    desktop: LocalizedText;
    mobile: LocalizedText;
  };
  howToPlay: LocalizedText[];
}

export interface GameResult {
  won: boolean;
  mode: GameMode;
  level?: number;
  score: number;
  rank?: RankGrade;
  summary: string;
  stats: Array<{ label: LocalizedText; value: string }>;
  shareText: string;
}

export interface GameContext {
  container: HTMLElement;
  mode: GameMode;
  level: number;
  lang: Lang;
  dateKey: string;
  dailyNumber: number;
  rng: SeededRNG;
  audio: SoundEngine;
  storage: GameStorage;
  onComplete: (result: GameResult) => void;
  onExit: () => void;
}

export interface GameInstance {
  destroy(): void;
  pause?(): void;
  resume?(): void;
  restart?(): void;
}

export interface DailyStatus {
  completed: boolean;
  won?: boolean;
  label: LocalizedText;
}

export interface GameModule {
  meta: GameMeta;
  mount(ctx: GameContext): GameInstance;
  getDailyStatus(storage: GameStorage, dateKey: string): DailyStatus;
}

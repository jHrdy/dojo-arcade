import { parseDateKeyToUtcDays } from './daily';
import type { Lang } from './i18n';
import type { RankGrade } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DailyRecord {
  won: boolean;
  score: number;
  rank?: RankGrade;
  summary: string;
  shareText?: string;
}

export interface LevelRecord {
  score: number;
  rank?: RankGrade;
}

export interface GameSaveData {
  currentStreak: number;
  bestStreak: number;
  lastDailyDate: string | null;
  dailyResults: Record<string, DailyRecord>;
  dailySnapshots: Record<string, unknown>;
  unlockedLevel: number;
  completedLevels: Record<number, LevelRecord>;
  bestEndlessScore: number;
}

export interface ArcadeSaveSchema {
  version: 1;
  lang: Lang;
  muted: boolean;
  games: Record<string, GameSaveData>;
}

const STORAGE_KEY = 'dojo_arcade_v1';

function createEmptyGameSave(): GameSaveData {
  return {
    currentStreak: 0,
    bestStreak: 0,
    lastDailyDate: null,
    dailyResults: {},
    dailySnapshots: {},
    unlockedLevel: 1,
    completedLevels: {},
    bestEndlessScore: 0
  };
}

function createDefaultSchema(): ArcadeSaveSchema {
  return {
    version: 1,
    lang: 'cs',
    muted: false,
    games: {}
  };
}

function getSafeStorage(custom?: StorageLike): StorageLike {
  if (custom) return custom;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fallback to in-memory
  }
  const memory = new Map<string, string>();
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
      memory.set(k, v);
    }
  };
}

export class GameStorage {
  private readonly backend: StorageLike;
  private data: ArcadeSaveSchema;

  constructor(backend?: StorageLike) {
    this.backend = getSafeStorage(backend);
    this.data = this.load();
  }

  private load(): ArcadeSaveSchema {
    try {
      const raw = this.backend.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSchema();
      const parsed = JSON.parse(raw) as Partial<ArcadeSaveSchema>;
      if (parsed.version !== 1) return createDefaultSchema();
      return {
        version: 1,
        lang: parsed.lang === 'en' ? 'en' : 'cs',
        muted: Boolean(parsed.muted),
        games: typeof parsed.games === 'object' && parsed.games !== null ? parsed.games : {}
      };
    } catch {
      return createDefaultSchema();
    }
  }

  private persist(): void {
    try {
      this.backend.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota errors cleanly
    }
  }

  private ensureGame(gameId: string): GameSaveData {
    const existing = this.data.games[gameId];
    if (existing) {
      return existing;
    }
    const fresh = createEmptyGameSave();
    this.data.games[gameId] = fresh;
    return fresh;
  }

  getLang(): Lang {
    return this.data.lang;
  }

  setLang(lang: Lang): void {
    this.data.lang = lang;
    this.persist();
  }

  isMuted(): boolean {
    return this.data.muted;
  }

  setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.persist();
  }

  getGameData(gameId: string): GameSaveData {
    return this.ensureGame(gameId);
  }

  getDailyResult(gameId: string, dateKey: string): DailyRecord | null {
    return this.ensureGame(gameId).dailyResults[dateKey] ?? null;
  }

  getDailySnapshot<T>(gameId: string, dateKey: string): T | null {
    const snap = this.ensureGame(gameId).dailySnapshots[dateKey];
    return snap !== undefined ? (snap as T) : null;
  }

  setDailySnapshot(gameId: string, dateKey: string, snapshot: unknown): void {
    const game = this.ensureGame(gameId);
    game.dailySnapshots[dateKey] = snapshot;
    this.pruneOldEntries(game.dailySnapshots, 14);
    this.persist();
  }

  clearDailySnapshot(gameId: string, dateKey: string): void {
    const game = this.ensureGame(gameId);
    delete game.dailySnapshots[dateKey];
    this.persist();
  }

  recordDailyResult(gameId: string, dateKey: string, record: DailyRecord): void {
    const game = this.ensureGame(gameId);
    const alreadyRecorded = Boolean(game.dailyResults[dateKey]);
    game.dailyResults[dateKey] = record;

    if (!alreadyRecorded) {
      if (record.won) {
        if (game.lastDailyDate) {
          const dayDiff = parseDateKeyToUtcDays(dateKey) - parseDateKeyToUtcDays(game.lastDailyDate);
          if (dayDiff === 1) {
            game.currentStreak += 1;
          } else if (dayDiff > 1 || dayDiff < 0) {
            game.currentStreak = 1;
          }
        } else {
          game.currentStreak = 1;
        }
        game.bestStreak = Math.max(game.bestStreak, game.currentStreak);
      } else {
        game.currentStreak = 0;
      }
      game.lastDailyDate = dateKey;
    }

    this.pruneOldEntries(game.dailyResults, 60);
    this.persist();
  }

  recordCampaignLevel(
    gameId: string,
    level: number,
    score: number,
    totalLevels: number,
    rank?: RankGrade
  ): void {
    const game = this.ensureGame(gameId);
    const prev = game.completedLevels[level];
    const bestScore = prev ? Math.max(prev.score, score) : score;
    const bestRank = pickBetterRank(prev?.rank, rank);
    game.completedLevels[level] = { score: bestScore, rank: bestRank };
    if (level >= game.unlockedLevel && level < totalLevels) {
      game.unlockedLevel = level + 1;
    }
    this.persist();
  }

  recordEndlessScore(gameId: string, score: number): void {
    const game = this.ensureGame(gameId);
    if (score > game.bestEndlessScore) {
      game.bestEndlessScore = score;
      this.persist();
    }
  }

  getBestOverallStreak(): number {
    let best = 0;
    for (const g of Object.values(this.data.games)) {
      if (g.currentStreak > best) best = g.currentStreak;
    }
    return best;
  }

  getCompletedTodayCount(gameIds: string[], dateKey: string): number {
    let count = 0;
    for (const id of gameIds) {
      const rec = this.getDailyResult(id, dateKey);
      if (rec && rec.won) count += 1;
    }
    return count;
  }

  private pruneOldEntries(map: Record<string, unknown>, keepCount: number): void {
    const keys = Object.keys(map).sort();
    while (keys.length > keepCount) {
      const oldest = keys.shift();
      if (oldest) delete map[oldest];
    }
  }
}

const RANK_ORDER: Record<RankGrade, number> = { S: 4, A: 3, B: 2, C: 1 };

function pickBetterRank(a?: RankGrade, b?: RankGrade): RankGrade | undefined {
  if (!a) return b;
  if (!b) return a;
  return RANK_ORDER[a] >= RANK_ORDER[b] ? a : b;
}

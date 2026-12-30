import { describe, expect, it } from 'vitest';
import { GameStorage, type StorageLike } from '../src/core/storage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    }
  };
}

describe('GameStorage', () => {
  it('tracks consecutive daily wins as streak and resets on miss or gap', () => {
    const backend = createMemoryStorage();
    const store = new GameStorage(backend);

    store.recordDailyResult('burger-mastermind', '2026-12-28', {
      won: true,
      score: 800,
      summary: '3/6'
    });
    expect(store.getGameData('burger-mastermind').currentStreak).toBe(1);

    store.recordDailyResult('burger-mastermind', '2026-12-29', {
      won: true,
      score: 900,
      summary: '2/6'
    });
    expect(store.getGameData('burger-mastermind').currentStreak).toBe(2);
    expect(store.getGameData('burger-mastermind').bestStreak).toBe(2);

    // Gap day resets streak back to 1 on win
    store.recordDailyResult('burger-mastermind', '2026-12-31', {
      won: true,
      score: 700,
      summary: '4/6'
    });
    expect(store.getGameData('burger-mastermind').currentStreak).toBe(1);
    expect(store.getGameData('burger-mastermind').bestStreak).toBe(2);

    // Loss sets currentStreak to 0
    store.recordDailyResult('burger-mastermind', '2027-01-01', {
      won: false,
      score: 0,
      summary: 'X/6'
    });
    expect(store.getGameData('burger-mastermind').currentStreak).toBe(0);
    expect(store.getGameData('burger-mastermind').bestStreak).toBe(2);
  });

  it('persists language, mute, and campaign level unlocks', () => {
    const backend = createMemoryStorage();
    const store1 = new GameStorage(backend);
    store1.setLang('en');
    store1.setMuted(true);
    store1.recordCampaignLevel('ronin-burger', 1, 1500, 8, 'A');

    const store2 = new GameStorage(backend);
    expect(store2.getLang()).toBe('en');
    expect(store2.isMuted()).toBe(true);
    expect(store2.getGameData('ronin-burger').unlockedLevel).toBe(2);
    expect(store2.getGameData('ronin-burger').completedLevels[1]?.rank).toBe('A');
  });
});

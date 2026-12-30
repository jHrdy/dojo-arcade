import type { GameModule } from '../core/types';
import { arenaRomaGame } from './arena-roma';
import { beachDojoGame } from './beach-dojo';
import { burgerShotGame } from './burger-shot';
import { mercatoPesceGame } from './mercato-pesce';
import { oneHitDojoGame } from './one-hit-dojo';
import { vespaPizzaGame } from './vespa-pizza';

/**
 * Central registry of all games shown on the Landing Hub.
 * To add a new game, create a folder in `src/games/<id>/` exporting a `GameModule`
 * and append it to this array.
 */
export const GAME_REGISTRY: readonly GameModule[] = [
  burgerShotGame,
  oneHitDojoGame,
  beachDojoGame,
  vespaPizzaGame,
  mercatoPesceGame,
  arenaRomaGame
];

export function findGameById(id: string): GameModule | undefined {
  return GAME_REGISTRY.find((g) => g.meta.id === id);
}

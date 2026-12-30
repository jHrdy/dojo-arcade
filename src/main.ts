import './styles/tokens.css';
import './styles/hub.css';
import './styles/shell.css';

import { SoundEngine } from './core/audio';
import { GameStorage } from './core/storage';
import type { GameMode } from './core/types';
import { GAME_REGISTRY, findGameById } from './games/registry';
import { mountGameShell } from './ui/GameShell';
import { mountLandingHub } from './ui/LandingHub';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root #app element not found');
}

const storage = new GameStorage();
const audio = new SoundEngine(storage.isMuted());

let activeCleanup: (() => void) | null = null;

function parseRoute(): { view: 'hub' } | { view: 'play'; gameId: string; mode: GameMode; level: number } {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'play' && parts[1]) {
    const modeRaw = parts[2];
    const mode: GameMode =
      modeRaw === 'campaign' || modeRaw === 'endless' ? modeRaw : 'daily';
    const levelNum = Number.parseInt(parts[3] ?? '1', 10);
    const level = Number.isFinite(levelNum) && levelNum >= 1 ? levelNum : 1;
    return { view: 'play', gameId: parts[1], mode, level };
  }
  return { view: 'hub' };
}

function navigate(hash: string): void {
  if (window.location.hash === hash) {
    renderRoute();
  } else {
    window.location.hash = hash;
  }
}

function syncDocLang(): void {
  document.documentElement.lang = storage.getLang();
}

function renderRoute(): void {
  activeCleanup?.();
  activeCleanup = null;
  syncDocLang();

  const route = parseRoute();
  if (route.view === 'play') {
    const game = findGameById(route.gameId);
    if (game) {
      activeCleanup = mountGameShell({
        root: root!,
        game,
        mode: route.mode,
        level: Math.min(route.level, game.meta.totalLevels),
        storage,
        audio,
        onExit: () => navigate('#/'),
        onNavigateLevel: (nextLvl) =>
          navigate(`#/play/${game.meta.id}/campaign/${nextLvl}`)
      });
      return;
    }
  }

  activeCleanup = mountLandingHub({
    root: root!,
    games: GAME_REGISTRY,
    storage,
    audio,
    onLangChange: () => syncDocLang(),
    onLaunch: (gameId, mode, level) => {
      navigate(`#/play/${gameId}/${mode}/${level}`);
    }
  });
}

window.addEventListener('hashchange', renderRoute);
renderRoute();

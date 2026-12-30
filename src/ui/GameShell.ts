import type { SoundEngine } from '../core/audio';
import { createDailyRng, createRandomRng, getDailyNumber, getLocalDateKey } from '../core/daily';
import type { Lang } from '../core/i18n';
import { UI_TEXT, tr } from '../core/i18n';
import type { GameStorage } from '../core/storage';
import type { GameInstance, GameMode, GameModule, GameResult } from '../core/types';
import { showResultModal } from './ResultModal';

export interface GameShellOptions {
  root: HTMLElement;
  game: GameModule;
  mode: GameMode;
  level: number;
  storage: GameStorage;
  audio: SoundEngine;
  onExit: () => void;
  onNavigateLevel: (level: number) => void;
}

export function mountGameShell(opts: GameShellOptions): () => void {
  const lang: Lang = opts.storage.getLang();
  const dateKey = getLocalDateKey();
  const dailyNumber = getDailyNumber(dateKey);

  let activeInstance: GameInstance | null = null;
  let resultModalCleanup: (() => void) | null = null;
  let controlsModalCleanup: (() => void) | null = null;
  let pausedByVisibility = false;

  opts.root.innerHTML = '';

  const shell = document.createElement('div');
  shell.className = 'shell-root';

  const topbar = document.createElement('header');
  topbar.className = 'shell-topbar';

  const left = document.createElement('div');
  left.className = 'shell-left';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'pill-btn';
  backBtn.textContent = `← ${tr(UI_TEXT.backToMenu, lang)}`;
  backBtn.addEventListener('click', () => {
    opts.audio.play('uiClick');
    opts.onExit();
  });

  const titleGroup = document.createElement('div');
  titleGroup.className = 'shell-title-group';
  const titleEl = document.createElement('span');
  titleEl.className = 'shell-title';
  titleEl.textContent = tr(opts.game.meta.title, lang);

  const modeBadge = document.createElement('span');
  modeBadge.className = 'shell-mode-badge';
  modeBadge.style.borderColor = opts.game.meta.accentColor;
  modeBadge.textContent =
    opts.mode === 'daily'
      ? `${tr(UI_TEXT.dailyNumberPrefix, lang)}${dailyNumber}`
      : opts.mode === 'campaign'
        ? `${tr(UI_TEXT.modeCampaign, lang)} • ${tr(UI_TEXT.levelLabel, lang)} ${opts.level}`
        : tr(UI_TEXT.modeEndless, lang);

  titleGroup.append(titleEl, modeBadge);
  left.append(backBtn, titleGroup);

  const right = document.createElement('div');
  right.className = 'shell-right';

  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.className = 'pill-btn';
  helpBtn.textContent = `? ${tr(UI_TEXT.controlsBtn, lang)}`;
  helpBtn.addEventListener('click', () => {
    opts.audio.play('uiClick');
    activeInstance?.pause?.();
    controlsModalCleanup?.();
    controlsModalCleanup = openGuideModal(opts.game, lang, false, () => {
      controlsModalCleanup = null;
      if (!pausedByVisibility) activeInstance?.resume?.();
    });
  });

  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 'pill-btn';
  restartBtn.textContent = `↻ ${tr(UI_TEXT.restartBtn, lang)}`;
  restartBtn.addEventListener('click', () => {
    opts.audio.play('uiClick');
    resultModalCleanup?.();
    resultModalCleanup = null;
    if (activeInstance?.restart) {
      activeInstance.restart();
    } else {
      mountGame();
    }
  });

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'pill-btn';
  const syncMuteBtn = () => {
    const m = opts.storage.isMuted();
    muteBtn.textContent = m ? '🔇' : '🔊';
  };
  syncMuteBtn();
  muteBtn.addEventListener('click', () => {
    const next = !opts.storage.isMuted();
    opts.storage.setMuted(next);
    opts.audio.setMuted(next);
    if (!next) opts.audio.play('uiClick');
    syncMuteBtn();
  });

  const padToggleBtn = document.createElement('button');
  padToggleBtn.type = 'button';
  padToggleBtn.className = 'pill-btn';
  padToggleBtn.title = lang === 'cs' ? 'Dotykový ovladač' : 'Touch Gamepad';
  padToggleBtn.textContent = '📱';
  padToggleBtn.addEventListener('click', () => {
    opts.audio.play('uiClick');
    const active = shell.classList.toggle('force-touch-controls');
    padToggleBtn.classList.toggle('active', active);
  });

  right.append(padToggleBtn, helpBtn, restartBtn, muteBtn);
  topbar.append(left, right);

  const stage = document.createElement('main');
  stage.className = 'shell-stage';

  const mountEl = document.createElement('div');
  mountEl.className = 'shell-mount';
  stage.appendChild(mountEl);

  const pauseBanner = document.createElement('div');
  pauseBanner.className = 'pause-banner';
  const pauseBox = document.createElement('div');
  pauseBox.className = 'pause-box';
  const pauseTitle = document.createElement('h2');
  pauseTitle.style.margin = '0';
  pauseTitle.textContent = tr(UI_TEXT.pausedBadge, lang);
  const resumeBtn = document.createElement('button');
  resumeBtn.type = 'button';
  resumeBtn.className = 'btn-primary';
  resumeBtn.textContent = tr(UI_TEXT.resumeBtn, lang);
  resumeBtn.addEventListener('click', () => {
    pausedByVisibility = false;
    pauseBanner.classList.remove('open');
    activeInstance?.resume?.();
  });
  pauseBox.append(pauseTitle, resumeBtn);
  pauseBanner.appendChild(pauseBox);

  shell.append(topbar, stage, pauseBanner);
  opts.root.appendChild(shell);

  const handleComplete = (result: GameResult) => {
    if (result.won) {
      opts.audio.play('win');
    } else {
      opts.audio.play('lose');
    }

    if (result.mode === 'daily') {
      opts.storage.recordDailyResult(opts.game.meta.id, dateKey, {
        won: result.won,
        score: result.score,
        rank: result.rank,
        summary: result.summary,
        shareText: result.shareText
      });
    } else if (result.mode === 'campaign' && result.won) {
      opts.storage.recordCampaignLevel(
        opts.game.meta.id,
        opts.level,
        result.score,
        opts.game.meta.totalLevels,
        result.rank
      );
    } else if (result.mode === 'endless') {
      opts.storage.recordEndlessScore(opts.game.meta.id, result.score);
    }

    const save = opts.storage.getGameData(opts.game.meta.id);
    const hasNextLevel =
      result.mode === 'campaign' && result.won && opts.level < opts.game.meta.totalLevels;

    resultModalCleanup?.();
    resultModalCleanup = showResultModal({
      meta: opts.game.meta,
      result,
      lang,
      streak: save.currentStreak,
      onReplay: () => {
        if (activeInstance?.restart) {
          activeInstance.restart();
        } else {
          mountGame();
        }
      },
      onNextLevel: hasNextLevel ? () => opts.onNavigateLevel(opts.level + 1) : undefined,
      onExit: opts.onExit
    });
  };

  function mountGame(): GameInstance {
    activeInstance?.destroy();
    mountEl.innerHTML = '';

    const rng =
      opts.mode === 'daily'
        ? createDailyRng(opts.game.meta.id, dateKey)
        : createRandomRng();

    const instance = opts.game.mount({
      container: mountEl,
      mode: opts.mode,
      level: opts.level,
      lang,
      dateKey,
      dailyNumber,
      rng,
      audio: opts.audio,
      storage: opts.storage,
      onComplete: handleComplete,
      onExit: opts.onExit
    });
    activeInstance = instance;
    return instance;
  }

  const onVisibilityChange = () => {
    if (document.hidden && activeInstance?.pause) {
      pausedByVisibility = true;
      activeInstance.pause();
      pauseBanner.classList.add('open');
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const initialInstance = mountGame();
  initialInstance.pause?.();
  controlsModalCleanup = openGuideModal(opts.game, lang, true, () => {
    controlsModalCleanup = null;
    opts.audio.play('uiClick');
    activeInstance?.resume?.();
  });

  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (pausedByVisibility) pauseBanner.classList.remove('open');
    resultModalCleanup?.();
    controlsModalCleanup?.();
    activeInstance?.destroy();
    activeInstance = null;
  };
}

function openGuideModal(
  game: GameModule,
  lang: Lang,
  isIntro: boolean,
  onClose: () => void
): () => void {
  const backdrop = document.createElement('div');
  backdrop.className = 'level-picker-backdrop';
  const modal = document.createElement('div');
  modal.className = 'level-picker-modal';

  const head = document.createElement('div');
  head.className = 'level-picker-head';
  const h2 = document.createElement('h2');
  h2.textContent = `${tr(game.meta.title, lang)} — ${tr(UI_TEXT.howToPlayTitle, lang)}`;
  head.appendChild(h2);

  if (!isIntro) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pill-btn';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', close);
    head.appendChild(closeBtn);
  }

  const rulesBox = document.createElement('div');
  rulesBox.className = 'result-stat';
  const rulesLbl = document.createElement('div');
  rulesLbl.className = 'result-stat-label';
  rulesLbl.textContent = tr(UI_TEXT.rulesLabel, lang);
  const ul = document.createElement('ul');
  ul.style.margin = '8px 0 0';
  ul.style.paddingLeft = '18px';
  ul.style.display = 'flex';
  ul.style.flexDirection = 'column';
  ul.style.gap = '6px';
  ul.style.fontSize = '0.88rem';
  ul.style.lineHeight = '1.4';
  ul.style.color = '#e2e8f0';
  for (const rule of game.meta.howToPlay) {
    const li = document.createElement('li');
    li.textContent = tr(rule, lang);
    ul.appendChild(li);
  }
  rulesBox.append(rulesLbl, ul);

  const desk = document.createElement('div');
  desk.className = 'result-stat';
  const deskLbl = document.createElement('div');
  deskLbl.className = 'result-stat-label';
  deskLbl.textContent = tr(UI_TEXT.desktopControls, lang);
  const deskVal = document.createElement('div');
  deskVal.style.marginTop = '5px';
  deskVal.style.fontSize = '0.86rem';
  deskVal.textContent = tr(game.meta.controls.desktop, lang);
  desk.append(deskLbl, deskVal);

  const mob = document.createElement('div');
  mob.className = 'result-stat';
  const mobLbl = document.createElement('div');
  mobLbl.className = 'result-stat-label';
  mobLbl.textContent = tr(UI_TEXT.mobileControls, lang);
  const mobVal = document.createElement('div');
  mobVal.style.marginTop = '5px';
  mobVal.style.fontSize = '0.86rem';
  mobVal.textContent = tr(game.meta.controls.mobile, lang);
  mob.append(mobLbl, mobVal);

  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = isIntro ? 'btn-primary' : 'btn-secondary';
  okBtn.style.setProperty('--card-accent', game.meta.accentColor);
  okBtn.textContent = isIntro
    ? `▶ ${tr(UI_TEXT.startGameBtn, lang)}`
    : tr(UI_TEXT.close, lang);
  okBtn.addEventListener('click', close);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || (!isIntro && e.code === 'Escape')) {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  modal.append(head, rulesBox, desk, mob, okBtn);
  backdrop.appendChild(modal);
  if (!isIntro) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  }
  document.body.appendChild(backdrop);

  function cleanup(): void {
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  }

  function close(): void {
    cleanup();
    onClose();
  }

  return cleanup;
}

import type { SoundEngine } from '../core/audio';
import { formatCountdown, getDailyNumber, getLocalDateKey, getMsUntilMidnight } from '../core/daily';
import type { Lang, LocalizedText } from '../core/i18n';
import { UI_TEXT, tr } from '../core/i18n';
import type { GameStorage } from '../core/storage';
import type { GameCategory, GameMode, GameModule, GameRegion } from '../core/types';

const FLAG_SVG: Record<GameRegion, string> = {
  jp: `<svg class="flag-svg" viewBox="0 0 24 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#ffffff"/><circle cx="12" cy="8" r="4.5" fill="#bc002d"/></svg>`,
  it: `<svg class="flag-svg" viewBox="0 0 24 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><clipPath id="it-clip"><rect width="24" height="16" rx="2"/></clipPath><g clip-path="url(#it-clip)"><rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#ffffff"/><rect x="16" width="8" height="16" fill="#ce2b37"/></g></svg>`
};

export interface LandingHubOptions {
  root: HTMLElement;
  games: readonly GameModule[];
  storage: GameStorage;
  audio: SoundEngine;
  onLaunch: (gameId: string, mode: GameMode, level: number) => void;
  onLangChange: (lang: Lang) => void;
}

export function mountLandingHub(opts: LandingHubOptions): () => void {
  let currentCategory: GameCategory | 'all' = 'all';
  let currentRegion: GameRegion | 'all' = 'all';
  let pickerCleanup: (() => void) | null = null;

  const render = () => {
    const lang = opts.storage.getLang();
    const dateKey = getLocalDateKey();
    const dailyNum = getDailyNumber(dateKey);
    const totalGames = opts.games.length;
    const completedToday = opts.storage.getCompletedTodayCount(
      opts.games.map((g) => g.meta.id),
      dateKey
    );
    const bestStreak = opts.storage.getBestOverallStreak();

    opts.root.innerHTML = '';

    const container = document.createElement('div');
    container.className = 'hub-container';

    // Hero
    const hero = document.createElement('section');
    hero.className = 'hub-hero';

    const heroTop = document.createElement('div');
    heroTop.className = 'hub-hero-top';

    const brand = document.createElement('div');
    brand.className = 'hub-brand';
    const badge = document.createElement('div');
    badge.className = 'hub-logo-badge';
    badge.textContent = '⛩️';
    const brandText = document.createElement('div');
    const h1 = document.createElement('h1');
    h1.textContent = tr(UI_TEXT.brandTitle, lang);
    const tag = document.createElement('p');
    tag.textContent = tr(UI_TEXT.brandTagline, lang);
    brandText.append(h1, tag);
    brand.append(badge, brandText);

    const toolbar = document.createElement('div');
    toolbar.className = 'hub-toolbar';

    // Language switch
    const langSwitch = document.createElement('div');
    langSwitch.className = 'lang-switch';
    for (const code of ['cs', 'en'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = code === 'cs' ? 'CZ' : 'EN';
      if (lang === code) btn.classList.add('active');
      btn.addEventListener('click', () => {
        opts.audio.play('uiClick');
        opts.storage.setLang(code);
        opts.onLangChange(code);
        render();
      });
      langSwitch.appendChild(btn);
    }

    // Mute button
    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'pill-btn';
    const updateMuteLabel = () => {
      const muted = opts.storage.isMuted();
      muteBtn.textContent = muted
        ? `🔇 ${tr(UI_TEXT.soundOff, lang)}`
        : `🔊 ${tr(UI_TEXT.soundOn, lang)}`;
    };
    updateMuteLabel();
    muteBtn.addEventListener('click', () => {
      const next = !opts.storage.isMuted();
      opts.storage.setMuted(next);
      opts.audio.setMuted(next);
      if (!next) opts.audio.play('uiClick');
      updateMuteLabel();
    });

    toolbar.append(langSwitch, muteBtn);
    heroTop.append(brand, toolbar);

    // Stats Bar
    const statsBar = document.createElement('div');
    statsBar.className = 'hub-stats-bar';

    const todayBox = document.createElement('div');
    todayBox.className = 'hub-stat-box';
    const todayLbl = document.createElement('div');
    todayLbl.className = 'hub-stat-label';
    todayLbl.textContent = `${tr(UI_TEXT.completedToday, lang)} (${dateKey} • #${dailyNum})`;
    const todayVal = document.createElement('div');
    todayVal.className = 'hub-stat-value';
    todayVal.textContent = `${completedToday} / ${totalGames}`;
    const track = document.createElement('div');
    track.className = 'hub-progress-track';
    const fill = document.createElement('div');
    fill.className = 'hub-progress-fill';
    fill.style.width = `${totalGames > 0 ? Math.round((completedToday / totalGames) * 100) : 0}%`;
    track.appendChild(fill);
    todayBox.append(todayLbl, todayVal, track);

    const streakBox = document.createElement('div');
    streakBox.className = 'hub-stat-box';
    const streakLbl = document.createElement('div');
    streakLbl.className = 'hub-stat-label';
    streakLbl.textContent = tr(UI_TEXT.bestStreak, lang);
    const streakVal = document.createElement('div');
    streakVal.className = 'hub-stat-value';
    streakVal.textContent = `🔥 ${bestStreak} ${tr(UI_TEXT.daysShort, lang)}`;
    streakBox.append(streakLbl, streakVal);

    const resetBox = document.createElement('div');
    resetBox.className = 'hub-stat-box';
    const resetLbl = document.createElement('div');
    resetLbl.className = 'hub-stat-label';
    resetLbl.textContent = tr(UI_TEXT.nextReset, lang);
    const resetVal = document.createElement('div');
    resetVal.className = 'hub-stat-value';
    resetVal.textContent = formatCountdown(getMsUntilMidnight());
    resetBox.append(resetLbl, resetVal);

    statsBar.append(todayBox, streakBox, resetBox);
    hero.append(heroTop, statsBar);

    // Filter row: Region SVG flags + Category filters
    const filters = document.createElement('div');
    filters.className = 'hub-filters';

    const regionGroup = document.createElement('div');
    regionGroup.className = 'region-filter-group';

    const allRegBtn = document.createElement('button');
    allRegBtn.type = 'button';
    allRegBtn.className = `pill-btn${currentRegion === 'all' ? ' active' : ''}`;
    allRegBtn.textContent = `🌍 ${tr(UI_TEXT.filterAll, lang)}`;
    allRegBtn.addEventListener('click', () => {
      opts.audio.play('uiClick');
      currentRegion = 'all';
      render();
    });
    regionGroup.appendChild(allRegBtn);

    for (const reg of ['jp', 'it'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill-btn flag-pill${currentRegion === reg ? ' active' : ''}`;
      btn.title = tr(reg === 'jp' ? UI_TEXT.regionJapan : UI_TEXT.regionItaly, lang);
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = FLAG_SVG[reg];
      btn.addEventListener('click', () => {
        opts.audio.play('uiClick');
        currentRegion = reg;
        render();
      });
      regionGroup.appendChild(btn);
    }
    filters.appendChild(regionGroup);

    const availableCats = new Set(opts.games.map((g) => g.meta.category));
    const allFilterDefs: Array<{ id: GameCategory | 'all'; label: LocalizedText }> = [
      { id: 'all', label: UI_TEXT.filterAll },
      { id: 'puzzle', label: UI_TEXT.filterPuzzle },
      { id: 'action', label: UI_TEXT.filterAction },
      { id: 'fighting', label: UI_TEXT.filterFighting },
      { id: 'sports', label: UI_TEXT.filterSports }
    ];
    const filterDefs = allFilterDefs.filter((f) => f.id === 'all' || availableCats.has(f.id));
    for (const f of filterDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill-btn${currentCategory === f.id ? ' active' : ''}`;
      btn.textContent = tr(f.label, lang);
      btn.addEventListener('click', () => {
        opts.audio.play('uiClick');
        currentCategory = f.id;
        render();
      });
      filters.appendChild(btn);
    }

    // Games grid
    const grid = document.createElement('div');
    grid.className = 'games-grid';

    const visibleGames = opts.games.filter((g) => {
      const catOk = currentCategory === 'all' || g.meta.category === currentCategory;
      const regOk = currentRegion === 'all' || g.meta.region === currentRegion;
      return catOk && regOk;
    });

    for (const game of visibleGames) {
      const save = opts.storage.getGameData(game.meta.id);
      const dailyStatus = game.getDailyStatus(opts.storage, dateKey);

      const card = document.createElement('article');
      card.className = 'game-card';
      card.style.setProperty('--card-accent', game.meta.accentColor);

      const head = document.createElement('div');
      head.className = 'game-card-head';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'game-card-icon';
      iconWrap.innerHTML = game.meta.iconSvg;

      const badgeEl = document.createElement('span');
      badgeEl.className = `daily-badge ${
        dailyStatus.completed ? (dailyStatus.won ? 'done' : 'missed') : 'ready'
      }`;
      badgeEl.textContent = `${dailyStatus.completed ? (dailyStatus.won ? '✓' : '✕') : '★'} ${tr(
        dailyStatus.label,
        lang
      )}`;

      head.append(iconWrap, badgeEl);

      const titleBlock = document.createElement('div');
      const titleRow = document.createElement('div');
      titleRow.className = 'game-card-title-row';
      const title = document.createElement('h2');
      title.className = 'game-card-title';
      title.textContent = tr(game.meta.title, lang);
      const flagWrap = document.createElement('span');
      flagWrap.className = 'card-flag-wrap';
      flagWrap.title = tr(
        game.meta.region === 'jp' ? UI_TEXT.regionJapan : UI_TEXT.regionItaly,
        lang
      );
      flagWrap.innerHTML = FLAG_SVG[game.meta.region];
      titleRow.append(title, flagWrap);
      const sub = document.createElement('p');
      sub.className = 'game-card-sub';
      sub.textContent = tr(game.meta.subtitle, lang);
      titleBlock.append(titleRow, sub);

      const desc = document.createElement('p');
      desc.className = 'game-card-desc';
      desc.textContent = tr(game.meta.description, lang);

      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'game-card-tags';
      for (const t of game.meta.tags) {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = tr(t, lang);
        tagsWrap.appendChild(chip);
      }

      const metaRow = document.createElement('div');
      metaRow.className = 'game-card-meta';
      const completedLvls = Object.keys(save.completedLevels).length;
      const lvlText = document.createElement('span');
      lvlText.textContent = `${tr(UI_TEXT.campaignLevels, lang)}: ${completedLvls}/${game.meta.totalLevels}`;
      const streakText = document.createElement('span');
      streakText.textContent = `🔥 ${save.currentStreak}`;
      metaRow.append(lvlText, streakText);

      const actions = document.createElement('div');
      actions.className = 'game-card-actions';

      const dailyBtn = document.createElement('button');
      dailyBtn.type = 'button';
      dailyBtn.className = 'btn-primary';
      dailyBtn.textContent = dailyStatus.completed
        ? tr(UI_TEXT.viewDaily, lang)
        : tr(UI_TEXT.playDaily, lang);
      dailyBtn.addEventListener('click', () => {
        opts.audio.play('uiClick');
        opts.onLaunch(game.meta.id, 'daily', 1);
      });

      const secondBtn = document.createElement('button');
      secondBtn.type = 'button';
      secondBtn.className = 'btn-secondary';
      secondBtn.textContent = `${tr(UI_TEXT.campaignLevels, lang)} (${game.meta.totalLevels})`;
      secondBtn.addEventListener('click', () => {
        opts.audio.play('uiClick');
        pickerCleanup?.();
        pickerCleanup = openLevelPicker(game, opts.storage, lang, (mode, lvl) => {
          opts.onLaunch(game.meta.id, mode, lvl);
        });
      });

      actions.append(dailyBtn, secondBtn);
      card.append(head, titleBlock, desc, tagsWrap, metaRow, actions);
      grid.appendChild(card);
    }

    // Future slot card
    if (currentCategory === 'all') {
      const slot = document.createElement('article');
      slot.className = 'game-card game-card-slot';
      const plus = document.createElement('div');
      plus.style.fontSize = '2rem';
      plus.textContent = '＋';
      const stitle = document.createElement('h3');
      stitle.style.margin = '0';
      stitle.textContent = tr(UI_TEXT.comingSoonTitle, lang);
      const sdesc = document.createElement('p');
      sdesc.className = 'game-card-desc';
      sdesc.style.flexGrow = '0';
      sdesc.textContent = tr(UI_TEXT.comingSoonDesc, lang);
      slot.append(plus, stitle, sdesc);
      grid.appendChild(slot);
    }

    container.append(hero, filters, grid);
    opts.root.appendChild(container);

    const timerUpdate = () => {
      resetVal.textContent = formatCountdown(getMsUntilMidnight());
    };
    return timerUpdate;
  };

  let tickFn = render();
  const intervalId = window.setInterval(() => {
    tickFn();
  }, 1000);

  return () => {
    window.clearInterval(intervalId);
    pickerCleanup?.();
  };
}

function openLevelPicker(
  game: GameModule,
  storage: GameStorage,
  lang: Lang,
  onPick: (mode: GameMode, level: number) => void
): () => void {
  const save = storage.getGameData(game.meta.id);

  const backdrop = document.createElement('div');
  backdrop.className = 'level-picker-backdrop';
  const modal = document.createElement('div');
  modal.className = 'level-picker-modal';

  const head = document.createElement('div');
  head.className = 'level-picker-head';
  const h2 = document.createElement('h2');
  h2.textContent = `${tr(game.meta.title, lang)} — ${tr(UI_TEXT.selectLevel, lang)}`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pill-btn';
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', cleanup);
  head.append(h2, closeBtn);

  const grid = document.createElement('div');
  grid.className = 'levels-grid';

  for (let lvl = 1; lvl <= game.meta.totalLevels; lvl++) {
    const unlocked = lvl <= save.unlockedLevel;
    const record = save.completedLevels[lvl];
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'level-tile';
    tile.disabled = !unlocked;

    const label = document.createElement('span');
    label.textContent = unlocked ? `${tr(UI_TEXT.levelLabel, lang)} ${lvl}` : `🔒 ${lvl}`;

    const rank = document.createElement('span');
    rank.className = 'level-tile-rank';
    rank.textContent = record
      ? `${record.rank ?? '✓'} • ${record.score}`
      : unlocked
        ? '▶'
        : tr(UI_TEXT.locked, lang);

    tile.append(label, rank);
    tile.addEventListener('click', () => {
      cleanup();
      onPick('campaign', lvl);
    });
    grid.appendChild(tile);
  }

  modal.append(head, grid);

  if (game.meta.supportsEndless) {
    const endlessBtn = document.createElement('button');
    endlessBtn.type = 'button';
    endlessBtn.className = 'btn-secondary';
    endlessBtn.textContent = `∞ ${tr(UI_TEXT.endlessMode, lang)} (Best: ${save.bestEndlessScore})`;
    endlessBtn.addEventListener('click', () => {
      cleanup();
      onPick('endless', 1);
    });
    modal.appendChild(endlessBtn);
  }

  backdrop.appendChild(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanup();
  });
  document.body.appendChild(backdrop);

  function cleanup(): void {
    backdrop.remove();
  }

  return cleanup;
}

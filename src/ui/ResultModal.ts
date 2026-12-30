import type { Lang } from '../core/i18n';
import { UI_TEXT, tr } from '../core/i18n';
import { copyToClipboard, showToast } from '../core/share';
import type { GameMeta, GameResult } from '../core/types';

export interface ResultModalOptions {
  meta: GameMeta;
  result: GameResult;
  lang: Lang;
  streak: number;
  onReplay: () => void;
  onNextLevel?: () => void;
  onExit: () => void;
}

export function showResultModal(opts: ResultModalOptions): () => void {
  const backdrop = document.createElement('div');
  backdrop.className = 'result-backdrop';

  const card = document.createElement('div');
  card.className = 'result-card';

  const header = document.createElement('div');
  header.className = 'result-header';

  const titleWrap = document.createElement('div');
  const title = document.createElement('h2');
  title.textContent = opts.result.won
    ? `🏆 ${tr(UI_TEXT.victory, opts.lang)}`
    : `💥 ${tr(UI_TEXT.defeat, opts.lang)}`;
  const sub = document.createElement('div');
  sub.style.color = 'var(--text-secondary)';
  sub.style.fontSize = '0.88rem';
  sub.textContent = `${tr(opts.meta.title, opts.lang)} • ${opts.result.summary}`;
  titleWrap.append(title, sub);
  header.appendChild(titleWrap);

  if (opts.result.rank) {
    const rankPill = document.createElement('div');
    rankPill.className = 'rank-pill';
    rankPill.textContent = opts.result.rank;
    header.appendChild(rankPill);
  }

  const statsGrid = document.createElement('div');
  statsGrid.className = 'result-stats';

  const statItems: Array<{ label: string; value: string }> = [
    { label: tr(UI_TEXT.scoreLabel, opts.lang), value: String(opts.result.score) },
    ...(opts.result.mode === 'daily'
      ? [{ label: tr(UI_TEXT.streakLabel, opts.lang), value: `🔥 ${opts.streak}` }]
      : []),
    ...opts.result.stats.map((s) => ({
      label: tr(s.label, opts.lang),
      value: s.value
    }))
  ];

  for (const st of statItems) {
    const box = document.createElement('div');
    box.className = 'result-stat';
    const lbl = document.createElement('div');
    lbl.className = 'result-stat-label';
    lbl.textContent = st.label;
    const val = document.createElement('div');
    val.className = 'result-stat-val';
    val.textContent = st.value;
    box.append(lbl, val);
    statsGrid.appendChild(box);
  }

  const sharePreview = document.createElement('pre');
  sharePreview.className = 'result-share-preview';
  sharePreview.textContent = opts.result.shareText;

  const actions = document.createElement('div');
  actions.className = 'result-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn-primary';
  copyBtn.style.setProperty('--card-accent', opts.meta.accentColor);
  copyBtn.textContent = `📋 ${tr(UI_TEXT.copyResult, opts.lang)}`;
  copyBtn.addEventListener('click', async () => {
    const ok = await copyToClipboard(opts.result.shareText);
    if (ok) showToast(tr(UI_TEXT.copiedToast, opts.lang));
  });
  actions.appendChild(copyBtn);

  const row = document.createElement('div');
  row.className = 'result-actions-row';

  if (opts.onNextLevel) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn-secondary';
    nextBtn.textContent = `▶ ${tr(UI_TEXT.nextLevel, opts.lang)}`;
    nextBtn.addEventListener('click', () => {
      cleanup();
      opts.onNextLevel?.();
    });
    row.appendChild(nextBtn);
  } else {
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'btn-secondary';
    replayBtn.textContent = `↻ ${tr(UI_TEXT.playAgain, opts.lang)}`;
    replayBtn.addEventListener('click', () => {
      cleanup();
      opts.onReplay();
    });
    row.appendChild(replayBtn);
  }

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'btn-secondary';
  menuBtn.textContent = `← ${tr(UI_TEXT.backToMenu, opts.lang)}`;
  menuBtn.addEventListener('click', () => {
    cleanup();
    opts.onExit();
  });
  row.appendChild(menuBtn);

  actions.appendChild(row);
  card.append(header, statsGrid, sharePreview, actions);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);

  const cleanup = () => {
    backdrop.remove();
  };

  return cleanup;
}

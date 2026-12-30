export type Lang = 'cs' | 'en';

export interface LocalizedText {
  cs: string;
  en: string;
}

export function tr(text: LocalizedText, lang: Lang): string {
  return text[lang];
}

export const UI_TEXT = {
  brandTitle: { cs: 'DOJO ARCADE', en: 'DOJO ARCADE' },
  brandTagline: {
    cs: 'Denní výzvy & 2D arkády bez serveru — čistý skill v prohlížeči',
    en: 'Daily challenges & 2D arcades — zero backend, pure browser skill'
  },
  nextReset: { cs: 'Další denní výzvy za', en: 'Next daily challenges in' },
  completedToday: { cs: 'Splněno dnes', en: 'Completed today' },
  bestStreak: { cs: 'Nejlepší série', en: 'Best streak' },
  daysShort: { cs: 'dní', en: 'days' },
  soundOn: { cs: 'Zvuk ZAP', en: 'Sound ON' },
  soundOff: { cs: 'Zvuk VYP', en: 'Sound OFF' },
  filterAll: { cs: 'Všechny', en: 'All' },
  regionJapan: { cs: 'Japonsko', en: 'Japan' },
  regionItaly: { cs: 'Itálie', en: 'Italy' },
  filterAction: { cs: 'Akce', en: 'Action' },
  filterSports: { cs: 'Sport', en: 'Sports' },
  filterPuzzle: { cs: 'Logika', en: 'Puzzle' },
  filterFighting: { cs: 'Bojovka', en: 'Fighting' },
  dailyDone: { cs: 'Dnes splněno', en: 'Done today' },
  dailyFailed: { cs: 'Dnes nezdoláno', en: 'Missed today' },
  dailyReady: { cs: 'Denní výzva', en: 'Daily Challenge' },
  playDaily: { cs: 'Hrát denní výzvu', en: 'Play Daily' },
  viewDaily: { cs: 'Zobrazit dnešek', en: 'View Today' },
  campaignLevels: { cs: 'Levely', en: 'Levels' },
  endlessMode: { cs: 'Volná hra', en: 'Endless' },
  selectLevel: { cs: 'Vyber level', en: 'Select Level' },
  locked: { cs: 'Zamčeno', en: 'Locked' },
  levelLabel: { cs: 'Level', en: 'Level' },
  comingSoonTitle: { cs: 'Další hry již brzy', en: 'More games coming soon' },
  comingSoonDesc: {
    cs: 'Modulární architektura portálu — přidání nové hry zabere jeden zápis do registru.',
    en: 'Modular arcade architecture — adding a new game only takes one registry entry.'
  },
  backToMenu: { cs: 'Menu', en: 'Menu' },
  controlsBtn: { cs: 'Ovládání', en: 'Controls' },
  restartBtn: { cs: 'Restart', en: 'Restart' },
  pausedBadge: { cs: 'POZASTAVENO', en: 'PAUSED' },
  resumeBtn: { cs: 'Pokračovat', en: 'Resume' },
  modeDaily: { cs: 'Denní výzva', en: 'Daily' },
  modeCampaign: { cs: 'Kampaň', en: 'Campaign' },
  modeEndless: { cs: 'Volná hra', en: 'Endless' },
  victory: { cs: 'Vítězství!', en: 'Victory!' },
  defeat: { cs: 'Porážka', en: 'Defeat' },
  scoreLabel: { cs: 'Skóre', en: 'Score' },
  rankLabel: { cs: 'Hodnocení', en: 'Rank' },
  streakLabel: { cs: 'Série', en: 'Streak' },
  copyResult: { cs: 'Kopírovat výsledek', en: 'Copy Result' },
  copiedToast: { cs: 'Výsledek zkopírován do schránky!', en: 'Result copied to clipboard!' },
  nextLevel: { cs: 'Další level', en: 'Next Level' },
  playAgain: { cs: 'Hrát znovu', en: 'Play Again' },
  desktopControls: { cs: 'Klávesnice / Myš', en: 'Keyboard / Mouse' },
  mobileControls: { cs: 'Mobil / Dotyk', en: 'Mobile / Touch' },
  close: { cs: 'Zavřít', en: 'Close' },
  howToPlayTitle: { cs: 'Jak hrát', en: 'How to Play' },
  startGameBtn: { cs: 'Hrát!', en: 'Play!' },
  rulesLabel: { cs: 'Pravidla & Mechaniky', en: 'Rules & Mechanics' },
  progressLabel: { cs: 'Postup', en: 'Progress' },
  dailyNumberPrefix: { cs: 'Denní #', en: 'Daily #' }
} as const;

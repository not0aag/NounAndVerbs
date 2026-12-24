import type { GameMode, LeaderboardEntry, PlayerProgress, PlayerSettings } from '../types';

export const STORAGE_KEY = 'nounAndVerbs.progress.v1';

export const defaultSettings = (): PlayerSettings => ({
  sound: true,
  music: false,
  volume: 0.55,
  reducedMotion: false,
  showTransliteration: true,
});

export const defaultProgress = (): PlayerProgress => ({
  version: 1,
  xp: 0,
  streak: 0,
  lastPlayDate: null,
  highScores: {},
  leaderboard: [],
  achievements: [],
  srs: {},
  settings: defaultSettings(),
  dailyBest: {},
  stats: { answered: 0, correct: 0, bestCombo: 0, reviews: 0 },
});

export function migrateProgress(raw: unknown): PlayerProgress {
  const fallback = defaultProgress();
  if (!raw || typeof raw !== 'object') return fallback;
  const data = raw as Partial<PlayerProgress> & { hindiGameHighScore?: number };
  const settings = { ...fallback.settings, ...(data.settings ?? {}) };
  return {
    version: 1,
    xp: numberOr(data.xp, 0),
    streak: numberOr(data.streak, 0),
    lastPlayDate: typeof data.lastPlayDate === 'string' ? data.lastPlayDate : null,
    highScores: data.highScores && typeof data.highScores === 'object' ? data.highScores : {},
    leaderboard: Array.isArray(data.leaderboard) ? data.leaderboard.slice(0, 10) : [],
    achievements: Array.isArray(data.achievements) ? data.achievements : [],
    srs: data.srs && typeof data.srs === 'object' ? data.srs : {},
    settings,
    dailyBest: data.dailyBest && typeof data.dailyBest === 'object' ? data.dailyBest : {},
    stats: {
      answered: numberOr(data.stats?.answered, 0),
      correct: numberOr(data.stats?.correct, 0),
      bestCombo: numberOr(data.stats?.bestCombo, 0),
      reviews: numberOr(data.stats?.reviews, 0),
    },
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function loadProgress(storage: Pick<Storage, 'getItem'> = localStorage): PlayerProgress {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacy = storage.getItem('hindiGameHighScore');
      const progress = defaultProgress();
      if (legacy) {
        progress.highScores.classic = Number.parseInt(legacy, 10) || 0;
      }
      return progress;
    }
    return migrateProgress(JSON.parse(raw) as unknown);
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress, storage: Pick<Storage, 'setItem'> = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

export function exportProgress(progress: PlayerProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function importProgress(text: string): PlayerProgress {
  return migrateProgress(JSON.parse(text) as unknown);
}

export function recordHighScore(progress: PlayerProgress, mode: GameMode, score: number): PlayerProgress {
  const previous = progress.highScores[mode] ?? 0;
  if (score <= previous) return progress;
  return { ...progress, highScores: { ...progress.highScores, [mode]: score } };
}

export function pushLeaderboard(progress: PlayerProgress, entry: LeaderboardEntry): PlayerProgress {
  const leaderboard = [...progress.leaderboard, entry]
    .sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))
    .slice(0, 10);
  return { ...progress, leaderboard };
}

export function applyStreak(progress: PlayerProgress, today: string): PlayerProgress {
  if (progress.lastPlayDate === today) return progress;
  if (!progress.lastPlayDate) {
    return { ...progress, streak: 1, lastPlayDate: today };
  }
  const previous = new Date(`${progress.lastPlayDate}T00:00:00Z`);
  const current = new Date(`${today}T00:00:00Z`);
  const deltaDays = Math.round((current.getTime() - previous.getTime()) / 86_400_000);
  const streak = deltaDays === 1 ? progress.streak + 1 : 1;
  return { ...progress, streak, lastPlayDate: today };
}

export function unlock(progress: PlayerProgress, id: string): PlayerProgress {
  if (progress.achievements.includes(id)) return progress;
  return { ...progress, achievements: [...progress.achievements, id] };
}

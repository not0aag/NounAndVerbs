import type { AchievementDef, GameMode, PlayerProgress } from '../types';
import { unlock } from './storage';

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-correct', title: 'पहला कदम', detail: 'Answer your first word correctly.' },
  { id: 'combo-5', title: 'Combo Spark', detail: 'Reach a 5-answer combo.' },
  { id: 'combo-10', title: 'Arena Heat', detail: 'Reach a 10-answer combo.' },
  { id: 'classic-clear', title: 'Classic Scholar', detail: 'Clear every classic level.' },
  { id: 'daily-done', title: 'Daily Challenger', detail: 'Finish a daily challenge.' },
  { id: 'streak-3', title: 'Three-Day Flame', detail: 'Keep a 3-day streak.' },
  { id: 'streak-7', title: 'Week of Words', detail: 'Keep a 7-day streak.' },
  { id: 'review-20', title: 'Leitner Regular', detail: 'Review 20 spaced-repetition cards.' },
  { id: 'duel-win', title: 'Duel Victor', detail: 'Win a local 2-player duel.' },
  { id: 'xp-500', title: 'Rising Rank', detail: 'Earn 500 XP.' },
  { id: 'perfect-run', title: 'Clean Sheet', detail: 'Finish a run with no mistakes.' },
];

export function evaluateAchievements(
  progress: PlayerProgress,
  event: {
    mode: GameMode;
    combo: number;
    won: boolean;
    mistakes: number;
    daily: boolean;
    duelWin: boolean;
  },
): PlayerProgress {
  let next = progress;
  if (progress.stats.correct >= 1) next = unlock(next, 'first-correct');
  if (event.combo >= 5 || progress.stats.bestCombo >= 5) next = unlock(next, 'combo-5');
  if (event.combo >= 10 || progress.stats.bestCombo >= 10) next = unlock(next, 'combo-10');
  if (event.mode === 'classic' && event.won) next = unlock(next, 'classic-clear');
  if (event.daily) next = unlock(next, 'daily-done');
  if (next.streak >= 3) next = unlock(next, 'streak-3');
  if (next.streak >= 7) next = unlock(next, 'streak-7');
  if (next.stats.reviews >= 20) next = unlock(next, 'review-20');
  if (event.duelWin) next = unlock(next, 'duel-win');
  if (next.xp >= 500) next = unlock(next, 'xp-500');
  if (event.won && event.mistakes === 0) next = unlock(next, 'perfect-run');
  return next;
}

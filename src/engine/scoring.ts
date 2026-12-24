import type { GameMode } from '../types';

export const BASE_POINTS = 10;
export const HINT_PENALTY = 4;
export const MAX_COMBO_MULTIPLIER = 8;

export function comboMultiplier(combo: number): number {
  if (combo <= 1) return 1;
  return Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.floor((combo - 1) / 2));
}

export function scoreForCorrect(combo: number, hintUsed: boolean, timeBonus = 0): number {
  const raw = BASE_POINTS * comboMultiplier(combo) + Math.max(0, timeBonus);
  return Math.max(1, hintUsed ? raw - HINT_PENALTY : raw);
}

export function xpForRun(score: number, correct: number, mode: GameMode): number {
  const modeBonus = mode === 'daily' ? 20 : mode === 'classic' ? 8 : 12;
  return Math.max(5, Math.round(score / 4) + correct * 2 + modeBonus);
}

export function levelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1);
}

export function xpIntoLevel(xp: number): { level: number; current: number; needed: number } {
  const level = levelFromXp(xp);
  const floor = 40 * (level - 1) ** 2;
  const ceil = 40 * level ** 2;
  return { level, current: xp - floor, needed: ceil - floor };
}

export function arcadeTimeLimitMs(level: number, boss: boolean): number {
  const base = Math.max(2800, 7200 - (level - 1) * 550);
  return boss ? Math.round(base * 0.62) : base;
}

export function survivalTimeLimitMs(answered: number): number {
  return Math.max(2200, 6500 - answered * 80);
}

export function isBossRound(correctCount: number): boolean {
  return correctCount > 0 && correctCount % 8 === 0;
}

export function classicLevelFromScore(score: number, maxLevel: number): number {
  return Math.min(maxLevel, Math.floor(score / 5) + 1);
}

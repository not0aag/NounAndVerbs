import { describe, expect, it } from 'vitest';
import {
  arcadeTimeLimitMs,
  classicLevelFromScore,
  comboMultiplier,
  isBossRound,
  levelFromXp,
  scoreForCorrect,
  xpForRun,
} from '../src/engine/scoring';

describe('scoring and progression', () => {
  it('raises the combo multiplier every two hits', () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(20)).toBe(8);
  });

  it('awards more points for longer combos and less after a hint', () => {
    expect(scoreForCorrect(1, false)).toBe(10);
    expect(scoreForCorrect(3, false)).toBe(20);
    expect(scoreForCorrect(3, true)).toBe(16);
  });

  it('levels classic play every five correct answers', () => {
    expect(classicLevelFromScore(0, 6)).toBe(1);
    expect(classicLevelFromScore(5, 6)).toBe(2);
    expect(classicLevelFromScore(30, 6)).toBe(6);
  });

  it('shortens arcade timers and flags boss rounds', () => {
    expect(arcadeTimeLimitMs(1, false)).toBeGreaterThan(arcadeTimeLimitMs(4, false));
    expect(arcadeTimeLimitMs(2, true)).toBeLessThan(arcadeTimeLimitMs(2, false));
    expect(isBossRound(8)).toBe(true);
    expect(isBossRound(7)).toBe(false);
  });

  it('converts score into XP and rank', () => {
    expect(xpForRun(40, 4, 'arcade')).toBeGreaterThan(10);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(400)).toBeGreaterThan(1);
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyStreak,
  defaultProgress,
  exportProgress,
  importProgress,
  migrateProgress,
  pushLeaderboard,
  recordHighScore,
} from '../src/engine/storage';

describe('progress storage', () => {
  it('migrates empty or legacy payloads', () => {
    const migrated = migrateProgress({});
    expect(migrated.version).toBe(1);
    expect(migrated.settings.sound).toBe(true);
  });

  it('keeps high scores, leaderboard, and streaks', () => {
    let progress = defaultProgress();
    progress = recordHighScore(progress, 'arcade', 120);
    progress = recordHighScore(progress, 'arcade', 80);
    expect(progress.highScores.arcade).toBe(120);
    progress = pushLeaderboard(progress, { initials: 'NV', score: 120, mode: 'arcade', date: '2026-12-24' });
    expect(progress.leaderboard[0]?.initials).toBe('NV');
    progress = applyStreak(progress, '2026-12-24');
    progress = applyStreak(progress, '2026-12-25');
    expect(progress.streak).toBe(2);
    progress = applyStreak(progress, '2026-12-27');
    expect(progress.streak).toBe(1);
  });

  it('round-trips export and import', () => {
    const progress = recordHighScore(defaultProgress(), 'daily', 44);
    const restored = importProgress(exportProgress(progress));
    expect(restored.highScores.daily).toBe(44);
  });
});

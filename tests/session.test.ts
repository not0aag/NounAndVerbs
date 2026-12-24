import { describe, expect, it } from 'vitest';
import { bundledCatalog, maxLevel, wordsForLevel } from '../src/engine/catalog';
import { applyAnswer, continueSession, createSession, tickTimeout, useHint } from '../src/engine/session';

const catalog = bundledCatalog();

function playCorrect(mode: 'classic' | 'arcade' | 'daily', steps: number) {
  let session = createSession({ mode, catalog, now: 1_000, dateKey: '2026-12-24' });
  for (let i = 0; i < steps; i += 1) {
    if (!session.current || session.over) break;
    session = applyAnswer(session, session.current.type, 1_100);
    if (session.over) break;
    session = continueSession(session, 1_200);
  }
  return session;
}

describe('game sessions', () => {
  it('starts classic mode on a real level-1 word from the full catalog', () => {
    const session = createSession({ mode: 'classic', catalog });
    expect(session.current).not.toBeNull();
    expect(session.current?.level).toBe(1);
    expect(catalog.words.length).toBeGreaterThan(3);
  });

  it('advances classic levels without crashing through the full ladder', () => {
    const session = playCorrect('classic', 5 * maxLevel(catalog));
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.level).toBe(maxLevel(catalog));
    expect(wordsForLevel(catalog, session.level).length).toBeGreaterThan(0);
  });

  it('ends arcade when lives run out', () => {
    let session = createSession({ mode: 'arcade', catalog, now: 0 });
    for (let i = 0; i < 3; i += 1) {
      const wrong = session.current?.type === 'noun' ? 'verb' : 'noun';
      session = applyAnswer(session, wrong, 10);
      if (!session.over) session = continueSession(session, 20);
    }
    expect(session.over).toBe(true);
    expect(session.won).toBe(false);
  });

  it('seeds the daily challenge from the date', () => {
    const a = createSession({ mode: 'daily', catalog, dateKey: '2026-12-24' });
    const b = createSession({ mode: 'daily', catalog, dateKey: '2026-12-24' });
    const c = createSession({ mode: 'daily', catalog, dateKey: '2026-12-25' });
    expect(a.queue.map((word) => word.id)).toEqual(b.queue.map((word) => word.id));
    expect(a.queue.map((word) => word.id)).not.toEqual(c.queue.map((word) => word.id));
    expect(a.queue).toHaveLength(10);
  });

  it('does not spend the last classic life on a hint', () => {
    let session = createSession({ mode: 'classic', catalog, now: 0 });
    session = { ...session, lives: 1 };
    const hinted = useHint(session);
    expect(hinted.lives).toBe(1);
    expect(hinted.hintUsed).toBe(false);
    expect(hinted.over).toBe(false);
  });

  it('treats a timer expiry as a miss in arcade mode', () => {
    const session = createSession({ mode: 'arcade', catalog, now: 0 });
    const timed = tickTimeout(session, 20_000);
    expect(timed.lastResult?.correct).toBe(false);
    expect(timed.lives).toBe(2);
  });
});

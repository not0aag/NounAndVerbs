import { describe, expect, it } from 'vitest';
import { createCard, dueCards, reviewCard, upsertMiss } from '../src/engine/srs';

describe('Leitner spaced repetition', () => {
  it('promotes a correct card and demotes a miss', () => {
    const start = createCard('kitaab', 0);
    const promoted = reviewCard(start, true, 0);
    expect(promoted.box).toBe(2);
    const missed = reviewCard(promoted, false, 10);
    expect(missed.box).toBe(1);
    expect(missed.missed).toBe(1);
  });

  it('returns due cards first', () => {
    const cards = {
      a: { ...createCard('a', 0), dueAt: 50 },
      b: { ...createCard('b', 0), dueAt: 5 },
    };
    expect(dueCards(cards, 10).map((card) => card.wordId)).toEqual(['b']);
  });

  it('records a miss into box 1', () => {
    const next = upsertMiss({}, 'paanee', 100);
    expect(next.paanee?.box).toBe(1);
    expect(next.paanee?.missed).toBe(1);
  });
});

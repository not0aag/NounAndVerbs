import type { SrsCard } from '../types';

export const LEITNER_BOXES = 5;
export const BOX_DELAYS_MS = [0, 10 * 60 * 1000, 24 * 60 * 60 * 1000, 3 * 24 * 60 * 60 * 1000, 7 * 24 * 60 * 60 * 1000];

export function createCard(wordId: string, now = Date.now()): SrsCard {
  return { wordId, box: 1, dueAt: now, seen: 0, missed: 0 };
}

export function reviewCard(card: SrsCard, correct: boolean, now = Date.now()): SrsCard {
  const nextBox = correct ? Math.min(LEITNER_BOXES, card.box + 1) : 1;
  const delay = BOX_DELAYS_MS[nextBox - 1] ?? 0;
  return {
    wordId: card.wordId,
    box: nextBox,
    dueAt: now + delay,
    seen: card.seen + 1,
    missed: card.missed + (correct ? 0 : 1),
  };
}

export function isDue(card: SrsCard, now = Date.now()): boolean {
  return card.dueAt <= now;
}

export function dueCards(cards: Record<string, SrsCard>, now = Date.now()): SrsCard[] {
  return Object.values(cards)
    .filter((card) => isDue(card, now))
    .sort((a, b) => a.box - b.box || a.dueAt - b.dueAt);
}

export function upsertMiss(cards: Record<string, SrsCard>, wordId: string, now = Date.now()): Record<string, SrsCard> {
  const existing = cards[wordId] ?? createCard(wordId, now);
  return { ...cards, [wordId]: reviewCard(existing, false, now) };
}

export function upsertHit(cards: Record<string, SrsCard>, wordId: string, now = Date.now()): Record<string, SrsCard> {
  const existing = cards[wordId] ?? createCard(wordId, now);
  return { ...cards, [wordId]: reviewCard(existing, true, now) };
}

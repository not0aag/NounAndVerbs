import type { AnswerRecord, GameMode, PartOfSpeech, WordCatalog, WordEntry } from '../types';
import { maxLevel, wordsForLevel } from './catalog';
import { hashSeed, mulberry32, pickOne, shuffle, todayKey } from './rng';
import {
  arcadeTimeLimitMs,
  classicLevelFromScore,
  isBossRound,
  scoreForCorrect,
  survivalTimeLimitMs,
} from './scoring';

export interface SessionConfig {
  mode: GameMode;
  catalog: WordCatalog;
  now?: number;
  dateKey?: string;
  reviewIds?: string[];
}

export interface SessionState {
  mode: GameMode;
  catalog: WordCatalog;
  queue: WordEntry[];
  index: number;
  current: WordEntry | null;
  score: number;
  combo: number;
  bestCombo: number;
  lives: number;
  level: number;
  correct: number;
  mistakes: number;
  answered: number;
  hintUsed: boolean;
  over: boolean;
  won: boolean;
  boss: boolean;
  timeLimitMs: number | null;
  startedAt: number;
  deadline: number | null;
  history: AnswerRecord[];
  usedIds: Set<string>;
  random: () => number;
  awaitingContinue: boolean;
  lastResult: AnswerRecord | null;
  duel: {
    turn: 1 | 2;
    scores: [number, number];
    remaining: number;
  } | null;
}

const TIME_ATTACK_MS = 60_000;
const DUEL_ROUNDS = 12;

export function createSession(config: SessionConfig): SessionState {
  const dateKey = config.dateKey ?? todayKey();
  const random =
    config.mode === 'daily' ? mulberry32(hashSeed(`noun-verbs-${dateKey}`)) : Math.random;
  const queue = buildQueue(config, random);
  const current = queue[0] ?? null;
  const startedAt = config.now ?? Date.now();
  const timeLimitMs = initialTimeLimit(config.mode, 1, false, 0);
  return {
    mode: config.mode,
    catalog: config.catalog,
    queue,
    index: 0,
    current,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: startingLives(config.mode),
    level: 1,
    correct: 0,
    mistakes: 0,
    answered: 0,
    hintUsed: false,
    over: current === null,
    won: false,
    boss: false,
    timeLimitMs,
    startedAt,
    deadline: deadlineFor(config.mode, startedAt, timeLimitMs),
    history: [],
    usedIds: new Set(current ? [current.id] : []),
    random,
    awaitingContinue: false,
    lastResult: null,
    duel:
      config.mode === 'duel'
        ? { turn: 1, scores: [0, 0], remaining: DUEL_ROUNDS }
        : null,
  };
}

function startingLives(mode: GameMode): number {
  if (mode === 'classic' || mode === 'arcade') return 3;
  if (mode === 'survival') return 1;
  return 99;
}

function initialTimeLimit(mode: GameMode, level: number, boss: boolean, answered: number): number | null {
  if (mode === 'arcade') return arcadeTimeLimitMs(level, boss);
  if (mode === 'survival') return survivalTimeLimitMs(answered);
  if (mode === 'timeAttack') return TIME_ATTACK_MS;
  if (mode === 'daily') return 12_000;
  return null;
}

function deadlineFor(mode: GameMode, startedAt: number, timeLimitMs: number | null): number | null {
  if (mode === 'timeAttack') return startedAt + TIME_ATTACK_MS;
  if (timeLimitMs && (mode === 'arcade' || mode === 'survival' || mode === 'daily')) {
    return startedAt + timeLimitMs;
  }
  return null;
}

function buildQueue(config: SessionConfig, random: () => number): WordEntry[] {
  const { catalog, mode } = config;
  if (mode === 'learn') {
    return shuffle(catalog.words.filter((word) => word.level === 1), random);
  }
  if (mode === 'review') {
    const ids = new Set(config.reviewIds ?? []);
    const due = catalog.words.filter((word) => ids.has(word.id));
    return shuffle(due.length > 0 ? due : catalog.words.slice(0, 8), random);
  }
  if (mode === 'daily') {
    return shuffle(catalog.words, random).slice(0, 10);
  }
  if (mode === 'classic') {
    return shuffle(wordsForLevel(catalog, 1), random);
  }
  return shuffle(catalog.words, random);
}

export function useHint(session: SessionState): SessionState {
  if (session.over || session.awaitingContinue || !session.current || session.hintUsed) return session;
  if (session.mode === 'classic' && session.lives <= 1) return session;
  const lives = session.mode === 'classic' ? session.lives - 1 : session.lives;
  return { ...session, hintUsed: true, lives };
}

export function applyAnswer(
  session: SessionState,
  chosen: PartOfSpeech | null,
  now = Date.now(),
): SessionState {
  if (session.over || session.awaitingContinue || !session.current) return session;
  const timedOut = chosen === null;
  const correct = !timedOut && chosen === session.current.type;
  const record: AnswerRecord = {
    wordId: session.current.id,
    word: session.current.word,
    expected: session.current.type,
    chosen,
    correct,
    hintUsed: session.hintUsed,
  };

  let next: SessionState = {
    ...session,
    history: [...session.history, record],
    answered: session.answered + 1,
    hintUsed: false,
    awaitingContinue: true,
    lastResult: record,
    deadline: session.mode === 'timeAttack' ? session.deadline : null,
  };

  if (correct) {
    const combo = session.combo + 1;
    const remaining = session.deadline ? Math.max(0, session.deadline - now) : 0;
    const timeBonus =
      session.mode === 'arcade' || session.mode === 'survival'
        ? Math.round(remaining / 400)
        : 0;
    const gained = scoreForCorrect(combo, record.hintUsed, timeBonus);
    next = {
      ...next,
      combo,
      bestCombo: Math.max(session.bestCombo, combo),
      correct: session.correct + 1,
      score: session.score + gained,
    };
    if (next.duel) {
      const scores: [number, number] =
        next.duel.turn === 1
          ? [next.duel.scores[0] + gained, next.duel.scores[1]]
          : [next.duel.scores[0], next.duel.scores[1] + gained];
      next = { ...next, duel: { ...next.duel, scores } };
    }
  } else {
    next = {
      ...next,
      combo: 0,
      mistakes: session.mistakes + 1,
      lives: session.lives - (losesLife(session.mode) ? 1 : 0),
    };
  }

  if (session.mode === 'classic') {
    next.level = classicLevelFromScore(next.correct, maxLevel(session.catalog));
  } else if (session.mode === 'arcade') {
    next.level = Math.min(maxLevel(session.catalog), Math.floor(next.correct / 5) + 1);
    next.boss = isBossRound(next.correct);
  }

  if (shouldFinish(next, now)) {
    return finish(next, didWin(next));
  }
  return next;
}

export function continueSession(session: SessionState, now = Date.now()): SessionState {
  if (session.over || !session.awaitingContinue) return session;
  if (shouldFinish(session, now)) {
    return finish(session, didWin(session));
  }
  return dealNext({ ...session, awaitingContinue: false, lastResult: session.lastResult }, now);
}

function shouldFinish(session: SessionState, now: number): boolean {
  if (session.mode === 'timeAttack' && session.deadline && now >= session.deadline) return true;
  if (session.lives <= 0) return true;
  if (session.mode === 'classic' && session.correct >= 5 * maxLevel(session.catalog)) return true;
  if (session.mode === 'daily' && session.answered >= session.queue.length) return true;
  if (session.duel && session.duel.remaining - 1 <= 0) return true;
  if ((session.mode === 'learn' || session.mode === 'review') && session.index + 1 >= session.queue.length) {
    return true;
  }
  return false;
}

function didWin(session: SessionState): boolean {
  if (session.lives <= 0) return false;
  if (session.mode === 'classic') return session.correct >= 5 * maxLevel(session.catalog);
  if (session.mode === 'daily' || session.mode === 'learn' || session.mode === 'review') {
    return session.mistakes === 0;
  }
  if (session.duel) return session.duel.scores[0] !== session.duel.scores[1];
  return session.score > 0;
}

function losesLife(mode: GameMode): boolean {
  return mode === 'classic' || mode === 'arcade' || mode === 'survival';
}

function dealNext(session: SessionState, now: number): SessionState {
  let duel = session.duel;
  if (duel) {
    duel = {
      ...duel,
      remaining: duel.remaining - 1,
      turn: duel.turn === 1 ? 2 : 1,
    };
  }
  const nextWord = nextWordFor({ ...session, duel });
  if (!nextWord) {
    return finish({ ...session, duel }, session.mistakes === 0);
  }
  const timeLimitMs = initialTimeLimit(session.mode, session.level, session.boss, session.answered);
  const usedIds = new Set(session.usedIds);
  usedIds.add(nextWord.id);
  return {
    ...session,
    duel,
    current: nextWord,
    index: session.index + 1,
    usedIds,
    timeLimitMs,
    awaitingContinue: false,
    deadline:
      session.mode === 'timeAttack'
        ? session.deadline
        : deadlineFor(session.mode, now, timeLimitMs),
  };
}

function nextWordFor(session: SessionState): WordEntry | null {
  if (session.mode === 'classic') {
    const pool = wordsForLevel(session.catalog, session.level);
    const unused = pool.filter((word) => word.id !== session.current?.id);
    return unused.length > 0 ? pickOne(unused, session.random) : pickOne(pool, session.random);
  }
  if (session.mode === 'learn' || session.mode === 'review' || session.mode === 'daily') {
    return session.queue[session.index + 1] ?? null;
  }
  const unused = session.catalog.words.filter((word) => !session.usedIds.has(word.id));
  if (unused.length > 0) return pickOne(unused, session.random);
  return pickOne(session.catalog.words, session.random);
}

function finish(session: SessionState, won: boolean): SessionState {
  return { ...session, over: true, won, awaitingContinue: false, deadline: null };
}

export function tickTimeout(session: SessionState, now = Date.now()): SessionState {
  if (session.over || session.awaitingContinue || !session.deadline) return session;
  if (now < session.deadline) return session;
  if (session.mode === 'timeAttack') {
    return finish(session, session.score > 0);
  }
  return applyAnswer(session, null, now);
}

export function remainingMs(session: SessionState, now = Date.now()): number {
  if (!session.deadline) return 0;
  return Math.max(0, session.deadline - now);
}

export function shareDailyResult(session: SessionState, dateKey: string): string {
  const marks = session.history.map((row) => (row.correct ? '🟩' : '🟥')).join('');
  return `Noun & Verbs Arena ${dateKey}\n${marks}\nScore ${session.score} · ${session.correct}/${session.answered}`;
}

export function duelWinner(session: SessionState): 1 | 2 | 0 {
  if (!session.duel) return 0;
  const [p1, p2] = session.duel.scores;
  if (p1 === p2) return 0;
  return p1 > p2 ? 1 : 2;
}

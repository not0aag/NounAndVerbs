export type PartOfSpeech = 'noun' | 'verb';

export type GameMode =
  | 'classic'
  | 'arcade'
  | 'timeAttack'
  | 'survival'
  | 'duel'
  | 'daily'
  | 'learn'
  | 'review';

export type Screen =
  | 'home'
  | 'play'
  | 'learn'
  | 'results'
  | 'leaderboard'
  | 'achievements'
  | 'settings'
  | 'progress';

export interface LevelInfo {
  level: number;
  name: string;
  theme: string;
}

export interface WordEntry {
  id: string;
  word: string;
  transliteration: string;
  english: string;
  type: PartOfSpeech;
  level: number;
  theme: string;
  explanation: string;
  example: string;
  exampleEn: string;
  posNote?: string;
  image?: string;
  original?: boolean;
}

export interface WordCatalog {
  version: number;
  title: string;
  levels: LevelInfo[];
  words: WordEntry[];
}

export interface AnswerRecord {
  wordId: string;
  word: string;
  expected: PartOfSpeech;
  chosen: PartOfSpeech | null;
  correct: boolean;
  hintUsed: boolean;
}

export interface LeaderboardEntry {
  initials: string;
  score: number;
  mode: GameMode;
  date: string;
}

export interface SrsCard {
  wordId: string;
  box: number;
  dueAt: number;
  seen: number;
  missed: number;
}

export interface PlayerProgress {
  version: 1;
  xp: number;
  streak: number;
  lastPlayDate: string | null;
  highScores: Partial<Record<GameMode, number>>;
  leaderboard: LeaderboardEntry[];
  achievements: string[];
  srs: Record<string, SrsCard>;
  settings: PlayerSettings;
  dailyBest: Record<string, number>;
  stats: {
    answered: number;
    correct: number;
    bestCombo: number;
    reviews: number;
  };
}

export interface PlayerSettings {
  sound: boolean;
  music: boolean;
  volume: number;
  reducedMotion: boolean;
  showTransliteration: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  detail: string;
}

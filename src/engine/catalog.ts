import type { PartOfSpeech, WordCatalog, WordEntry } from '../types';
import bundled from '../data/words.json';

export function parseCatalog(raw: unknown): WordCatalog {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Word catalog is missing');
  }
  const data = raw as Partial<WordCatalog>;
  if (!Array.isArray(data.words) || !Array.isArray(data.levels)) {
    throw new Error('Word catalog is malformed');
  }
  const words = data.words.map(assertWord);
  if (words.length < 120) {
    throw new Error(`Catalog needs at least 120 words, found ${words.length}`);
  }
  return {
    version: data.version ?? 1,
    title: data.title ?? 'Noun & Verbs Arena',
    levels: data.levels,
    words,
  };
}

function assertWord(value: unknown): WordEntry {
  if (!value || typeof value !== 'object') {
    throw new Error('Word entry is empty');
  }
  const word = value as Partial<WordEntry>;
  if (!word.id || !word.word || !word.english || !word.transliteration || !word.example) {
    throw new Error(`Incomplete word entry: ${word.id ?? word.word ?? 'unknown'}`);
  }
  if (word.type !== 'noun' && word.type !== 'verb') {
    throw new Error(`Word ${word.id} has an invalid type`);
  }
  if (typeof word.level !== 'number' || word.level < 1) {
    throw new Error(`Word ${word.id} has an invalid level`);
  }
  return word as WordEntry;
}

export function bundledCatalog(): WordCatalog {
  return parseCatalog(bundled);
}

export async function loadCatalog(fetcher: typeof fetch = fetch): Promise<WordCatalog> {
  try {
    const response = await fetcher('/api/words');
    if (response.ok) {
      return parseCatalog(await response.json());
    }
  } catch {
    // Fall back to the bundled catalog for offline / static hosting.
  }
  return bundledCatalog();
}

export function wordsForLevel(catalog: WordCatalog, level: number): WordEntry[] {
  return catalog.words.filter((word) => word.level === level);
}

export function maxLevel(catalog: WordCatalog): number {
  return catalog.levels.reduce((max, level) => Math.max(max, level.level), 1);
}

export function balanceReport(catalog: WordCatalog): Array<{ level: number; nouns: number; verbs: number }> {
  return catalog.levels.map((level) => {
    const words = wordsForLevel(catalog, level.level);
    return {
      level: level.level,
      nouns: words.filter((word) => word.type === 'noun').length,
      verbs: words.filter((word) => word.type === 'verb').length,
    };
  });
}

export function isBalanced(catalog: WordCatalog, tolerance = 1): boolean {
  return balanceReport(catalog).every((row) => Math.abs(row.nouns - row.verbs) <= tolerance);
}

export function findWord(catalog: WordCatalog, id: string): WordEntry | undefined {
  return catalog.words.find((word) => word.id === id);
}

export function opposite(type: PartOfSpeech): PartOfSpeech {
  return type === 'noun' ? 'verb' : 'noun';
}

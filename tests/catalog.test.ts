import { describe, expect, it } from 'vitest';
import { balanceReport, bundledCatalog, isBalanced, parseCatalog, wordsForLevel } from '../src/engine/catalog';

describe('word catalog', () => {
  const catalog = bundledCatalog();

  it('loads at least 120 complete words', () => {
    expect(catalog.words.length).toBeGreaterThanOrEqual(120);
    for (const word of catalog.words) {
      expect(word.word.length).toBeGreaterThan(0);
      expect(word.transliteration.length).toBeGreaterThan(0);
      expect(word.example.length).toBeGreaterThan(0);
      expect(word.type === 'noun' || word.type === 'verb').toBe(true);
    }
  });

  it('keeps the original classroom vocabulary', () => {
    const originals = catalog.words.filter((word) => word.original);
    expect(originals.length).toBeGreaterThanOrEqual(38);
    expect(originals.some((word) => word.word === 'किताब')).toBe(true);
    expect(originals.some((word) => word.image === '/images/family.webp')).toBe(true);
  });

  it('balances nouns and verbs on every level', () => {
    expect(isBalanced(catalog)).toBe(true);
    for (const row of balanceReport(catalog)) {
      expect(row.nouns).toBeGreaterThan(0);
      expect(row.verbs).toBeGreaterThan(0);
    }
  });

  it('exposes six themed levels', () => {
    expect(catalog.levels).toHaveLength(6);
    expect(wordsForLevel(catalog, 1).length).toBeGreaterThan(0);
    expect(wordsForLevel(catalog, 6).length).toBeGreaterThan(0);
  });

  it('rejects empty server-style entries', () => {
    expect(() => parseCatalog({ levels: [], words: [{}] })).toThrow(/Incomplete|empty|120/);
  });
});

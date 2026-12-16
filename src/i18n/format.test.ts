import { describe, expect, it } from 'vitest';
import { displayCount, displayDate, displayNumber, displayPercent, displayTime } from './format';

describe('locale display formatting', () => {
  it('formats stored dates without changing the date or storage value', () => {
    const stored = '2026-11-15';
    expect(displayDate(stored, 'en-US')).toBe('November 15, 2026');
    expect(displayDate(stored, 'fr-FR')).toBe('15 novembre 2026');
    expect(stored).toBe('2026-11-15');
  });
  it('formats numbers, percentages and plural counts for the chosen locale', () => {
    expect(displayNumber(1234.5, 'fr-FR')).toMatch(/^1[\s\u202f]234,5$/);
    expect(displayNumber(1234.5, 'en-US')).toBe('1,234.5');
    expect(displayPercent(0.25, 'fr-FR')).toMatch(/^25[\s\u00a0]?%$/);
    expect(displayCount(1, 'fr-FR', 'étape', 'étapes')).toBe('1 étape');
    expect(displayCount(2, 'fr-FR', 'étape', 'étapes')).toBe('2 étapes');
  });
  it('formats times without changing the input', () => {
    expect(displayTime('14:30', 'fr-FR')).toBe('14:30');
    expect(displayTime('14:30', 'en-US')).toMatch(/2:30\s?PM/);
    expect(displayTime('invalid', 'fr-FR')).toBe('invalid');
  });
});

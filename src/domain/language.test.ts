import { beforeEach, describe, expect, it } from 'vitest';
import { defaultLanguageSettings, effectiveLocale, frenchDatesForWeek } from './language';
import { loadLanguageSettings, saveLanguageSettings } from '../services/language';

describe('surprise French days', () => {
  it('keeps one or two stable choices within each local week, including DST weeks', () => {
    const seed = 'private-seed';
    const week = frenchDatesForWeek(seed, '2026-03-08', 2);
    expect(week).toHaveLength(2);
    expect(new Set(week).size).toBe(2);
    expect(frenchDatesForWeek(seed, '2026-03-02', 2)).toEqual(week);
    expect(frenchDatesForWeek(seed, '2026-03-09', 1)).toHaveLength(1);
    expect(frenchDatesForWeek(seed, '2026-03-09', 1)[0]).toMatch(/^2026-03-(09|1[0-5])$/);
  });
  it('respects manual choice and an English override for today only', () => {
    const day = frenchDatesForWeek('seed', '2026-11-15', 1)[0]!;
    const surprise = { ...defaultLanguageSettings, manualLocale: null, surpriseEnabled: true, seed: 'seed' };
    expect(effectiveLocale(surprise, day)).toBe('fr-FR');
    expect(effectiveLocale({ ...surprise, englishOverrideDate: day }, day)).toBe('en-US');
    expect(effectiveLocale({ ...surprise, manualLocale: 'fr-FR', englishOverrideDate: day }, day)).toBe('en-US');
    expect(effectiveLocale({ ...surprise, manualLocale: 'fr-FR', englishOverrideDate: day }, '2026-11-16')).toBe('fr-FR');
    expect(effectiveLocale(defaultLanguageSettings, day)).toBe('en-US');
  });
});

describe('language preference persistence', () => {
  beforeEach(() => localStorage.clear());
  it('loads disabled English by default and preserves a saved private seed', async () => {
    expect(await loadLanguageSettings()).toEqual(defaultLanguageSettings);
    const settings = { ...defaultLanguageSettings, manualLocale: null, surpriseEnabled: true, seed: 'persistent-seed' };
    await saveLanguageSettings(settings);
    expect(await loadLanguageSettings()).toEqual(settings);
  });
});

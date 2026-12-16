import { addDays, weekStart } from './dates';

export type Locale = 'en-US' | 'fr-FR';
export interface LanguageSettings {
  manualLocale: Locale | null;
  surpriseEnabled: boolean;
  frequency: 1 | 2;
  seed: string;
  englishOverrideDate: string | null;
}
export const defaultLanguageSettings: LanguageSettings = { manualLocale: 'en-US', surpriseEnabled: false, frequency: 1, seed: '', englishOverrideDate: null };

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) { value ^= text.charCodeAt(i); value = Math.imul(value, 16777619); }
  return value >>> 0;
}
/** Stable civil-date selection. Reopening the app or crossing a DST boundary cannot redraw a week. */
export function frenchDatesForWeek(seed: string, date: string, frequency: 1 | 2): string[] {
  const monday = weekStart(date);
  return Array.from({ length: 7 }, (_, offset) => ({ date: addDays(monday, offset), score: hash(`${seed}|${monday}|${offset}`) }))
    .sort((a, b) => a.score - b.score || a.date.localeCompare(b.date)).slice(0, frequency).map(x => x.date).sort();
}
export function effectiveLocale(settings: LanguageSettings, date: string): Locale {
  if (settings.englishOverrideDate === date) return 'en-US';
  if (settings.manualLocale) return settings.manualLocale;
  return settings.surpriseEnabled && settings.seed && frenchDatesForWeek(settings.seed, date, settings.frequency).includes(date) ? 'fr-FR' : 'en-US';
}

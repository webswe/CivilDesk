import { localDate } from './scheduling';
import { addDays } from './agenda';
import type { Locale } from './language';
import { displayDate, displayTime } from '../i18n/format';

const parse = (date: string) => new Date(date + 'T12:00:00');
/** Friendly relative day: Today, Tomorrow, a weekday within the week, otherwise a short date. */
export function relativeDay(date: string, now = new Date(), locale: Locale = 'en-US'): string {
  const today = localDate(now);
  if (date === today) return locale === 'fr-FR' ? 'Aujourd’hui' : 'Today';
  if (date === localDate(addDays(now, 1))) return locale === 'fr-FR' ? 'Demain' : 'Tomorrow';
  if (date === localDate(addDays(now, -1))) return locale === 'fr-FR' ? 'Hier' : 'Yesterday';
  const diff = Math.round((parse(date).getTime() - parse(today).getTime()) / 86_400_000);
  if (diff > 1 && diff < 7) return displayDate(date, locale, { weekday: 'long' });
  return displayDate(date, locale, { month: 'short', day: 'numeric' });
}
export function formatDue(date: string, time: string | null, now = new Date(), locale: Locale = 'en-US'): { text: string; overdue: boolean } {
  const overdue = date < localDate(now);
  return { text: (overdue ? locale === 'fr-FR' ? 'En retard · ' : 'Overdue · ' : '') + relativeDay(date, now, locale) + (time ? (locale === 'fr-FR' ? ' à ' : ' at ') + displayTime(time, locale) : ''), overdue };
}

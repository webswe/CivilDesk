import type { Locale } from '../domain/language';
import { displayDate, displayNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/catalog';
import type { HabitStats } from '../domain/personal';
import type { RecurrenceRule, Routine } from '../services/personal';
import { describeRule } from '../domain/personal';

export const shortDate = (date: string, locale: Locale = 'en-US') => displayDate(date, locale, { weekday: 'short', month: 'short', day: 'numeric' });
export const clock = (ms: number, locale: Locale = 'en-US') => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
export const measured = (n: number, unit: string, locale: Locale) => displayNumber(n, locale) + (unit ? ' ' + unit : '');
export const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

type T = (key: TranslationKey, values?: Record<string, string | number>) => string;
export const weekdayLabel = (day: number, locale: Locale, length: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat(locale, { weekday: length }).format(new Date(2026, 10, 16 + day));
export const personalCount = (count: number, locale: Locale, t: T, one: TranslationKey, many: TranslationKey) =>
  t(count !== 0 && new Intl.PluralRules(locale).select(count) === 'one' ? one : many, { count: displayNumber(count, locale) });

export function habitSummary(stats: HabitStats, locale: Locale, t: T): string {
  const schedule = stats.schedule;
  const parts = [schedule?.frequency === 'daily' ? t('goal.daily') : schedule ? schedule.targetCount === 1 ? t('habit.onceWeek') : t('habit.timesWeek', { count: displayNumber(schedule.targetCount, locale) }) : ''];
  if (schedule?.frequency === 'weekly' && schedule.preferredDays.length) parts.push(schedule.preferredDays.map(day => weekdayLabel(day, locale)).join(', '));
  if (stats.unit === 'week') parts.push(t('habit.thisWeek', { done: displayNumber(stats.thisWeek.done, locale), total: displayNumber(stats.thisWeek.target, locale) }));
  const one = stats.unit === 'day' ? 'habit.oneDay' : 'habit.oneWeek';
  const many = stats.unit === 'day' ? 'habit.manyDays' : 'habit.manyWeeks';
  parts.push(stats.currentStreak ? t('habit.streak', { count: personalCount(stats.currentStreak, locale, t, one, many) }) : t('habit.noStreak'));
  if (stats.bestStreak > stats.currentStreak) parts.push(t('habit.best', { count: personalCount(stats.bestStreak, locale, t, one, many) }));
  return parts.filter(Boolean).join(' · ');
}

export function routineSchedule(routine: Routine, locale: Locale, t: T): string {
  if (!routine.scheduleDays.length) return t('routine.noSchedule');
  const days = routine.scheduleDays.length === 7 ? t('goal.daily') : routine.scheduleDays.map(day => weekdayLabel(day, locale)).join(', ');
  return routine.scheduleTime ? t('routine.at', { days, time: routine.scheduleTime }) : days;
}

export function recurrenceSchedule(rule: RecurrenceRule, locale: Locale, t: T): string {
  if (locale === 'en-US') return describeRule(rule);
  if (rule.frequency === 'daily') return t('rec.dayDescription');
  if (rule.frequency === 'weekly') return t('rec.weekDescription', { days: rule.weekdays.map(day => weekdayLabel(day, locale, 'long')).join(', ') });
  const day = rule.monthDay ?? 1;
  return t('rec.monthDescription', { day: day === 1 ? '1er' : displayNumber(day, locale) }) + (day > 28 ? ' (' + t('rec.shortMonthSuffix') + ')' : '');
}

import type { Locale } from '../domain/language';
import { blockEnd, type BlockDraft } from '../domain/study';
import { localDate } from '../domain/scheduling';
import { displayDate, displayNumber, displayTime } from './format';
import type { TranslationKey } from './catalog';

type T = (key: TranslationKey, values?: Record<string, string | number>) => string;

export function studyDuration(minutes: number, locale: Locale, t: T): string {
  if (minutes < 60) return t('study.minutesDuration', { count: displayNumber(minutes, locale) });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? t('study.hoursMinutesDuration', { hours: displayNumber(hours, locale), minutes: displayNumber(rest, locale) })
    : t('study.hoursDuration', { count: displayNumber(hours, locale) });
}

export function studyTimeRange(block: BlockDraft, locale: Locale, t: T): string {
  const end = blockEnd(block);
  return t('study.timeRange', { start: displayTime(block.startTime, locale), end: displayTime(`${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`, locale), next: localDate(end) !== block.startDate ? t('study.plusDay') : '' });
}

export const studyDate = (date: string, locale: Locale) => displayDate(date, locale, { day: 'numeric', month: 'short', year: 'numeric' });

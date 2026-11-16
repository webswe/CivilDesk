import type { Locale } from '../domain/language';

// Date-only records are stored as YYYY-MM-DD. Noon avoids a timezone shift near midnight.
const dateOnly = (value: string) => new Date(`${value}T12:00:00`);

export const displayDate = (value: string, locale: Locale, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat(locale, options).format(dateOnly(value));

export const displayNumber = (value: number, locale: Locale, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(locale, options).format(value);

export const displayTime = (value: string, locale: Locale) => {
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour! < 0 || hour! > 23 || minute! < 0 || minute! > 59) return value;
  const date = new Date(2020, 0, 1, hour, minute);
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
};

export const displayCount = (count: number, locale: Locale, one: string, many: string) =>
  `${displayNumber(count, locale)} ${new Intl.PluralRules(locale).select(count) === 'one' ? one : many}`;

export const displayPercent = (fraction: number, locale: Locale) =>
  displayNumber(fraction, locale, { style: 'percent', maximumFractionDigits: 0 });

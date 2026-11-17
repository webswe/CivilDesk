import type { TranslationKey } from './catalog';

export interface AppError { code: string; params?: Record<string, string | number> }

const keys = {
  'goal.not_found': 'error.goal.notFound',
  'progress.invalid_amount': 'error.progress.invalidAmount',
  'event.invalid_dates': 'error.event.invalidDates',
  'event.invalid_times': 'error.event.invalidTimes',
  'event.invalid_instants': 'error.event.invalidInstants',
  'event.end_before_start': 'error.event.endBeforeStart',
  'event.not_found': 'error.event.notFound',
  'study.invalid_coursework': 'error.study.invalidCoursework',
} as const satisfies Record<string, TranslationKey>;

/** Tauri rejects with the serialized value; preview throws the same object. */
export function isAppError(value: unknown): value is AppError {
  return !!value && typeof value === 'object' && !Array.isArray(value) && typeof (value as { code?: unknown }).code === 'string';
}

export function appError(code: keyof typeof keys, params?: AppError['params']): AppError { return { code, ...(params ? { params } : {}) }; }

export function appErrorText(error: unknown, t: (key: TranslationKey, values?: Record<string, string | number>) => string): string {
  if (!isAppError(error)) return t('error.generic');
  const key = keys[error.code as keyof typeof keys];
  if (!key) return t('error.generic');
  const params = error.params && typeof error.params === 'object' && !Array.isArray(error.params) ? error.params : {};
  // Only the numeric limit is part of this phase's public interpolation contract.
  if (error.code === 'progress.invalid_amount') {
    const max = params.max;
    if (max !== 1_000_000_000) return t('error.generic');
    return t(key, { max });
  }
  return t(key);
}

/** Diagnostic value is separate from normal display; callers must not render it. */
export function errorDiagnostic(error: unknown): string | undefined {
  return typeof error === 'string' ? error : error instanceof Error ? error.message : undefined;
}

import type { TranslationKey } from './catalog';

export interface AppError { code: string; params?: Record<string, string | number> }
export type DisplayError = AppError | string;

const keys = {
  'goal.not_found': 'error.goal.notFound',
  'progress.invalid_amount': 'error.progress.invalidAmount',
  'event.invalid_dates': 'error.event.invalidDates',
  'event.invalid_times': 'error.event.invalidTimes',
  'event.invalid_instants': 'error.event.invalidInstants',
  'event.end_before_start': 'error.event.endBeforeStart',
  'event.not_found': 'error.event.notFound',
  'study.invalid_coursework': 'error.study.invalidCoursework',
  'study.invalid_start': 'error.study.invalidStart',
  'study.invalid_duration': 'error.study.invalidDuration',
  'study.course_not_found': 'error.study.courseNotFound',
  'study.archived_course': 'error.study.archivedCourse',
  'study.cancelled_edit': 'error.study.cancelledEdit',
  'study.studied_reschedule': 'error.study.studiedReschedule',
  'study.block_not_found': 'error.study.blockNotFound',
  'study.studied_cancel': 'error.study.studiedCancel',
  'study.goal_invalid_week': 'error.study.goalInvalidWeek',
  'study.goal_invalid_bounds': 'error.study.goalInvalidBounds',
  'habit.invalid_schedule': 'error.habit.invalidSchedule',
  'habit.invalid_checkin_date': 'error.habit.invalidCheckinDate',
  'habit.not_found': 'error.habit.notFound',
  'habit.checkin_inactive': 'error.habit.checkinInactive',
  'habit.checkin_future': 'error.habit.checkinFuture',
  'habit.checkin_too_old': 'error.habit.checkinTooOld',
  'habit.checkin_before_start': 'error.habit.checkinBeforeStart',
  'habit.archived_edit': 'error.habit.archivedEdit',
  'routine.invalid_steps': 'error.routine.invalidSteps',
  'routine.not_found': 'error.routine.notFound',
  'routine.inactive': 'error.routine.inactive',
  'routine.steps_unchecked': 'error.routine.stepsUnchecked',
  'routine.archived_edit': 'error.routine.archivedEdit',
  'routine.run_not_found': 'error.routine.runNotFound',
  'routine.run_complete': 'error.routine.runComplete',
  'routine.step_not_found': 'error.routine.stepNotFound',
  'semester.invalid_dates': 'error.semester.invalidDates',
  'semester.invalid_range': 'error.semester.invalidRange',
  'semester.not_found': 'error.semester.notFound',
  'course.archived_semester': 'error.course.archivedSemester',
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
  if (error.code === 'routine.steps_unchecked') {
    const count = params.count;
    if (!Number.isInteger(count) || typeof count !== 'number' || count < 1 || count > 40) return t('error.generic');
    return count === 1 ? t('error.routine.stepUnchecked') : t(key, { count });
  }
  return t(key);
}

/** Preserve actionable legacy text; only the structured shape is translated. */
export function displayError(error: unknown, t: (key: TranslationKey, values?: Record<string, string | number>) => string): string {
  return typeof error === 'string' ? error : error instanceof Error ? error.message : appErrorText(error, t);
}

/** Diagnostic value is separate from normal display; callers must not render it. */
export function errorDiagnostic(error: unknown): string | undefined {
  return typeof error === 'string' ? error : error instanceof Error ? error.message : undefined;
}

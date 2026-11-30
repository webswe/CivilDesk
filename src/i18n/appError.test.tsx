import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { appError, appErrorText, displayError, errorDiagnostic } from './appError';
import { en, fr } from './catalog';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { LocalizedError } from './LocalizedError';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { addGoalEntry, loadPersonal, resetPersonalPreview } from '../services/personal';
import { deleteEvent, saveEvent } from '../services/calendar';
import { previewWorkspace } from '../services/workspace';

const translate = (catalog: Record<string, string>) => (key: keyof typeof en, values?: Record<string, string | number>) =>
  catalog[key]!.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`));

beforeEach(() => { localStorage.clear(); resetPersonalPreview(); previewWorkspace().events = []; });
afterEach(cleanup);

it('renders the same safe coded failure in English and French, including the numeric limit', () => {
  const error = appError('progress.invalid_amount', { max: 1_000_000_000 });
  expect(appErrorText(error, translate(en))).toBe('Progress must be a positive whole number, up to 1000000000.');
  expect(appErrorText(error, translate(fr))).toBe('La progression doit être un nombre entier positif, jusqu’à 1000000000.');
  expect(appErrorText(appError('progress.invalid_amount'), translate(fr))).toBe(fr['error.generic']);
  expect(appErrorText({ code: 'unknown', params: { secret: 'do not display' } }, translate(en))).toBe(en['error.generic']);
  expect(appErrorText('Goal no longer exists', translate(fr))).toBe(fr['error.generic']);
  expect(errorDiagnostic('SQLite path /private/db')).toBe('SQLite path /private/db');
});

it('preserves legacy validation text and safely handles malformed or unknown structured failures', () => {
  expect(displayError('Choose a valid date', translate(fr))).toBe('Choose a valid date');
  expect(displayError(new Error('Keep actionable detail'), translate(fr))).toBe('Keep actionable detail');
  expect(displayError({ code: 'habit.not_found', params: { secret: 'Private record' } }, translate(fr))).toBe(fr['error.habit.notFound']);
  expect(displayError({ code: 'routine.steps_unchecked', params: { count: 2 } }, translate(en))).toBe('2 steps are still unchecked.');
  expect(displayError({ code: 'routine.steps_unchecked', params: { count: 1 } }, translate(fr))).toBe(fr['error.routine.stepUnchecked']);
  expect(displayError({ code: 'routine.steps_unchecked', params: { count: 'private' } }, translate(fr))).toBe(fr['error.generic']);
  expect(displayError({ code: 'unknown', details: 'Private record' }, translate(en))).toBe(en['error.generic']);
  expect(displayError({ code: 7, params: null }, translate(fr))).toBe(fr['error.generic']);
  expect(displayError(null, translate(en))).toBe(en['error.generic']);
});

it('translates every Phase 3 code without reading private parameters', () => {
  const cases = [
    ['habit.archived_edit', 'error.habit.archivedEdit'],
    ['habit.checkin_before_start', 'error.habit.checkinBeforeStart'],
    ['routine.archived_edit', 'error.routine.archivedEdit'],
    ['routine.run_not_found', 'error.routine.runNotFound'],
    ['routine.run_complete', 'error.routine.runComplete'],
    ['routine.step_not_found', 'error.routine.stepNotFound'],
    ['course.archived_semester', 'error.course.archivedSemester'],
  ] as const;
  for (const [code, key] of cases) {
    expect(appErrorText({ code, params: { id: 'private-id', title: 'Private title' } }, translate(en))).toBe(en[key]);
    expect(appErrorText({ code, params: { id: 'private-id', title: 'Private title' } }, translate(fr))).toBe(fr[key]);
  }
});

it('translates the ten selected Study codes without exposing unexpected parameters', () => {
  const cases = [
    ['study.invalid_start', 'error.study.invalidStart'],
    ['study.invalid_duration', 'error.study.invalidDuration'],
    ['study.course_not_found', 'error.study.courseNotFound'],
    ['study.archived_course', 'error.study.archivedCourse'],
    ['study.cancelled_edit', 'error.study.cancelledEdit'],
    ['study.studied_reschedule', 'error.study.studiedReschedule'],
    ['study.block_not_found', 'error.study.blockNotFound'],
    ['study.studied_cancel', 'error.study.studiedCancel'],
    ['study.goal_invalid_week', 'error.study.goalInvalidWeek'],
    ['study.goal_invalid_bounds', 'error.study.goalInvalidBounds'],
  ] as const;
  for (const [code, key] of cases) {
    const error = { code, params: { id: 'private-id', title: 'Private academic record', path: 'C:\\private' } };
    expect(appErrorText(error, translate(en))).toBe(en[key]);
    expect(appErrorText(error, translate(fr))).toBe(fr[key]);
  }
});

it('preview rejects with stable codes and leaves failed operations uncommitted', async () => {
  await expect(addGoalEntry({ id: 'entry', goalId: 'missing', entryDate: '2026-11-16', amount: 1, note: '' }, '2026-11-16')).rejects.toMatchObject({ code: 'goal.not_found' });
  await expect(addGoalEntry({ id: 'entry', goalId: 'missing', entryDate: '2026-11-16', amount: 0, note: '' }, '2026-11-16')).rejects.toMatchObject({ code: 'progress.invalid_amount', params: { max: 1_000_000_000 } });
  expect((await loadPersonal()).goalEntries).toHaveLength(0);
  const event = { id: 'event', title: 'Synthetic', description: '', startDate: '2026-02-30', endDate: '2026-03-01', startTime: null, endTime: null, allDay: true, timeZone: 'UTC', startAtMs: null, endAtMs: null, reminderOffsetMinutes: null };
  await expect(saveEvent(event)).rejects.toMatchObject({ code: 'event.invalid_dates' });
  await expect(deleteEvent('missing')).rejects.toMatchObject({ code: 'event.not_found' });
  expect(previewWorkspace().events).toHaveLength(0);
});

it('retranslates a visible failure on language change without rerunning the operation', async () => {
  let operations = 0;
  const error = (() => { operations++; return appError('event.not_found'); })();
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'en-US' });
  function Probe() {
    const { settings, setSettings } = useLanguage();
    return <><LocalizedError error={error}/><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR' })}>Français</button></>;
  }
  render(<LanguageProvider><Probe/></LanguageProvider>);
  expect(screen.getByText(en['error.event.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Français' }));
  await waitFor(() => expect(screen.getByText(fr['error.event.notFound'])).toBeInTheDocument());
  expect(operations).toBe(1);
});

import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { appError, type DisplayError } from './appError';
import { HabitsView } from '../personal/HabitsView';
import { RoutinesView } from '../personal/RoutinesView';
import { SchoolPage } from '../SchoolPage';
import * as personal from '../services/personal';
import * as academic from '../services/academic';
import * as study from '../services/study';
import { loadWorkspace } from '../services/workspace';
import { en, fr } from './catalog';

function Switcher() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR' })}>Test French</button><button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US' })}>Test English</button></>;
}

beforeEach(() => { localStorage.clear(); personal.resetPersonalPreview(); academic.resetAcademicPreview(); study.resetStudyPreview(); });
afterEach(cleanup);

it('keeps a Personal dialog, draft and coded failure through both language changes without resubmitting', async () => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'en-US' });
  let calls = 0;
  const run = async (operation: () => Promise<void>): Promise<DisplayError | null> => { calls++; if (calls === 1) return appError('habit.invalid_schedule'); await operation(); return null; };
  const data = await personal.loadPersonal();
  render(<LanguageProvider><Switcher/><HabitsView data={data} today="2026-11-04" ops={personal} run={run} onCheckin={() => {}}/></LanguageProvider>);
  fireEvent.click(screen.getByRole('button', { name: en['habit.new'] }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: 'Private synthetic draft' } });
  fireEvent.click(within(dialog).getByRole('button', { name: en['habit.save'] }));
  expect(await within(dialog).findByText(en['error.habit.invalidSchedule'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(dialog).findByText(fr['error.habit.invalidSchedule'])).toBeInTheDocument();
  expect(within(dialog).getByRole('textbox', { name: 'Nom' })).toHaveValue('Private synthetic draft');
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await within(dialog).findByText(en['error.habit.invalidSchedule'])).toBeInTheDocument();
  expect(calls).toBe(1);
  expect((await personal.loadPersonal()).habits).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole('button', { name: en['habit.save'] }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(calls).toBe(2);
  expect((await personal.loadPersonal()).habits[0]?.name).toBe('Private synthetic draft');
});

it('keeps a School semester dialog and draft while its coded error retranslates without resubmitting', async () => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'en-US' });
  let calls = 0;
  const run = async (operation: () => Promise<void>): Promise<DisplayError | null> => { calls++; if (calls === 1) return appError('semester.invalid_dates'); await operation(); return null; };
  const [workspace, academicData, studyData] = await Promise.all([loadWorkspace(), academic.loadAcademic(), study.loadStudy()]);
  render(<LanguageProvider><Switcher/><SchoolPage data={workspace} academic={academicData} study={studyData} focus={null} startWithNew={false}
    ops={{ saveSemester: academic.saveSemester, setActive: academic.setActiveSemester, archiveSemester: academic.setSemesterArchived, saveCourse: academic.saveCourse, archiveCourse: academic.setCourseArchived, saveCoursework: academic.saveCoursework, saveBlock: study.saveStudyBlock, cancelBlock: study.setStudyBlockCancelled, saveGoal: study.saveStudyGoal }} run={run}
    onScope={() => {}} save={async () => true} remove={async () => {}} complete={async () => {}} startFocus={() => {}} startStudy={() => {}}/></LanguageProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Create your first semester' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: 'Synthetic semester' } });
  fireEvent.change(within(dialog).getByLabelText('Start date'), { target: { value: '2026-08-24' } });
  fireEvent.change(within(dialog).getByLabelText('End date'), { target: { value: '2026-12-18' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save semester' }));
  expect(await within(dialog).findByText(en['error.semester.invalidDates'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(dialog).findByText(fr['error.semester.invalidDates'])).toBeInTheDocument();
  expect(within(dialog).getByRole('textbox', { name: 'Nom' })).toHaveValue('Synthetic semester');
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await within(dialog).findByText(en['error.semester.invalidDates'])).toBeInTheDocument();
  expect(calls).toBe(1);
  expect((await academic.loadAcademic()).semesters).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save semester' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(calls).toBe(2);
  expect((await academic.loadAcademic()).semesters[0]?.name).toBe('Synthetic semester');
});

it('keeps Habit and Routine status failures visible and reactive without retrying', async () => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'en-US' });
  await personal.saveHabit({ id: 'h', name: 'Synthetic Habit', description: '', frequency: 'daily', targetCount: 1, preferredDays: [], startDate: '2026-11-02' }, '2026-11-04');
  await personal.saveRoutine({ id: 'r', name: 'Synthetic Routine', description: '', scheduleDays: [], scheduleTime: null, steps: [{ id: 'step', title: 'Review' }] });
  const data = await personal.loadPersonal();
  let habitCalls = 0;
  let routineCalls = 0;
  const habitRun = async (): Promise<DisplayError> => { habitCalls++; return appError('habit.not_found'); };
  const routineRun = async (): Promise<DisplayError> => { routineCalls++; return appError('routine.not_found'); };
  render(<LanguageProvider><Switcher/><HabitsView data={data} today="2026-11-04" ops={personal} run={habitRun} onCheckin={() => {}}/><RoutinesView data={data} today="2026-11-04" ops={personal} run={routineRun} onDone={() => {}}/></LanguageProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Show details for Synthetic Habit' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Pause' })[0]!);
  expect(await screen.findByText(en['error.habit.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByText('History and options'));
  fireEvent.click(screen.getAllByRole('button', { name: 'Pause' })[1]!);
  expect(await screen.findByText(en['error.routine.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await screen.findByText(fr['error.habit.notFound'])).toBeInTheDocument();
  expect(await screen.findByText(fr['error.routine.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByText(en['error.habit.notFound'])).toBeInTheDocument();
  expect(await screen.findByText(en['error.routine.notFound'])).toBeInTheDocument();
  expect(habitCalls).toBe(1);
  expect(routineCalls).toBe(1);
});

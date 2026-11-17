import { beforeEach, expect, it } from 'vitest';
import { completeRoutine, loadPersonal, resetPersonalPreview, saveHabit, saveRoutine, setHabitCheckin, setHabitStatus, setRoutineStatus, setRoutineStep, startRoutine, type HabitInput, type RoutineInput } from './personal';
import { loadAcademic, resetAcademicPreview, saveSemester, setActiveSemester, setSemesterArchived, saveCourse, type CourseInput, type SemesterInput } from './academic';

const today = '2026-11-04';
const habit = (over: Partial<HabitInput> = {}): HabitInput => ({ id: 'h', name: 'Synthetic', description: '', frequency: 'daily', targetCount: 1, preferredDays: [], startDate: '2026-11-02', ...over });
const routine = (over: Partial<RoutineInput> = {}): RoutineInput => ({ id: 'r', name: 'Synthetic', description: '', scheduleDays: [], scheduleTime: null, steps: [{ id: 'step', title: 'Review' }], ...over });
const semester = (over: Partial<SemesterInput> = {}): SemesterInput => ({ id: 's', name: 'Synthetic', institution: '', startDate: '2026-08-24', endDate: '2026-12-18', makeActive: false, ...over });
const course = (over: Partial<CourseInput> = {}): CourseInput => ({ id: 'c', semesterId: 's', code: 'A', name: 'Synthetic', instructor: '', description: '', meetingSchedule: '', location: '', color: '', ...over });

beforeEach(() => { resetPersonalPreview(); resetAcademicPreview(); });

it('preview Habit codes match native and rejected check-ins leave no history', async () => {
  await expect(saveHabit(habit({ targetCount: 2 }), today)).rejects.toMatchObject({ code: 'habit.invalid_schedule' });
  await expect(setHabitCheckin('private-id', today, true, today)).rejects.toMatchObject({ code: 'habit.not_found' });
  expect((await loadPersonal()).habits).toHaveLength(0);
  await saveHabit(habit(), today);
  for (const [date, code] of [['2026-02-30', 'habit.invalid_checkin_date'], ['2026-11-05', 'habit.checkin_future'], ['2026-09-01', 'habit.checkin_too_old']]) {
    await expect(setHabitCheckin('h', date!, true, today)).rejects.toMatchObject({ code });
  }
  expect((await loadPersonal()).habitCheckins).toHaveLength(0);
  await setHabitStatus('h', 'paused');
  await expect(setHabitCheckin('h', today, true, today)).rejects.toMatchObject({ code: 'habit.checkin_inactive' });
  await setHabitStatus('h', 'active');
  await setHabitCheckin('h', today, true, today);
  await setHabitCheckin('h', today, true, today);
  expect((await loadPersonal()).habitCheckins).toHaveLength(1);
  await setHabitCheckin('h', today, false, today);
  expect((await loadPersonal()).habitCheckins).toHaveLength(0);
});

it('preview Routine codes match native and failed completion keeps the run open', async () => {
  await expect(saveRoutine(routine({ steps: [] }))).rejects.toMatchObject({ code: 'routine.invalid_steps' });
  await expect(startRoutine('private-id', 'run', today, today)).rejects.toMatchObject({ code: 'routine.not_found' });
  expect((await loadPersonal()).executions).toHaveLength(0);
  await saveRoutine(routine());
  await startRoutine('r', 'run', today, today);
  await expect(completeRoutine('run')).rejects.toMatchObject({ code: 'routine.steps_unchecked', params: { count: 1 } });
  expect((await loadPersonal()).executions[0]?.completedAtMs).toBeNull();
  await setRoutineStep('run', 0, true);
  await completeRoutine('run');
  expect((await loadPersonal()).executions[0]?.completedAtMs).not.toBeNull();
  await setRoutineStatus('r', 'paused');
  await expect(startRoutine('r', 'another-run', '2026-11-03', today)).rejects.toMatchObject({ code: 'routine.inactive' });
  expect((await loadPersonal()).executions).toHaveLength(1);
});

it('preview Semester codes match native and failed validation leaves academic records unchanged', async () => {
  await expect(saveSemester(semester({ startDate: '2026-02-30' }))).rejects.toMatchObject({ code: 'semester.invalid_dates' });
  await expect(saveSemester(semester({ endDate: '2026-01-01' }))).rejects.toMatchObject({ code: 'semester.invalid_range' });
  await expect(setActiveSemester('private-id')).rejects.toMatchObject({ code: 'semester.not_found' });
  await expect(setSemesterArchived('private-id', true)).rejects.toMatchObject({ code: 'semester.not_found' });
  expect((await loadAcademic()).semesters).toHaveLength(0);
  await saveSemester(semester());
  await setActiveSemester('s');
  expect((await loadAcademic()).semesters[0]?.active).toBe(true);
});

it('preview Habit state codes preserve check-ins and effective schedules', async () => {
  await expect(setHabitStatus('private-id', 'paused')).rejects.toMatchObject({ code: 'habit.not_found' });
  await saveHabit(habit(), today);
  await expect(setHabitCheckin('h', '2026-11-01', true, today)).rejects.toMatchObject({ code: 'habit.checkin_before_start' });
  expect((await loadPersonal()).habitCheckins).toHaveLength(0);
  await setHabitStatus('h', 'archived');
  const before = await loadPersonal();
  await expect(saveHabit(habit({ name: 'Changed', frequency: 'weekly', targetCount: 2 }), today)).rejects.toMatchObject({ code: 'habit.archived_edit' });
  expect(await loadPersonal()).toEqual(before);
  await setHabitStatus('h', 'active');
  await setHabitCheckin('h', today, true, today);
  await setHabitCheckin('h', today, true, today);
  expect((await loadPersonal()).habitCheckins).toHaveLength(1);
  await setHabitCheckin('h', today, false, today);
});

it('preview Routine state and step codes preserve completed execution snapshots', async () => {
  await expect(setRoutineStatus('private-id', 'paused')).rejects.toMatchObject({ code: 'routine.not_found' });
  await expect(setRoutineStep('private-run', 0, true)).rejects.toMatchObject({ code: 'routine.run_not_found' });
  await expect(completeRoutine('private-run')).rejects.toMatchObject({ code: 'routine.run_not_found' });
  await saveRoutine(routine());
  await startRoutine('r', 'run', today, today);
  await startRoutine('r', 'duplicate', today, today);
  expect((await loadPersonal()).executions).toHaveLength(1);
  const before = await loadPersonal();
  await expect(setRoutineStep('run', 42, true)).rejects.toMatchObject({ code: 'routine.step_not_found' });
  expect(await loadPersonal()).toEqual(before);
  await setRoutineStep('run', 0, true);
  await completeRoutine('run');
  const completed = await loadPersonal();
  await expect(setRoutineStep('run', 0, false)).rejects.toMatchObject({ code: 'routine.run_complete' });
  expect(await loadPersonal()).toEqual(completed);
  await setRoutineStatus('r', 'archived');
  const archived = await loadPersonal();
  await expect(saveRoutine(routine({ name: 'Changed' }))).rejects.toMatchObject({ code: 'routine.archived_edit' });
  expect(await loadPersonal()).toEqual(archived);
});

it('preview Course association codes match native without changing membership', async () => {
  await expect(saveCourse(course({ semesterId: 'private-semester' }))).rejects.toMatchObject({ code: 'semester.not_found' });
  expect((await loadAcademic()).courses).toHaveLength(0);
  await saveSemester(semester());
  await setSemesterArchived('s', true);
  await expect(saveCourse(course())).rejects.toMatchObject({ code: 'course.archived_semester' });
  expect((await loadAcademic()).courses).toHaveLength(0);
  await setSemesterArchived('s', false);
  await saveCourse(course());
  await setSemesterArchived('s', true);
  await saveCourse(course({ code: 'B' }));
  expect((await loadAcademic()).courses[0]).toMatchObject({ semesterId: 's', code: 'B' });
});

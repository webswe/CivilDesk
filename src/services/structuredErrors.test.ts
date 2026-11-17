import { beforeEach, expect, it } from 'vitest';
import { completeRoutine, loadPersonal, resetPersonalPreview, saveHabit, saveRoutine, setHabitCheckin, setHabitStatus, setRoutineStatus, setRoutineStep, startRoutine, type HabitInput, type RoutineInput } from './personal';
import { loadAcademic, resetAcademicPreview, saveSemester, setActiveSemester, setSemesterArchived, type SemesterInput } from './academic';

const today = '2026-11-04';
const habit = (over: Partial<HabitInput> = {}): HabitInput => ({ id: 'h', name: 'Synthetic', description: '', frequency: 'daily', targetCount: 1, preferredDays: [], startDate: '2026-11-02', ...over });
const routine = (over: Partial<RoutineInput> = {}): RoutineInput => ({ id: 'r', name: 'Synthetic', description: '', scheduleDays: [], scheduleTime: null, steps: [{ id: 'step', title: 'Review' }], ...over });
const semester = (over: Partial<SemesterInput> = {}): SemesterInput => ({ id: 's', name: 'Synthetic', institution: '', startDate: '2026-08-24', endDate: '2026-12-18', makeActive: false, ...over });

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

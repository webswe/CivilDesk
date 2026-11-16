import { Check } from 'lucide-react';
import { habitStats, routinesForToday, runFor, runProgress } from '../domain/personal';
import { habitSummary } from './format';
import type { PersonalData } from '../services/personal';
import type { PersonalOps, PersonalTab, Run } from './shared';
import { useLanguage } from '../i18n/LanguageProvider';
import { displayNumber } from '../i18n/format';

/** Habits still due today and routines available today, in one compact list. Renders nothing when there is nothing to show. */
export function TodayHabits({ personal, today, ops, run, onProgress, openPersonal, headingId, excludedHabitIds = new Set<string>() }: {
  personal: PersonalData; today: string; ops: PersonalOps; run: Run; onProgress: () => void; openPersonal: (tab: PersonalTab) => void; headingId: string; excludedHabitIds?: Set<string>;
}) {
  const { locale, t } = useLanguage();
  const due = personal.habits.filter(h => !excludedHabitIds.has(h.id)).map(h => ({ habit: h, stats: habitStats(h, personal.habitSchedules, personal.habitCheckins, today) })).filter(x => x.stats.due);
  const routines = routinesForToday(personal.routines, today);
  if (!due.length && !routines.length) return null;
  return <section aria-labelledby={headingId}>
    <h2 id={headingId}>{t('habit.todayTitle')}</h2>
    <ul className="day-list" aria-label={t('habit.todayList')}>
      {due.map(({ habit, stats }) => <li key={habit.id} className="day-row">
        <button className="task-check" aria-label={t('habit.checkIn', { name: habit.name })} onClick={() => void run(() => ops.setHabitCheckin(habit.id, today, true, today)).then(m => { if (!m) onProgress(); })}/>
        <span className="day-row-text"><strong>{habit.name}</strong><small>{habitSummary(stats, locale, t)}</small></span></li>)}
      {routines.map(r => { const todays = runFor(personal.executions, r.id, today); const prog = todays ? runProgress(todays) : null;
        return <li key={r.id} className="day-row"><span className="day-time">{t('habit.routine')}</span>
          <span className="day-row-text"><strong>{r.name}</strong><small>{todays?.completedAtMs ? t('day.doneToday') : prog ? t('habit.inProgress', { done: displayNumber(prog.done, locale), total: displayNumber(prog.total, locale) }) : t(r.steps.length === 1 ? 'habit.oneStep' : 'habit.manySteps', { count: displayNumber(r.steps.length, locale) })}</small></span>
          {!todays?.completedAtMs && <button className="soft-button" aria-label={t(todays ? 'habit.continueRoutine' : 'habit.startRoutine', { name: r.name })} onClick={() => void (todays ? Promise.resolve(null) : run(() => ops.startRoutine(r.id, crypto.randomUUID(), today, today))).then(m => { if (!m) openPersonal('routines'); })}>{todays ? t('habit.continue') : <><Check size={13}/> {t('habit.start')}</>}</button>}</li>; })}
    </ul>
  </section>;
}

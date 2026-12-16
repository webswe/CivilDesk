import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, weekStart } from '../domain/dates';
import { objectiveWeek, weeklyReview } from '../domain/personal';
import type { PersonalData } from '../services/personal';
import type { Task } from '../services/workspace';
import { measured, personalCount, shortDate } from './format';
import { useLanguage } from '../i18n/LanguageProvider';
import { displayNumber } from '../i18n/format';

/** A short reflection on one Monday–Sunday week, counted from authoritative records only. No scores, no generated text. */
export function WeekView({ personal, tasks, today }: { personal: PersonalData; tasks: Task[]; today: string }) {
  const { locale, t } = useLanguage();
  const [anchor, setAnchor] = useState(weekStart(today));
  const review = weeklyReview(anchor, personal, tasks, today);
  const objectives = objectiveWeek(personal, tasks, anchor);
  const current = anchor === weekStart(today);
  return <div className="personal-view week-view">
    <div className="button-row week-nav">
      <button className="icon-button" aria-label={t('week.previous')} onClick={() => setAnchor(addDays(anchor, -7))}><ChevronLeft size={18}/></button>
      <strong aria-live="polite">{t(current ? 'week.this' : 'week.of')} · {shortDate(review.start, locale)} – {shortDate(review.end, locale)}</strong>
      <button className="icon-button" aria-label={t('week.next')} disabled={current} onClick={() => setAnchor(addDays(anchor, 7))}><ChevronRight size={18}/></button>
      {!current && <button className="soft-button" onClick={() => setAnchor(weekStart(today))}>{t('week.this')}</button>}
    </div>
    {!review.hasActivity ? <div className="empty-state"><h2>{t(current ? 'week.emptyCurrent' : 'week.emptyPast')}</h2><p>{t('week.emptyHelp')}</p></div>
      : <div className="review-grid">
        <section aria-labelledby="rv-tasks"><h2 id="rv-tasks">{t('week.tasks')}</h2><p>{t(review.tasksCompleted === 1 ? 'week.taskCountOne' : 'week.taskCount', { count: personalCount(review.tasksCompleted, locale, t, 'week.personalTaskOne', 'week.personalTaskMany') })}</p>
          {review.priorities.planned > 0 && <p>{t(review.priorities.planned === 1 ? 'week.priorityCountOne' : 'week.priorityCount', { done: displayNumber(review.priorities.completed, locale), total: personalCount(review.priorities.planned, locale, t, 'week.priorityOne', 'week.priorityMany') })}</p>}</section>
        <section aria-labelledby="rv-habits"><h2 id="rv-habits">{t('personal.habits')}</h2>
          {review.habits.length ? <ul className="course-list" aria-label={t('week.habitList')}>{review.habits.map(h => <li key={h.habit.id} className="course-row"><span className="course-row-text"><strong>{h.habit.name}</strong><small>{t('week.habitCount', { done: displayNumber(h.done, locale), total: displayNumber(h.expected, locale), times: t(h.expected === 1 ? 'week.oneTime' : 'week.manyTimes') })}{h.habit.status === 'paused' ? ' · ' + t('common.paused').toLowerCase() : ''}</small></span></li>)}</ul> : <p className="quiet-note">{t('week.noHabits')}</p>}</section>
        <section aria-labelledby="rv-routines"><h2 id="rv-routines">{t('personal.routines')}</h2><p>{t(review.routines.completed === 1 ? 'week.routineCountOne' : 'week.routineCount', { count: personalCount(review.routines.completed, locale, t, 'week.runOne', 'week.runMany') })}{review.routines.partial ? t(review.routines.partial === 1 ? 'week.partialCountOne' : 'week.partialCount', { count: displayNumber(review.routines.partial, locale) }) : ''}.</p></section>
        <section aria-labelledby="rv-goals"><h2 id="rv-goals">{t('personal.goals')}</h2>
          {review.goals.length ? <ul className="course-list" aria-label={t('week.goalList')}>{review.goals.map(g => <li key={g.goal.id} className="course-row"><span className="course-row-text"><strong>{g.goal.title}</strong><small>{g.completedThisWeek ? t('week.goalCompleted') : g.goal.kind === 'binary' ? t('goal.notDone') : g.added > 0 ? t('week.goalAdded', { amount: measured(g.added, g.goal.unit, locale) }) : t('week.noProgress')}</small></span></li>)}</ul> : <p className="quiet-note">{t('week.noGoals')}</p>}</section>
        <section aria-labelledby="rv-open"><h2 id="rv-open">{t('week.stillOpen')}</h2><p>{review.outstanding.overdue ? t('week.overdue', { count: personalCount(review.outstanding.overdue, locale, t, 'week.overdueOne', 'week.overdueMany') }) + ' ' : ''}{current ? t('week.dueRest', { count: personalCount(review.outstanding.dueThisWeek, locale, t, 'week.personalTaskOne', 'week.personalTaskMany') }) : ''}</p></section>
      </div>}
    {objectives.linked > 0 && <section className="goal-objective-review" aria-label={t('week.linkedActivity')}><h2>{t('week.linked')}</h2><p>{t('week.linkedSentence', { actions: personalCount(objectives.completed, locale, t, 'week.linkedActionOne', 'week.linkedActionMany'), links: personalCount(objectives.linked, locale, t, 'week.linkedLinkOne', 'week.linkedLinkMany') })}</p></section>}
    <p className="time-zone-note">{t('week.exclusions')}</p>
  </div>;
}

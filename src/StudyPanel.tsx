import { useState } from 'react';
import { Pencil, Play, Plus, RotateCcw, X } from 'lucide-react';
import { Modal } from './components/Modal';
import { addWeeks, blockEnd, type BlockDraft, blockState, byStart, goalProgress, totalsBetween, upcomingBlocks, weekEnd, weekStartOf, weekTotals } from './domain/study';
import { relativeDay } from './domain/format';
import { localDate } from './domain/scheduling';
import { effectiveLocale, type Locale } from './domain/language';
import { type AcademicData, type Course } from './services/academic';
import type { StudyBlock, StudyData, StudyGoal } from './services/study';
import type { Task } from './services/workspace';
import { useLanguage } from './i18n/LanguageProvider';
import { LocalizedError } from './i18n/LocalizedError';
import type { DisplayError } from './i18n/appError';
import { displayNumber, displayTime } from './i18n/format';
import { studyDate, studyDuration, studyTimeRange } from './i18n/studyFormat';
import { personalCount } from './personal/format';

const taskTitle = (tasks: Task[], id: string | null) => (id ? tasks.find(t => t.id === id)?.title ?? '' : '');

export function BlockDialog({ draft, setDraft, courses, academic, tasks, sourceContext, error, onSave, onClose }: {
  draft: BlockDraft | null; setDraft: (d: BlockDraft | null) => void; courses: Course[]; academic: AcademicData; tasks: Task[]; sourceContext?: string; error: DisplayError; onSave: (d: BlockDraft) => void; onClose: () => void;
}) {
  const { locale, settings, setSettings, error: languageError, t } = useLanguage();
  const chooseDialogLanguage = (choice: Locale) => {
    if (choice === locale) return;
    const today = localDate();
    if (choice === 'en-US') { void setSettings({ ...settings, englishOverrideDate: today }); return; }
    const withoutOverride = { ...settings, englishOverrideDate: null };
    void setSettings(effectiveLocale(withoutOverride, today) === 'fr-FR' ? withoutOverride : { ...withoutOverride, manualLocale: 'fr-FR' });
  };
  const related = draft ? academic.work.filter(w => w.courseId === draft.courseId).map(w => ({ link: w, task: tasks.find(t => t.id === w.taskId) })).filter(x => x.task && !x.task.completedAtMs || x.task?.id === draft.taskId) : [];
  const task = draft?.taskId ? tasks.find(t => t.id === draft.taskId) : undefined;
  const late = draft && task?.dueDate && draft.startDate > task.dueDate;
  return <Modal open={Boolean(draft)} title={t(draft?.isNew ? 'study.schedule' : 'study.editBlock')} onClose={onClose}>{draft && <form onSubmit={e => { e.preventDefault(); onSave(draft); }}>
    <h2>{t(draft.isNew ? 'study.schedule' : 'study.editBlock')}</h2>
    <label className="study-dialog-language">{t('study.dialogLanguage')}<select value={locale} onChange={e => chooseDialogLanguage(e.target.value as Locale)}><option value="en-US">{t('settings.english')}</option><option value="fr-FR">{t('settings.french')}</option></select></label>
    {languageError && <p role="alert" className="form-error">{t('shell.languageError')}: {languageError}</p>}
    {sourceContext && <p className="time-zone-note">{sourceContext}</p>}
    <div className="form-grid">
      <label>{t('study.course')}<select value={draft.courseId} onChange={e => setDraft({ ...draft, courseId: e.target.value, taskId: null })}>{courses.map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
      <label>{t('study.courseworkOptional')}<select value={draft.taskId ?? ''} onChange={e => setDraft({ ...draft, taskId: e.target.value || null })}><option value="">{t('study.general')}</option>{related.map(x => <option key={x.task!.id} value={x.task!.id}>{t(({ assignment: 'school.assignment', quiz: 'school.quiz', exam: 'school.exam', general: 'school.generalWork' } as const)[x.link.workType])} · {x.task!.title}{x.task!.dueDate ? ` (${t('study.dueOn', { date: studyDate(x.task!.dueDate, locale) })})` : ''}</option>)}</select></label>
    </div>
    <label>{t('study.objective')}<input maxLength={120} placeholder={t('study.objectiveExample')} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
    <div className="form-grid">
      <label>{t('study.date')}<input type="date" required value={draft.startDate} onChange={e => setDraft({ ...draft, startDate: e.target.value })}/></label>
      <label>{t('study.startTime')}<input type="time" required value={draft.startTime} onChange={e => setDraft({ ...draft, startTime: e.target.value })}/></label>
      <label>{t('study.minutes')}<input type="number" required min={5} max={480} step={5} value={draft.durationMinutes} onChange={e => setDraft({ ...draft, durationMinutes: Number(e.target.value) })}/></label>
    </div>
    {draft.startDate && draft.startTime && draft.durationMinutes >= 5 && <p className="time-zone-note">{t('study.ends', { time: displayTime(`${String(blockEnd(draft).getHours()).padStart(2, '0')}:${String(blockEnd(draft).getMinutes()).padStart(2, '0')}`, locale), next: localDate(blockEnd(draft)) !== draft.startDate ? t('study.nextDay') : '' })}</p>}
    {late && <p className="time-zone-note">{t('study.afterDeadline', { date: studyDate(task!.dueDate!, locale) })}</p>}
    {error && <p role="alert" className="form-error"><LocalizedError error={error}/></p>}
    <div className="dialog-actions"><span className="bar-spacer"/><button type="button" className="soft-button" onClick={onClose}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('study.saveBlock')}</button></div>
  </form>}</Modal>;
}

export function GoalDialog({ course, goal, week, error, onSave, onClose }: { course: Course | null; goal: StudyGoal | null; week: string; error: DisplayError; onSave: (g: StudyGoal) => void; onClose: () => void }) {
  const { locale, t } = useLanguage();
  const [minutes, setMinutes] = useState<string>(goal?.weeklyMinutes ? String(goal.weeklyMinutes) : '');
  const [sessions, setSessions] = useState<string>(goal?.weeklySessions ? String(goal.weeklySessions) : '');
  if (!course) return <Modal open={false} title={t('study.weeklyGoal')} onClose={onClose}>{null}</Modal>;
  const build = (clear: boolean): StudyGoal => ({ courseId: course.id, effectiveWeek: week, weeklyMinutes: clear || !minutes ? null : Number(minutes), weeklySessions: clear || !sessions ? null : Number(sessions) });
  return <Modal open title={t('study.goalFor', { code: course.code })} onClose={onClose}><form onSubmit={e => { e.preventDefault(); onSave(build(false)); }}>
    <h2>{t('study.goalFor', { code: course.code })}</h2>
    <div className="form-grid"><label>{t('study.minutesPerWeek')}<input type="number" min={1} max={10080} value={minutes} onChange={e => setMinutes(e.target.value)}/></label><label>{t('study.sessionsPerWeek')}<input type="number" min={1} max={100} value={sessions} onChange={e => setSessions(e.target.value)}/></label></div>
    <p className="time-zone-note">{t('study.goalHelp', { week: studyDate(week, locale) })}</p>
    {error && <p role="alert" className="form-error"><LocalizedError error={error}/></p>}
    <div className="dialog-actions">{goal && <button type="button" className="soft-button danger-link" onClick={() => onSave(build(true))}>{t('study.removeGoal')}</button>}<span className="bar-spacer"/><button type="button" className="soft-button" onClick={onClose}>{t('common.cancel')}</button><button className="primary-button" type="submit" disabled={!minutes && !sessions}>{t('study.saveGoal')}</button></div>
  </form></Modal>;
}

/** The Study view: what is planned, how this week is going, and what has actually been studied. */
export function StudyView({ study, academic, courses, tasks, now, highlightBlock, schedule, editBlock, startBlock, startFocus, setCancelled, editGoal }: {
  study: StudyData; academic: AcademicData; courses: Course[]; tasks: Task[]; now: Date; highlightBlock: string | null;
  schedule: () => void; editBlock: (b: StudyBlock) => void; startBlock: (b: StudyBlock) => void; startFocus: () => void;
  setCancelled: (id: string, cancelled: boolean) => Promise<DisplayError | null>; editGoal: (c: Course) => void
}) {
  const { locale, t } = useLanguage();
  const [period, setPeriod] = useState<'week' | 'last' | 'all'>('week');
  const [message, setMessage] = useState<DisplayError>('');
  const ids = new Set(courses.map(c => c.id));
  const code = (id: string) => academic.courses.find(c => c.id === id)?.code ?? '';
  const mine = { blocks: study.blocks.filter(b => ids.has(b.courseId)), sessions: study.sessions.filter(s => ids.has(s.courseId)) };
  const week = weekStartOf(now);
  const upcoming = upcomingBlocks(mine, now);
  const other = mine.blocks.filter(b => { const s = blockState(b, mine.sessions, now); return s === 'missed' || s === 'cancelled'; }).sort((a, b) => -byStart(a, b));
  const thisWeek = weekTotals(mine.sessions, week);
  const [from, to] = period === 'week' ? [week, weekEnd(week)] : period === 'last' ? [addWeeks(week, -1), weekEnd(addWeeks(week, -1))] : ['0000-01-01', '9999-12-31'];
  const shown = mine.sessions.filter(s => { const d = localDate(new Date(s.finishedAtMs)); return d >= from && d <= to; });
  const totals = totalsBetween(mine.sessions, from, to);
  const plannedMinutes = upcoming.filter(b => b.startDate >= week && b.startDate <= weekEnd(week)).reduce((n, b) => n + b.durationMinutes, 0);
  const duration = (minutes: number) => studyDuration(minutes, locale, t);
  const sessions = (count: number) => personalCount(count, locale, t, 'study.sessionOne', 'study.sessionMany');
  const range = (block: StudyBlock) => studyTimeRange({ ...block, isNew: false }, locale, t);
  const tFn = t;
  async function toggle(id: string, cancelled: boolean) { setMessage(await setCancelled(id, cancelled) ?? ''); }
  const blockRow = (b: StudyBlock, mode: 'upcoming' | 'other') => {
    const state = blockState(b, mine.sessions, now); const t = taskTitle(tasks, b.taskId);
    return <li key={b.id} className={'course-row' + (highlightBlock === b.id ? ' highlight' : '')} aria-current={highlightBlock === b.id ? 'true' : undefined}>
      <span className="course-row-text"><strong>{b.title || (t ? tFn('study.forTask', { name: t }) : tFn('study.session'))}</strong>
        <small>{[code(b.courseId), t && b.title ? t : '', relativeDay(b.startDate, now, locale) + ' · ' + range(b), duration(b.durationMinutes)].filter(Boolean).join(' · ')}</small></span>
      {mode === 'other' && <span className={'tag' + (state === 'missed' ? ' overdue' : '')}>{tFn(state === 'missed' ? 'study.missed' : 'study.cancelled')}</span>}
      {mode === 'upcoming' && <><button className="soft-button" aria-label={tFn('study.startLabel', { name: b.title || t || code(b.courseId) })} onClick={() => startBlock(b)}><Play size={14}/> {tFn('study.start')}</button>
        <button className="icon-button" aria-label={tFn('study.editLabel', { name: b.title || t || code(b.courseId) })} onClick={() => editBlock(b)}><Pencil size={15}/></button>
        <button className="icon-button" aria-label={tFn('study.cancelLabel', { name: b.title || t || code(b.courseId) })} title={tFn('study.cancelHint')} onClick={() => void toggle(b.id, true)}><X size={15}/></button></>}
      {mode === 'other' && state === 'missed' && <button className="soft-button" aria-label={tFn('study.rescheduleLabel', { name: b.title || t || code(b.courseId) })} onClick={() => editBlock(b)}>{tFn('study.reschedule')}</button>}
      {mode === 'other' && state === 'cancelled' && <button className="icon-button" aria-label={tFn('study.restoreLabel', { name: b.title || t || code(b.courseId) })} title={tFn('study.restore')} onClick={() => void toggle(b.id, false)}><RotateCcw size={15}/></button>}
    </li>;
  };
  if (!courses.length) return <div className="empty-state"><h2>{t('study.noCourses')}</h2><p>{t('study.noCoursesHelp')}</p></div>;
  return <div className="study-view">
    <div className="study-actions"><button className="primary-button" onClick={schedule}><Plus size={14}/> {t('study.schedule')}</button><button className="soft-button" onClick={startFocus}><Play size={14}/> {t('study.startFocus')}</button></div>
    {message && <p role="alert" className="form-error"><LocalizedError error={message}/></p>}
    <section className="school-section" aria-labelledby="study-up-heading"><h2 id="study-up-heading">{t('study.planned')}</h2>
      {upcoming.length ? <ul className="course-list" aria-label={t('study.upcomingList')}>{upcoming.map(b => blockRow(b, 'upcoming'))}</ul> : <p className="quiet-note">{t('study.nothingPlanned')}</p>}
      {other.length > 0 && <details className="more-options school-more"><summary>{t('study.otherCount', { count: displayNumber(other.length, locale) })}</summary><ul className="course-list" aria-label={t('study.otherList')}>{other.map(b => blockRow(b, 'other'))}</ul><p className="time-zone-note">{t('study.otherHelp')}</p></details>}
    </section>
    <section className="school-section" aria-labelledby="study-week-heading"><h2 id="study-week-heading">{t('study.thisWeek')}</h2>
      <p className="quiet-note" aria-label={t('study.weeklyTotalsLabel')}>{t('study.weeklyTotals', { duration: duration(thisWeek.minutes), sessions: sessions(thisWeek.sessions) })}{plannedMinutes ? ' · ' + t('study.plannedRemaining', { duration: duration(plannedMinutes) }) : ''}</p>
      <ul className="goal-list" aria-label={t('study.goalsList')}>{courses.map(c => { const p = goalProgress(study, c.id, week);
        return <li key={c.id} className="goal-row"><span className="goal-name"><strong>{c.code}</strong>
          {p ? <small>{[p.goal.weeklyMinutes !== null ? t('study.minutesOfGoal', { done: duration(p.totals.minutes), goal: duration(p.goal.weeklyMinutes) }) : '', p.goal.weeklySessions !== null ? t(p.totals.sessions === 1 ? 'study.sessionsOfGoalOne' : 'study.sessionsOfGoalMany', { done: displayNumber(p.totals.sessions, locale), goal: displayNumber(p.goal.weeklySessions, locale) }) : ''].filter(Boolean).join(' · ')}{p.met ? ' · ' + t('study.goalMet') : ''}</small> : <small>{weekTotals(mine.sessions, week, c.id).minutes ? t('study.studiedNoGoal', { duration: duration(weekTotals(mine.sessions, week, c.id).minutes) }) : t('study.noGoal')}</small>}</span>
          {p && p.goal.weeklyMinutes !== null && <progress max={p.goal.weeklyMinutes} value={Math.min(p.totals.minutes, p.goal.weeklyMinutes)} aria-label={t('study.progressLabel', { code: c.code })}/>}
          <button className="soft-button" aria-label={t(p ? 'study.editGoalLabel' : 'study.setGoalLabel', { code: c.code })} onClick={() => editGoal(c)}>{t(p ? 'study.editGoal' : 'study.setGoal')}</button></li>; })}</ul>
    </section>
    <section className="school-section" aria-labelledby="study-history-heading"><h2 id="study-history-heading">{t('study.history')}</h2>
      <div className="segmented" role="group" aria-label={t('study.historyPeriod')}>{([['week', 'study.thisWeek'], ['last', 'study.lastWeek'], ['all', 'study.allTime']] as const).map(([id, key]) => <button key={id} className={period === id ? 'active' : ''} aria-pressed={period === id} onClick={() => setPeriod(id)}>{t(key)}</button>)}</div>
      {shown.length ? <><p className="quiet-note" aria-label={t('study.historyTotalsLabel')}>{t(totals.sessions === 1 ? 'study.historyTotalsOne' : 'study.historyTotalsMany', { count: displayNumber(totals.sessions, locale), duration: duration(totals.minutes) })}</p>
        <ul className="course-list" aria-label={t('study.completedList')}>{shown.slice(0, 8).map(s => <li key={s.id} className="course-row"><span className="course-row-text"><strong>{code(s.courseId)}{taskTitle(tasks, s.taskId) ? ' · ' + taskTitle(tasks, s.taskId) : ''}</strong><small>{duration(Math.round(s.creditedMs / 60_000))} · {new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(s.finishedAtMs))}</small></span></li>)}</ul>
        {shown.length > 8 && <details className="more-options"><summary>{t(shown.length - 8 === 1 ? 'study.earlierOne' : 'study.earlierMany', { count: displayNumber(shown.length - 8, locale) })}</summary><ul className="course-list">{shown.slice(8).map(s => <li key={s.id} className="course-row"><span className="course-row-text"><strong>{code(s.courseId)}{taskTitle(tasks, s.taskId) ? ' · ' + taskTitle(tasks, s.taskId) : ''}</strong><small>{duration(Math.round(s.creditedMs / 60_000))} · {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(s.finishedAtMs))}</small></span></li>)}</ul></details>}</>
        : <div className="empty-state"><h2>{t(period === 'all' ? 'study.noHistoryYet' : 'study.noHistoryPeriod')}</h2><p>{t('study.noHistoryHelp')}</p></div>}
    </section>
  </div>;
}

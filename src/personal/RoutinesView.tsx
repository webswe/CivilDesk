import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { runFor, runProgress } from '../domain/personal';
import type { PersonalData, Routine, RoutineExecution, RoutineInput } from '../services/personal';
import { FormDialog, WeekdayPicker, type PersonalOps, type Run } from './shared';
import { clock, personalCount, routineSchedule, shortDate } from './format';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { displayNumber } from '../i18n/format';

const draftFor = (routine?: Routine): RoutineInput => routine
  ? { id: routine.id, name: routine.name, description: routine.description, scheduleDays: routine.scheduleDays, scheduleTime: routine.scheduleTime, steps: routine.steps.map(s => ({ ...s })) }
  : { id: crypto.randomUUID(), name: '', description: '', scheduleDays: [], scheduleTime: null, steps: [{ id: crypto.randomUUID(), title: '' }] };

/** The checklist for one run. Checking a step saves it at once, so partial progress survives closing the app. */
export function RoutineRun({ routine, run: execution, ops, runOp, onDone }: { routine: Routine; run: RoutineExecution; ops: PersonalOps; runOp: Run; onDone: () => void }) {
  const { locale, t } = useLanguage();
  const [message, setMessage] = useState<DisplayError>('');
  const progress = runProgress(execution); const complete = execution.completedAtMs !== null;
  return <div className="routine-run" role="group" aria-label={t('routine.checklist', { name: routine.name })}>
    <ul className="routine-steps">{execution.steps.map(s => <li key={s.position}><label className="check-row routine-step"><input type="checkbox" checked={s.doneAtMs !== null} disabled={complete} onChange={e => void runOp(() => ops.setRoutineStep(execution.id, s.position, e.target.checked)).then(m => setMessage(m ?? ''))}/><span className={s.doneAtMs !== null ? 'step-done' : ''}>{s.title}</span></label></li>)}</ul>
    {complete ? <p className="quiet-note">{t('routine.doneAt', { time: clock(execution.completedAtMs!, locale) })} · {t(progress.total === 1 ? 'habit.oneStep' : 'habit.manySteps', { count: displayNumber(progress.total, locale) })}</p>
      : <div className="button-row"><button className="primary-button" disabled={progress.done < progress.total} onClick={() => void runOp(() => ops.completeRoutine(execution.id)).then(m => { setMessage(m ?? ''); if (!m) onDone(); })}><Check size={14}/> {t('routine.finish')}</button><span className="quiet-note" aria-live="polite">{t(progress.total === 1 ? 'routine.progressOne' : 'routine.progress', { done: displayNumber(progress.done, locale), total: displayNumber(progress.total, locale) })}{progress.done < progress.total ? ' · ' + t('routine.progressSaved') : ''}</span></div>}
    {message && <p role="alert" className="form-error"><LocalizedError error={message}/></p>}
  </div>;
}

export function RoutinesView({ data, today, ops, run, onDone }: { data: PersonalData; today: string; ops: PersonalOps; run: Run; onDone: () => void }) {
  const { locale, t } = useLanguage();
  const [draft, setDraft] = useState<RoutineInput | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<DisplayError>('');
  const [notice, setNotice] = useState<DisplayError>('');
  const editing = draft ? data.routines.some(r => r.id === draft.id) : false;
  const patch = (v: Partial<RoutineInput>) => setDraft(d => d ? { ...d, ...v } : d);
  const moveStep = (i: number, by: number) => setDraft(d => { if (!d) return d; const steps = [...d.steps]; const [s] = steps.splice(i, 1); steps.splice(i + by, 0, s!); return { ...d, steps }; });
  const active = data.routines.filter(r => r.status === 'active'); const others = data.routines.filter(r => r.status !== 'active');
  async function start(routine: Routine) { setNotice(await run(() => ops.startRoutine(routine.id, crypto.randomUUID(), today, today)) ?? ''); setOpen(routine.id); }
  async function changeStatus(routine: Routine, status: Routine['status']) { setNotice(await run(() => ops.setRoutineStatus(routine.id, status)) ?? ''); }
  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) { setError(t('routine.validationName')); return; }
    if (!draft.steps.length || draft.steps.some(step => !step.title.trim())) { setError(t('routine.validationSteps')); return; }
    const message = await run(() => ops.saveRoutine({ ...draft, scheduleTime: draft.scheduleTime || null }));
    if (message) setError(message); else { setDraft(null); setError(''); }
  }
  const row = (routine: Routine) => {
    const todays = runFor(data.executions, routine.id, today); const isOpen = open === routine.id;
    const past = data.executions.filter(e => e.routineId === routine.id && e.occurrenceDate !== today).slice(0, 8);
    const progress = todays ? runProgress(todays) : null;
    return <li key={routine.id} className="routine-item">
      <div className="goal-row">
        <span className="goal-name"><strong>{routine.name}</strong><small>{[routineSchedule(routine, locale, t), personalCount(routine.steps.length, locale, t, 'habit.oneStep', 'habit.manySteps'), todays ? (todays.completedAtMs ? t('routine.done') : t('habit.inProgress', { done: displayNumber(progress!.done, locale), total: displayNumber(progress!.total, locale) })) : '', routine.status !== 'active' ? t(routine.status === 'paused' ? 'common.paused' : 'common.archived') : ''].filter(Boolean).join(' · ')}</small></span>
        {routine.status === 'active' && !todays && <button className="soft-button" aria-label={t('routine.startFor', { name: routine.name })} onClick={() => void start(routine)}><Play size={14}/> {t('habit.start')}</button>}
        {routine.status === 'active' && todays && !todays.completedAtMs && <button className="soft-button" aria-label={t('routine.continueFor', { name: routine.name })} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : routine.id)}>{isOpen ? t('routine.hideChecklist') : t('habit.continue')}</button>}
        <button className="icon-button" aria-label={t('common.edit', { name: routine.name })} onClick={() => { setError(''); setDraft(draftFor(routine)); }}><Pencil size={15}/></button>
      </div>
      {todays && !todays.completedAtMs && routine.status === 'active' && isOpen && <RoutineRun routine={routine} run={todays} ops={ops} runOp={run} onDone={onDone}/>}
      {todays?.completedAtMs && <p className="quiet-note routine-done">{t('routine.doneAt', { time: clock(todays.completedAtMs, locale) })}</p>}
      <details className="more-options"><summary>{t('routine.historyOptions')}</summary>
        {past.length ? <ul className="course-list" aria-label={t('routine.previous', { name: routine.name })}>{past.map(e => { const p = runProgress(e); return <li key={e.id} className="course-row"><span className="course-row-text"><strong>{shortDate(e.occurrenceDate, locale)}</strong><small>{e.completedAtMs ? t('routine.historyCompleted', { count: personalCount(p.total, locale, t, 'habit.oneStep', 'habit.manySteps') }) : t(p.total === 1 ? 'routine.partlyOne' : 'routine.partly', { done: displayNumber(p.done, locale), total: displayNumber(p.total, locale) })}</small></span></li>; })}</ul> : <p className="quiet-note">{t('routine.noEarlier')}</p>}
        <div className="button-row">
          {routine.status === 'active' && <button className="soft-button" onClick={() => void changeStatus(routine, 'paused')}>{t('common.pause')}</button>}
          {routine.status === 'paused' && <button className="soft-button" onClick={() => void changeStatus(routine, 'active')}>{t('common.resume')}</button>}
          {routine.status !== 'archived' && <button className="soft-button" onClick={() => void changeStatus(routine, 'archived')}>{t('common.archive')}</button>}
          {routine.status === 'archived' && <button className="soft-button" onClick={() => void changeStatus(routine, 'active')}>{t('common.restore')}</button>}
        </div>
      </details>
    </li>;
  };
  return <div className="personal-view">
    <div className="study-actions"><button className="primary-button" onClick={() => { setError(''); setDraft(draftFor()); }}><Plus size={14}/> {t('routine.new')}</button></div>
    {notice && <p role="alert" className="form-error"><LocalizedError error={notice}/></p>}
    {data.routines.length === 0 ? <div className="empty-state"><h2>{t('routine.none')}</h2><p>{t('routine.emptyHelp')}</p></div>
      : <section className="school-section" aria-labelledby="routines-heading"><h2 id="routines-heading">{t('personal.routines')}</h2>
        {active.length ? <ul className="goal-list" aria-label={t('personal.routines')}>{active.map(row)}</ul> : <p className="quiet-note">{t('routine.noActive')}</p>}
        {others.length > 0 && <details className="more-options school-more"><summary>{t('routine.other', { count: displayNumber(others.length, locale) })}</summary><ul className="goal-list" aria-label={t('routine.otherList')}>{others.map(row)}</ul></details>}
      </section>}
    {draft && <FormDialog title={t(editing ? 'routine.edit' : 'routine.new')} submitLabel={t('routine.save')} error={error} onClose={() => { setDraft(null); setError(''); }} onSubmit={() => void save()}>
      <label>{t('common.name')}<input autoFocus required maxLength={120} value={draft.name} onChange={e => patch({ name: e.target.value })}/></label>
      <fieldset className="subtasks"><legend>{t('routine.stepsOrder')}</legend>
        {draft.steps.map((s, i) => <div className="subtask-row" key={s.id}>
          <input aria-label={t('routine.step', { count: displayNumber(i + 1, locale) })} required maxLength={200} value={s.title} onChange={e => patch({ steps: draft.steps.map(x => x.id === s.id ? { ...x, title: e.target.value } : x) })}/>
          <button type="button" className="icon-button" aria-label={t('routine.moveUp', { count: displayNumber(i + 1, locale) })} disabled={i === 0} onClick={() => moveStep(i, -1)}><ArrowUp size={15}/></button>
          <button type="button" className="icon-button" aria-label={t('routine.moveDown', { count: displayNumber(i + 1, locale) })} disabled={i === draft.steps.length - 1} onClick={() => moveStep(i, 1)}><ArrowDown size={15}/></button>
          <button type="button" className="icon-button" aria-label={t('routine.removeStep', { count: displayNumber(i + 1, locale) })} disabled={draft.steps.length === 1} onClick={() => patch({ steps: draft.steps.filter(x => x.id !== s.id) })}><Trash2 size={15}/></button>
        </div>)}
        <button type="button" className="soft-button" disabled={draft.steps.length >= 40} onClick={() => patch({ steps: [...draft.steps, { id: crypto.randomUUID(), title: '' }] })}><Plus size={14}/> {t('routine.addStep')}</button>
      </fieldset>
      <WeekdayPicker legend={t('routine.usualDays')} value={draft.scheduleDays} onChange={scheduleDays => patch({ scheduleDays, scheduleTime: scheduleDays.length ? draft.scheduleTime : null })}/>
      <label>{t('routine.usualTime')}<input type="time" disabled={draft.scheduleDays.length === 0} value={draft.scheduleTime ?? ''} onChange={e => patch({ scheduleTime: e.target.value || null })}/></label>
      <p className="time-zone-note">{t('routine.scheduleHelp')}</p>
      <details className="more-options" open={Boolean(draft.description)}><summary>{t('common.notes')}</summary><label>{t('common.description')}<textarea rows={3} maxLength={2000} value={draft.description} onChange={e => patch({ description: e.target.value })}/></label></details>
    </FormDialog>}
  </div>;
}

import { useState } from 'react';
import { Pencil, Plus, Undo2 } from 'lucide-react';
import { goalSummary, liveEntries, periodHistory, type GoalSummary } from '../domain/personal';
import type { Goal, GoalEntry, GoalInput, GoalKind, PersonalData } from '../services/personal';
import type { Period } from '../domain/dates';
import { FormDialog, type PersonalOps, type Run } from './shared';
import { measured, shortDate } from './format';
import type { Task } from '../services/workspace';
import { GoalObjectives } from './GoalObjectives';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { displayNumber } from '../i18n/format';
import type { Locale } from '../domain/language';
import type { TranslationKey } from '../i18n/catalog';

const kindKey: Record<GoalKind, TranslationKey> = { binary: 'goal.yesNo', numeric: 'goal.measured', periodic: 'goal.repeating' };
const periodKey: Record<Period, TranslationKey> = { daily: 'goal.daily', weekly: 'goal.weekly', monthly: 'goal.monthly' };
const periodNounKey: Record<Period, TranslationKey> = { daily: 'goal.today', weekly: 'goal.thisWeek', monthly: 'goal.thisMonth' };
const draftFor = (today: string, goal?: Goal): GoalInput => goal
  ? { id: goal.id, title: goal.title, description: goal.description, kind: goal.kind, target: goal.target, unit: goal.unit, period: goal.period, startDate: goal.startDate, targetDate: goal.targetDate }
  : { id: crypto.randomUUID(), title: '', description: '', kind: 'numeric', target: null, unit: '', period: null, startDate: today, targetDate: null };

function summaryText(goal: Goal, s: GoalSummary, locale: Locale, t: (key: TranslationKey, values?: Record<string, string | number>) => string): string {
  if (goal.kind === 'binary') return goal.status === 'completed' ? t('common.completed') : t('goal.notDone');
  const unit = goal.unit;
  const done = measured(s.total, unit, locale);
  const target = (s.target !== null ? measured(s.target, unit, locale) : '—');
  if (goal.kind === 'periodic' && goal.period) return t('goal.periodProgress', { done, target, period: t(periodNounKey[goal.period]) }) + (s.reached ? ' · ' + t('goal.targetMet') : '');
  return t('goal.of', { done, target: goal.target !== null ? measured(goal.target, unit, locale) : '—' }) + (s.reached ? ' · ' + t('goal.targetReached') : '');
}

export function GoalsView({ data, today, ops, run, tasks = [] }: { data: PersonalData; today: string; ops: PersonalOps; run: Run; tasks?: Task[] }) {
  const { locale, t } = useLanguage();
  const [draft, setDraft] = useState<GoalInput | null>(null);
  const [logging, setLogging] = useState<{ goal: Goal; id: string; amount: string; date: string; note: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<DisplayError>('');
  const [notice, setNotice] = useState<DisplayError>('');
  const editing = draft ? data.goals.some(g => g.id === draft.id) : false;
  const active = data.goals.filter(g => g.status === 'active'); const others = data.goals.filter(g => g.status !== 'active');
  const patch = (v: Partial<GoalInput>) => setDraft(d => d ? { ...d, ...v } : d);
  const act = async (operation: () => Promise<void>) => { setNotice(await run(operation) ?? ''); };

  async function saveDraft() {
    if (!draft) return;
    if (!draft.title.trim()) { setError(t('goal.validationTitle')); return; }
    if (draft.kind !== 'binary' && (!Number.isInteger(draft.target) || draft.target === null || draft.target < 1)) { setError(t('goal.validationTarget')); return; }
    const input: GoalInput = { ...draft, target: draft.kind === 'binary' ? null : draft.target, period: draft.kind === 'periodic' ? draft.period ?? 'weekly' : null, targetDate: draft.targetDate || null };
    const message = await run(() => ops.saveGoal(input, today));
    if (message) setError(message); else { setDraft(null); setError(''); }
  }
  async function saveProgress() {
    if (!logging) return;
    if (!Number.isInteger(Number(logging.amount)) || Number(logging.amount) < 1 || !logging.amount) { setError(t('goal.validationAmount')); return; }
    const message = await run(() => ops.addGoalEntry({ id: logging.id, goalId: logging.goal.id, entryDate: logging.date, amount: Number(logging.amount), note: logging.note }, today));
    if (message) setError(message); else { setLogging(null); setError(''); }
  }
  const goalRow = (goal: Goal) => {
    const s = goalSummary(goal, data.goalTargets, data.goalEntries, today); const isOpen = open === goal.id;
    const entries = data.goalEntries.filter(e => e.goalId === goal.id).sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAtMs - a.createdAtMs);
    const history = periodHistory(goal, data.goalTargets, data.goalEntries, today);
    return <li key={goal.id} className="goal-item">
      <div className="goal-row">
        <span className="goal-name"><button className="context-link goal-title" aria-expanded={isOpen} aria-label={t(isOpen ? 'common.hideDetails' : 'common.showDetails', { name: goal.title })} onClick={() => setOpen(isOpen ? null : goal.id)}>{goal.title}</button>
          <small>{[t(kindKey[goal.kind]) + (goal.period ? ' · ' + t(periodKey[goal.period]).toLowerCase() : ''), summaryText(goal, s, locale, t), goal.targetDate ? t('goal.aim', { date: shortDate(goal.targetDate, locale) }) : '', goal.status !== 'active' ? t(goal.status === 'paused' ? 'common.paused' : goal.status === 'completed' ? 'common.completed' : 'common.archived') : ''].filter(Boolean).join(' · ')}</small></span>
        {goal.kind !== 'binary' && s.fraction !== null && <progress max={1} value={s.fraction} aria-label={t('goal.progressFor', { name: goal.title })}/>}
        {goal.status === 'active' && goal.kind !== 'binary' && <button className="soft-button" aria-label={t('goal.logFor', { name: goal.title })} onClick={() => { setError(''); setLogging({ goal, id: crypto.randomUUID(), amount: '', date: today, note: '' }); }}><Plus size={14}/> {t('goal.log')}</button>}
        {goal.status === 'active' && goal.kind !== 'periodic' && <button className="soft-button" aria-label={t('goal.markFor', { name: goal.title })} onClick={() => void act(() => ops.setGoalStatus(goal.id, 'completed'))}>{t(goal.kind === 'numeric' && s.reached ? 'goal.mark' : 'goal.complete')}</button>}
        {goal.status === 'completed' && <button className="soft-button" aria-label={t('goal.reopenFor', { name: goal.title })} onClick={() => void act(() => ops.setGoalStatus(goal.id, 'active'))}><Undo2 size={14}/> {t('goal.reopen')}</button>}
        <button className="icon-button" aria-label={t('common.edit', { name: goal.title })} onClick={() => { setError(''); setDraft(draftFor(today, goal)); }}><Pencil size={15}/></button>
      </div>
      {isOpen && <div className="goal-detail" aria-label={t('common.details', { name: goal.title })}>
        {goal.description && <p className="quiet-note">{goal.description}</p>}
        <GoalObjectives goal={goal} data={data} tasks={tasks} today={today} ops={ops} run={run}/>
        <div className="button-row">
          {goal.status === 'active' && <button className="soft-button" onClick={() => void act(() => ops.setGoalStatus(goal.id, 'paused'))}>{t('common.pause')}</button>}
          {goal.status === 'paused' && <button className="soft-button" onClick={() => void act(() => ops.setGoalStatus(goal.id, 'active'))}>{t('common.resume')}</button>}
          {goal.status !== 'archived' && <button className="soft-button" onClick={() => void act(() => ops.setGoalStatus(goal.id, 'archived'))}>{t('common.archive')}</button>}
          {goal.status === 'archived' && <button className="soft-button" onClick={() => void act(() => ops.setGoalStatus(goal.id, 'active'))}>{t('common.restore')}</button>}
        </div>
        {goal.kind !== 'binary' && <>
          <h3>{t('goal.history')}</h3>
          {entries.length ? <ul className="course-list" aria-label={t('goal.entriesFor', { name: goal.title })}>{entries.slice(0, 20).map((e: GoalEntry) => <li key={e.id} className="course-row"><span className="course-row-text"><strong className={e.voidedAtMs ? 'voided' : ''}>{'+' + measured(e.amount, goal.unit, locale)}</strong><small>{shortDate(e.entryDate, locale)}{e.note ? ' · ' + e.note : ''}{e.voidedAtMs ? ' · ' + t('goal.removed') : ''}</small></span>
            {!e.voidedAtMs && <button className="soft-button" aria-label={t('goal.removeEntry', { amount: measured(e.amount, goal.unit, locale), date: shortDate(e.entryDate, locale) })} onClick={() => void act(() => ops.voidGoalEntry(e.id))}>{t('goal.remove')}</button>}</li>)}</ul>
            : <p className="quiet-note">{t('goal.noProgress')}</p>}
          {entries.length > 0 && <p className="time-zone-note">{t(liveEntries(data.goalEntries, goal.id).length === 1 ? 'goal.correctionOne' : 'goal.correction', { count: t(liveEntries(data.goalEntries, goal.id).length === 1 ? 'goal.oneEntry' : 'goal.manyEntries', { count: displayNumber(liveEntries(data.goalEntries, goal.id).length, locale) }) })}</p>}
          {history.length > 0 && <><h3>{t('goal.earlier', { period: t(goal.period === 'daily' ? 'goal.days' : goal.period === 'monthly' ? 'goal.months' : 'goal.weeks').toLowerCase() })}</h3><ul className="course-list" aria-label={t('goal.earlierFor', { name: goal.title })}>{history.map(h => <li key={h.start} className="course-row"><span className="course-row-text"><strong>{t('goal.of', { done: measured(h.total, goal.unit, locale), target: h.target !== null ? measured(h.target, goal.unit, locale) : '—' })}</strong><small>{shortDate(h.start, locale)}{h.end !== h.start ? ' – ' + shortDate(h.end, locale) : ''}{h.met ? ' · ' + t('goal.targetMet') : ''}</small></span></li>)}</ul></>}
        </>}
      </div>}
    </li>;
  };
  return <div className="personal-view">
    <div className="study-actions"><button className="primary-button" onClick={() => { setError(''); setDraft(draftFor(today)); }}><Plus size={14}/> {t('goal.new')}</button></div>
    {notice && <p role="alert" className="form-error"><LocalizedError error={notice}/></p>}
    {data.goals.length === 0 ? <div className="empty-state"><h2>{t('goal.none')}</h2><p>{t('goal.emptyHelp')}</p></div>
      : <section className="school-section" aria-labelledby="goals-active-heading"><h2 id="goals-active-heading">{t('goal.active')}</h2>
        {active.length ? <ul className="goal-list" aria-label={t('goal.active')}>{active.map(goalRow)}</ul> : <p className="quiet-note">{t('goal.noActive')}</p>}
        {others.length > 0 && <details className="more-options school-more"><summary>{t('goal.other', { count: displayNumber(others.length, locale) })}</summary><ul className="goal-list" aria-label={t('goal.otherList')}>{others.map(goalRow)}</ul></details>}
      </section>}
    {draft && <FormDialog title={t(editing ? 'goal.edit' : 'goal.new')} submitLabel={t('goal.save')} error={error} onClose={() => { setDraft(null); setError(''); }} onSubmit={() => void saveDraft()}>
      <label>{t('common.title')}<input autoFocus required maxLength={200} value={draft.title} onChange={e => patch({ title: e.target.value })}/></label>
      <div className="form-grid">
        <label>{t('goal.type')}<select value={draft.kind} disabled={editing} onChange={e => patch({ kind: e.target.value as GoalKind, period: e.target.value === 'periodic' ? draft.period ?? 'weekly' : null })}><option value="numeric">{t('goal.measuredExample')}</option><option value="periodic">{t('goal.repeatingExample')}</option><option value="binary">{t('goal.yesNoExample')}</option></select></label>
        {draft.kind === 'periodic' && <label>{t('goal.repeats')}<select value={draft.period ?? 'weekly'} disabled={editing} onChange={e => patch({ period: e.target.value as Period })}><option value="daily">{t('goal.daily')}</option><option value="weekly">{t('goal.weekly')}</option><option value="monthly">{t('goal.monthly')}</option></select></label>}
        {draft.kind !== 'binary' && <label>{t('goal.target')}<input type="number" min={1} max={1000000000} step={1} required value={draft.target ?? ''} onChange={e => patch({ target: e.target.value === '' ? null : Number(e.target.value) })}/></label>}
        {draft.kind !== 'binary' && <label>{t('goal.unit')}<input maxLength={40} placeholder={t('goal.unitExample')} value={draft.unit} onChange={e => patch({ unit: e.target.value })}/></label>}
        <label>{t('goal.starts')}<input type="date" required disabled={editing} value={draft.startDate} onChange={e => patch({ startDate: e.target.value })}/></label>
        <label>{t('goal.finishBy')}<input type="date" value={draft.targetDate ?? ''} min={draft.startDate} onChange={e => patch({ targetDate: e.target.value || null })}/></label>
      </div>
      {editing && draft.kind === 'periodic' && <p className="time-zone-note">{t('goal.targetChange', { period: t(draft.period === 'daily' ? 'goal.day' : draft.period === 'monthly' ? 'goal.month' : 'goal.week') })}</p>}
      {draft.kind !== 'binary' && <p className="time-zone-note">{t('goal.wholeNumbers')}</p>}
      <details className="more-options" open={Boolean(draft.description)}><summary>{t('common.notes')}</summary><label>{t('common.description')}<textarea rows={3} maxLength={5000} value={draft.description} onChange={e => patch({ description: e.target.value })}/></label></details>
    </FormDialog>}
    {logging && <FormDialog title={t('goal.logTitle', { name: logging.goal.title })} submitLabel={t('goal.saveProgress')} error={error} onClose={() => { setLogging(null); setError(''); }} onSubmit={() => void saveProgress()}>
      <div className="form-grid">
        <label>{t('goal.amount')}{logging.goal.unit ? ' (' + logging.goal.unit + ')' : ''}<input autoFocus type="number" required min={1} step={1} value={logging.amount} onChange={e => setLogging({ ...logging, amount: e.target.value })}/></label>
        <label>{t('goal.date')}<input type="date" required max={today} min={logging.goal.startDate} value={logging.date} onChange={e => setLogging({ ...logging, date: e.target.value })}/></label>
      </div>
      <label>{t('goal.note')}<input maxLength={500} value={logging.note} onChange={e => setLogging({ ...logging, note: e.target.value })}/></label>
    </FormDialog>}
  </div>;
}

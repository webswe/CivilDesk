import { useState } from 'react';
import { Pause, Pencil, Play, Plus, RotateCcw, SkipForward, Square } from 'lucide-react';
import { nextOccurrence, skippedFrom } from '../domain/personal';
import { relativeDay } from '../domain/format';
import type { Frequency } from '../domain/dates';
import type { PersonalData, RecurrenceInput, RecurrenceRule } from '../services/personal';
import type { Task } from '../services/workspace';
import { FormDialog, WeekdayPicker, type PersonalOps, type Run } from './shared';
import { recurrenceSchedule, shortDate } from './format';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { displayNumber, displayTime } from '../i18n/format';

const draftFor = (today: string, rule?: RecurrenceRule): RecurrenceInput => rule
  ? { id: rule.id, title: rule.title, description: rule.description, priority: rule.priority, frequency: rule.frequency, weekdays: rule.weekdays, monthDay: rule.monthDay, startDate: rule.startDate, endDate: rule.endDate, dueTime: rule.dueTime, reminderOffsetMinutes: rule.reminderOffsetMinutes }
  : { id: crypto.randomUUID(), title: '', description: '', priority: 'normal', frequency: 'weekly', weekdays: [], monthDay: null, startDate: today, endDate: null, dueTime: null, reminderOffsetMinutes: null };

/**
 * Recurring responsibilities. A rule creates ordinary tasks (the only task system); this section manages the
 * rule. Completing an occurrence is the normal task checkbox, and it never completes any other occurrence.
 */
export function RecurringSection({ personal, tasks, today, ops, run }: { personal: PersonalData; tasks: Task[]; today: string; ops: PersonalOps; run: Run }) {
  const { locale, t } = useLanguage();
  const [draft, setDraft] = useState<RecurrenceInput | null>(null);
  const [error, setError] = useState<DisplayError>('');
  const [notice, setNotice] = useState<DisplayError>('');
  const editing = draft ? personal.rules.some(r => r.id === draft.id) : false;
  const patch = (v: Partial<RecurrenceInput>) => setDraft(d => d ? { ...d, ...v } : d);
  const act = async (operation: () => Promise<void>) => setNotice(await run(operation) ?? '');
  const live = personal.rules.filter(r => r.status !== 'ended'); const ended = personal.rules.filter(r => r.status === 'ended');
  async function save() {
    if (!draft) return;
    if (draft.frequency === 'weekly' && !draft.weekdays.length) { setError(t('rec.noWeekdays')); return; }
    if (draft.frequency === 'monthly' && (!Number.isInteger(draft.monthDay) || draft.monthDay === null || draft.monthDay < 1 || draft.monthDay > 31)) { setError(t('rec.invalidMonthDay')); return; }
    if (draft.endDate && draft.endDate < draft.startDate) { setError(t('rec.invalidRange')); return; }
    const input: RecurrenceInput = { ...draft, weekdays: draft.frequency === 'weekly' ? draft.weekdays : [], monthDay: draft.frequency === 'monthly' ? draft.monthDay ?? 1 : null, endDate: draft.endDate || null, dueTime: draft.dueTime || null };
    const message = await run(() => ops.saveRecurrence(input, today));
    if (message) setError(message); else { setDraft(null); setError(''); }
  }
  const row = (rule: RecurrenceRule) => {
    const next = nextOccurrence(rule, personal.occurrences, tasks, today); const skipped = skippedFrom(rule, personal.occurrences, today);
    return <li key={rule.id} className="recurring-item">
      <div className="goal-row">
        <span className="goal-name"><strong>{rule.title}</strong><small>{[recurrenceSchedule(rule, locale, t), rule.dueTime ? t('rec.at', { time: displayTime(rule.dueTime, locale) }) : '', rule.status === 'active' ? (next ? t('rec.next', { relative: relativeDay(next.date, undefined, locale), date: shortDate(next.date, locale) }) : t('rec.nextNear')) : rule.status === 'paused' ? t('rec.paused') : t('rec.ended')].filter(Boolean).join(' · ')}</small></span>
        {rule.status === 'active' && next && <button className="soft-button" aria-label={t('rec.skipLabel', { name: rule.title })} title={t('rec.skipHint')} onClick={() => void act(() => ops.skipOccurrence(next.taskId))}><SkipForward size={14}/> {t('rec.skipNext')}</button>}
        {rule.status !== 'ended' && <button className="icon-button" aria-label={t('rec.editLabel', { name: rule.title })} onClick={() => { setError(''); setDraft(draftFor(today, rule)); }}><Pencil size={15}/></button>}
        {rule.status === 'active' && <button className="icon-button" aria-label={t('rec.pauseLabel', { name: rule.title })} title={t('common.pause')} onClick={() => void act(() => ops.setRecurrenceStatus(rule.id, 'paused', today))}><Pause size={15}/></button>}
        {rule.status === 'paused' && <button className="icon-button" aria-label={t('rec.resumeLabel', { name: rule.title })} title={t('common.resume')} onClick={() => void act(() => ops.setRecurrenceStatus(rule.id, 'active', today))}><Play size={15}/></button>}
        {rule.status !== 'ended' && <button className="icon-button" aria-label={t('rec.endLabel', { name: rule.title })} title={t('rec.end')} onClick={() => { if (window.confirm(t('rec.endConfirm', { name: rule.title }))) void act(() => ops.setRecurrenceStatus(rule.id, 'ended', today)); }}><Square size={14}/></button>}
      </div>
      {skipped.map(o => <p key={o.occurrenceDate} className="quiet-note skipped-note">{t('rec.skipped', { date: shortDate(o.occurrenceDate, locale) })} <button className="context-link" aria-label={t('rec.restoreLabel', { name: rule.title, date: shortDate(o.occurrenceDate, locale) })} onClick={() => void act(() => ops.restoreOccurrence(rule.id, o.occurrenceDate, today))}><RotateCcw size={12}/> {t('rec.restore')}</button></p>)}
    </li>;
  };
  return <details className="more-options recurring-section">
    <summary>{t('rec.title', { count: displayNumber(live.length, locale) })}</summary>
    <div className="study-actions"><button className="soft-button" onClick={() => { setError(''); setDraft(draftFor(today)); }}><Plus size={14}/> {t('rec.new')}</button></div>
    {notice && <p role="alert" className="form-error"><LocalizedError error={notice}/></p>}
    {live.length ? <ul className="goal-list" aria-label={t('rec.list')}>{live.map(row)}</ul> : <p className="quiet-note">{t('rec.empty')}</p>}
    {ended.length > 0 && <details className="more-options"><summary>{t('rec.endedCount', { count: displayNumber(ended.length, locale) })}</summary><ul className="goal-list" aria-label={t('rec.endedList')}>{ended.map(row)}</ul></details>}
    {draft && <FormDialog title={t(editing ? 'rec.edit' : 'rec.new')} submitLabel={t('rec.save')} error={error} onClose={() => { setDraft(null); setError(''); }} onSubmit={() => void save()}>
      <label>{t('rec.titleField')}<input autoFocus required maxLength={200} value={draft.title} onChange={e => patch({ title: e.target.value })}/></label>
      <div className="form-grid">
        <label>{t('rec.repeats')}<select value={draft.frequency} onChange={e => patch({ frequency: e.target.value as Frequency, monthDay: e.target.value === 'monthly' ? draft.monthDay ?? 1 : null })}><option value="daily">{t('rec.daily')}</option><option value="weekly">{t('rec.weekly')}</option><option value="monthly">{t('rec.monthly')}</option></select></label>
        {draft.frequency === 'monthly' && <label>{t('rec.monthDay')}<input type="number" min={1} max={31} required value={draft.monthDay ?? 1} onChange={e => patch({ monthDay: Number(e.target.value) })}/></label>}
        <label>{t('rec.starts')}<input type="date" required value={draft.startDate} onChange={e => patch({ startDate: e.target.value })}/></label>
        <label>{t('rec.ends')}<input type="date" min={draft.startDate} value={draft.endDate ?? ''} onChange={e => patch({ endDate: e.target.value || null })}/></label>
        <label>{t('rec.dueTime')}<input type="time" value={draft.dueTime ?? ''} onChange={e => patch({ dueTime: e.target.value || null, reminderOffsetMinutes: e.target.value ? draft.reminderOffsetMinutes : null })}/></label>
        <label>{t('task.reminder')}<select value={draft.reminderOffsetMinutes ?? ''} disabled={!draft.dueTime} onChange={e => patch({ reminderOffsetMinutes: e.target.value === '' ? null : Number(e.target.value) })}><option value="">{t('task.none')}</option><option value="0">{t('task.atDue')}</option><option value="5">{t('task.fiveBefore')}</option><option value="15">{t('task.fifteenBefore')}</option><option value="60">{t('task.hourBefore')}</option><option value="1440">{t('task.dayBefore')}</option></select></label>
        <label>{t('rec.priority')}<select value={draft.priority} onChange={e => patch({ priority: e.target.value as RecurrenceInput['priority'] })}><option value="low">{t('rec.low')}</option><option value="normal">{t('rec.normal')}</option><option value="high">{t('rec.high')}</option></select></label>
      </div>
      {draft.frequency === 'weekly' && <WeekdayPicker legend={t('rec.weekdays')} value={draft.weekdays} onChange={weekdays => patch({ weekdays })}/>}
      {draft.frequency === 'monthly' && (draft.monthDay ?? 1) > 28 && <p className="time-zone-note">{t('rec.shortMonth')}</p>}
      <p className="time-zone-note">{t('rec.scheduleHelp')}</p>
      <details className="more-options" open={Boolean(draft.description)}><summary>{t('common.notes')}</summary><label>{t('common.description')}<textarea rows={3} maxLength={10000} value={draft.description} onChange={e => patch({ description: e.target.value })}/></label></details>
    </FormDialog>}
  </details>;
}

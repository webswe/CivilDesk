import { useState } from 'react';
import { Check, Pencil, Plus } from 'lucide-react';
import { habitStats, type HabitStats } from '../domain/personal';
import type { Habit, HabitInput, PersonalData } from '../services/personal';
import { FormDialog, WeekdayPicker, type PersonalOps, type Run } from './shared';
import { habitSummary, personalCount, shortDate, weekdayLabel } from './format';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { displayNumber } from '../i18n/format';

const draftFor = (habit?: Habit, stats?: HabitStats): HabitInput => habit
  ? { id: habit.id, name: habit.name, description: habit.description, frequency: stats?.schedule?.frequency ?? 'daily', targetCount: stats?.schedule?.targetCount ?? 1, preferredDays: stats?.schedule?.preferredDays ?? [], startDate: null }
  : { id: crypto.randomUUID(), name: '', description: '', frequency: 'daily', targetCount: 1, preferredDays: [], startDate: null };

export function HabitsView({ data, today, ops, run, onCheckin }: { data: PersonalData; today: string; ops: PersonalOps; run: Run; onCheckin: () => void }) {
  const { locale, t } = useLanguage();
  const [draft, setDraft] = useState<HabitInput | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<DisplayError>('');
  const [notice, setNotice] = useState<DisplayError>('');
  const editing = draft ? data.habits.some(h => h.id === draft.id) : false;
  const patch = (v: Partial<HabitInput>) => setDraft(d => d ? { ...d, ...v } : d);
  const active = data.habits.filter(h => h.status === 'active'); const others = data.habits.filter(h => h.status !== 'active');
  async function toggle(habit: Habit, date: string, done: boolean) {
    const message = await run(() => ops.setHabitCheckin(habit.id, date, done, today));
    setNotice(message ?? ''); if (!message && done && date === today) onCheckin();
  }
  async function changeStatus(habit: Habit, status: Habit['status']) {
    setNotice(await run(() => ops.setHabitStatus(habit.id, status)) ?? '');
  }
  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) { setError(t('habit.validationName')); return; }
    if (draft.frequency === 'weekly' && (!Number.isInteger(draft.targetCount) || draft.targetCount < 1 || draft.targetCount > 7)) { setError(t('habit.validationCount')); return; }
    const input: HabitInput = { ...draft, targetCount: draft.frequency === 'daily' ? 1 : draft.targetCount, preferredDays: draft.frequency === 'weekly' ? draft.preferredDays : [] };
    const message = await run(() => ops.saveHabit(input, today));
    if (message) setError(message); else { setDraft(null); setError(''); }
  }
  const row = (habit: Habit) => {
    const stats = habitStats(habit, data.habitSchedules, data.habitCheckins, today); const isOpen = open === habit.id; const live = habit.status === 'active';
    return <li key={habit.id} className="habit-item">
      <div className="goal-row">
        <button className={'task-check' + (stats.doneToday ? ' checked' : '')} role="checkbox" aria-checked={stats.doneToday} disabled={!live} aria-label={t(stats.doneToday ? 'habit.undoToday' : 'habit.check', { name: habit.name })}
          onClick={() => void toggle(habit, today, !stats.doneToday)}>{stats.doneToday && <Check size={15}/>}</button>
        <span className="goal-name"><button className="context-link goal-title" aria-expanded={isOpen} aria-label={t(isOpen ? 'common.hideDetails' : 'common.showDetails', { name: habit.name })} onClick={() => setOpen(isOpen ? null : habit.id)}>{habit.name}</button>
          <small>{habitSummary(stats, locale, t)}{live ? '' : ' · ' + t(habit.status === 'paused' ? 'common.paused' : 'common.archived')}</small></span>
        <button className="icon-button" aria-label={t('common.edit', { name: habit.name })} onClick={() => { setError(''); setDraft(draftFor(habit, stats)); }}><Pencil size={15}/></button>
      </div>
      {isOpen && <div className="goal-detail" aria-label={t('common.details', { name: habit.name })}>
        {habit.description && <p className="quiet-note">{habit.description}</p>}
        <p className="quiet-note">{t('habit.total', { count: personalCount(stats.completed, locale, t, 'habit.oneCheck', 'habit.manyChecks') })} · {t('habit.bestStreak', { count: personalCount(stats.bestStreak, locale, t, stats.unit === 'day' ? 'habit.oneDay' : 'habit.oneWeek', stats.unit === 'day' ? 'habit.manyDays' : 'habit.manyWeeks') })}{stats.adherence ? ' · ' + t(stats.adherence.unit === 'days' ? stats.adherence.met === 1 ? 'habit.adherenceOneDay' : 'habit.adherenceDays' : stats.adherence.met === 1 ? 'habit.adherenceOneWeek' : 'habit.adherenceWeeks', { done: displayNumber(stats.adherence.met, locale), total: displayNumber(stats.adherence.of, locale) }) : ''}</p>
        <div className="habit-days" role="group" aria-label={t('habit.recent', { name: habit.name })}>{stats.recent.map(d => <button key={d.date} className={'habit-day' + (d.done ? ' done' : '')} disabled={!live || d.beforeStart} role="checkbox" aria-checked={d.done} title={shortDate(d.date, locale)} aria-label={t(d.done ? 'habit.undoOn' : 'habit.markOn', { name: habit.name, date: shortDate(d.date, locale) })} onClick={() => void toggle(habit, d.date, !d.done)}><span aria-hidden="true">{new Date(d.date + 'T12:00:00').getDate()}</span></button>)}</div>
        <div className="button-row">
          {habit.status === 'active' && <button className="soft-button" onClick={() => void changeStatus(habit, 'paused')}>{t('common.pause')}</button>}
          {habit.status === 'paused' && <button className="soft-button" onClick={() => void changeStatus(habit, 'active')}>{t('common.resume')}</button>}
          {habit.status !== 'archived' && <button className="soft-button" onClick={() => void changeStatus(habit, 'archived')}>{t('common.archive')}</button>}
          {habit.status === 'archived' && <button className="soft-button" onClick={() => void changeStatus(habit, 'active')}>{t('common.restore')}</button>}
        </div>
        <p className="time-zone-note">{t('habit.pauseHelp')}</p>
      </div>}
    </li>;
  };
  return <div className="personal-view">
    <div className="study-actions"><button className="primary-button" onClick={() => { setError(''); setDraft(draftFor()); }}><Plus size={14}/> {t('habit.new')}</button></div>
    {notice && <p role="alert" className="form-error"><LocalizedError error={notice}/></p>}
    {data.habits.length === 0 ? <div className="empty-state"><h2>{t('habit.none')}</h2><p>{t('habit.emptyHelp')}</p></div>
      : <section className="school-section" aria-labelledby="habits-heading"><h2 id="habits-heading">{t('personal.habits')}</h2>
        {active.length ? <ul className="goal-list" aria-label={t('personal.habits')}>{active.map(row)}</ul> : <p className="quiet-note">{t('habit.noActive')}</p>}
        {others.length > 0 && <details className="more-options school-more"><summary>{t('habit.other', { count: displayNumber(others.length, locale) })}</summary><ul className="goal-list" aria-label={t('habit.otherList')}>{others.map(row)}</ul></details>}
      </section>}
    {draft && <FormDialog title={t(editing ? 'habit.edit' : 'habit.new')} submitLabel={t('habit.save')} error={error} onClose={() => { setDraft(null); setError(''); }} onSubmit={() => void save()}>
      <label>{t('common.name')}<input autoFocus required maxLength={120} value={draft.name} onChange={e => patch({ name: e.target.value })}/></label>
      <div className="form-grid">
        <label>{t('habit.howOften')}<select value={draft.frequency} onChange={e => patch({ frequency: e.target.value as 'daily' | 'weekly', targetCount: e.target.value === 'daily' ? 1 : Math.max(2, draft.targetCount) })}><option value="daily">{t('goal.daily')}</option><option value="weekly">{t('habit.fewDays')}</option></select></label>
        {draft.frequency === 'weekly' && <label>{t('habit.daysPerWeek')}<input type="number" min={1} max={7} required value={draft.targetCount} onChange={e => patch({ targetCount: Number(e.target.value) })}/></label>}
        {!editing && <label>{t('habit.started')}<input type="date" required max={today} value={draft.startDate ?? today} onChange={e => patch({ startDate: e.target.value })}/></label>}
      </div>
      {draft.frequency === 'weekly' && <WeekdayPicker legend={t('habit.preferredDays')} value={draft.preferredDays} onChange={preferredDays => patch({ preferredDays })}/>}
      {editing && <p className="time-zone-note">{t('habit.scheduleChange')}</p>}
      {draft.frequency === 'weekly' && draft.preferredDays.length > 0 && <p className="time-zone-note">{t('habit.preferredHelp', { count: displayNumber(draft.targetCount, locale), days: draft.preferredDays.map(d => weekdayLabel(d, locale, 'long')).join(', ') })}</p>}
      <details className="more-options" open={Boolean(draft.description)}><summary>{t('common.notes')}</summary><label>{t('common.description')}<textarea rows={3} maxLength={2000} value={draft.description} onChange={e => patch({ description: e.target.value })}/></label></details>
    </FormDialog>}
  </div>;
}

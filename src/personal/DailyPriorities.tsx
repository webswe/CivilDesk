import { useState } from 'react';
import { ArrowDown, ArrowUp, Play, Plus, X } from 'lucide-react';
import { carryOver, prioritiesFor } from '../domain/personal';
import { formatDue } from '../domain/format';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { displayNumber } from '../i18n/format';
import { MAX_PRIORITIES, type PersonalData } from '../services/personal';
import type { Task } from '../services/workspace';
import type { PersonalOps, Run } from './shared';

/**
 * Today's priorities: a short, ordered plan. It is only a view over existing tasks: choosing, reordering or
 * removing a priority never edits the task, its due date or its completion.
 */
export function DailyPriorities({ tasks, personal, today, ops, run, complete, startFocus, openTask, newTask, label }: {
  tasks: Task[]; personal: PersonalData; today: string; ops: PersonalOps; run: Run; complete: (id: string, value: boolean) => Promise<void>; startFocus: (taskId: string) => void; openTask?: (taskId: string) => void; /** Opens the new-task dialog; offered when there is no task to choose from. */ newTask?: () => void; label?: string;
}) {
  const { locale, t } = useLanguage();
  const heading = label ?? t('priority.title');
  const [message, setMessage] = useState<DisplayError>('');
  const list = prioritiesFor(today, personal.priorities, tasks);
  const ids = list.map(t => t.id);
  const carry = carryOver(today, personal.priorities, tasks);
  const rank = (t: Task) => (t.dueDate ? (t.dueDate < today ? 0 : t.dueDate === today ? 1 : 2) : 3);
  const choices = tasks.filter(t => !t.completedAtMs && !ids.includes(t.id)).sort((a, b) => rank(a) - rank(b) || (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.title.localeCompare(b.title)).slice(0, 60);
  const noTasks = list.length === 0 && choices.length === 0;
  const full = list.length >= MAX_PRIORITIES;
  const save = async (next: string[]) => setMessage(await run(() => ops.setDailyPriorities(today, next, today)) ?? '');
  const move = (i: number, by: number) => { const next = [...ids]; const [id] = next.splice(i, 1); next.splice(i + by, 0, id!); void save(next); };
  return <section className="priorities" aria-labelledby="priorities-heading">
    <h2 id="priorities-heading">{heading}</h2>
    {list.length ? <ul className="day-list" aria-label={t('priority.list')}>{list.map((task, i) => { const due = task.dueDate ? formatDue(task.dueDate, task.dueTime, undefined, locale) : null;
      return <li key={task.id} className="day-row">
        <button className="task-check" aria-label={t(task.completedAtMs ? 'priority.reopen' : 'priority.complete', { name: task.title })} onClick={() => void complete(task.id, !task.completedAtMs)}>{task.completedAtMs ? '✓' : null}</button>
        <span className={'day-row-text' + (task.completedAtMs ? ' task-done' : '')}><strong>{openTask ? <button className="day-item-link" onClick={() => openTask(task.id)}>{task.title}</button> : task.title}</strong><small>{due ? due.text : t('day.noDueDate')}{task.priority === 'high' ? ' · ' + t('day.highPriority') : ''}</small></span>
        {!task.completedAtMs && <button className="soft-button" aria-label={t('priority.focus', { name: task.title })} onClick={() => startFocus(task.id)}><Play size={13}/> {t('priority.focusButton')}</button>}
        <button className="icon-button" aria-label={t('priority.moveUp', { name: task.title })} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15}/></button>
        <button className="icon-button" aria-label={t('priority.moveDown', { name: task.title })} disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15}/></button>
        <button className="icon-button" aria-label={t('priority.remove', { name: task.title })} title={t('priority.removeHint')} onClick={() => void save(ids.filter(x => x !== task.id))}><X size={15}/></button>
      </li>; })}</ul>
      : <p className="quiet-note">{t('priority.none')} {noTasks ? t('priority.noTasks') : t('priority.pick', { count: displayNumber(MAX_PRIORITIES, locale) })}</p>}
    {noTasks ? <div className="priority-add">{newTask && <button className="soft-button" onClick={newTask}><Plus size={14}/> {t('priority.addTask')}</button>}</div> : <div className="priority-add">
      <label className="sr-only" htmlFor="priority-add">{t('priority.add')}</label>
      <select id="priority-add" aria-label={t('priority.add')} value="" disabled={full || choices.length === 0} onChange={e => { if (e.target.value) void save([...ids, e.target.value]); }}>
        <option value="">{full ? t('priority.full', { count: displayNumber(MAX_PRIORITIES, locale) }) : choices.length ? t('priority.add') + '…' : t('priority.nothingLeft')}</option>
        {choices.map(task => <option key={task.id} value={task.id}>{task.title + ' · ' + (task.dueDate ? formatDue(task.dueDate, null, undefined, locale).text : t('day.noDueDate'))}</option>)}
      </select>
    </div>}
    {carry.length > 0 && <p className="quiet-note carry-over">{t('priority.carry')} {carry.map((task, i) => <span key={task.id}>{i > 0 && ', '}<button className="context-link" aria-label={t('priority.carryAction', { name: task.title })} disabled={full} onClick={() => void save([...ids, task.id])}>{task.title}</button></span>)}</p>}
    {message && <p role="alert" className="form-error"><LocalizedError error={message}/></p>}
    {list.length > 0 && <p className="time-zone-note">{t('priority.help')}</p>}
  </section>;
}

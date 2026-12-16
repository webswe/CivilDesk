import { useState } from 'react';
import type { Task } from '../services/workspace';
import type { Goal, PersonalData } from '../services/personal';
import { habitStats } from '../domain/personal';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import type { PersonalOps, Run } from './shared';

const shortId = (id: string) => id.slice(0, 8);
export function GoalObjectives({ goal, data, tasks, today, ops, run }: { goal: Goal; data: PersonalData; tasks: Task[]; today: string; ops: PersonalOps; run: Run }) {
  const { t } = useLanguage();
  const [target, setTarget] = useState('');
  const [error, setError] = useState<DisplayError>('');
  const linked = data.objectives.filter(link => link.goalId === goal.id);
  const candidates = [
    ...tasks.filter(task => !linked.some(link => link.taskId === task.id)).map(task => ({ value: `task:${task.id}`, label: `${t('day.task')} · ${task.title} · ${shortId(task.id)}` })),
    ...data.habits.filter(habit => habit.status !== 'archived' && !linked.some(link => link.habitId === habit.id)).map(habit => ({ value: `habit:${habit.id}`, label: `${t('day.habit')} · ${habit.name} · ${shortId(habit.id)}` })),
  ];
  const add = async () => {
    if (!target) return;
    const isTask = target.startsWith('task:'); const id = target.slice(isTask ? 5 : 6);
    const message = await run(() => ops.linkGoalObjective(crypto.randomUUID(), goal.id, isTask ? id : null, isTask ? null : id));
    setError(message ?? ''); if (!message) setTarget('');
  };
  return <section className="goal-objectives" aria-label={t('objective.forGoal', { name: goal.title })}>
    <h3>{t('objective.title')}</h3><p className="quiet-note">{t('objective.help')}</p>
    {error && <p role="alert" className="form-error"><LocalizedError error={error}/></p>}
    {!linked.length ? <p className="quiet-note">{t('objective.none')}</p> : <ul className="course-list">{linked.map(link => {
      const task = link.taskId ? tasks.find(item => item.id === link.taskId) : null;
      const habit = link.habitId ? data.habits.find(item => item.id === link.habitId) : null;
      const status = task ? task.completedAtMs ? t('objective.completed') : t('objective.open') : habit ? habitStats(habit, data.habitSchedules, data.habitCheckins, today).doneToday ? t('day.doneToday') : t('objective.notChecked') : t('objective.unavailable');
      return <li key={link.id} className="course-row"><span className="course-row-text"><strong>{task?.title ?? habit?.name ?? t('objective.unavailable')}</strong><small>{link.taskId ? t('day.task') : t('day.habit')} · {shortId(link.taskId ?? link.habitId ?? link.id)} · {status}</small></span><button className="soft-button" aria-label={t('objective.unlinkLabel', { name: task?.title ?? habit?.name ?? shortId(link.id) })} onClick={() => void run(() => ops.unlinkGoalObjective(link.id)).then(message => setError(message ?? ''))}>{t('objective.unlink')}</button></li>;
    })}</ul>}
    <div className="connection-add"><label>{t('objective.linkLabel')}<select value={target} onChange={event => setTarget(event.target.value)}><option value="">{t('objective.choose')}</option>{candidates.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><button className="soft-button" disabled={!target} onClick={() => void add()}>{t('objective.link')}</button></div>
  </section>;
}

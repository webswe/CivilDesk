import { useState } from 'react';
import type { Task } from '../services/workspace';
import type { Goal, PersonalData } from '../services/personal';
import { habitStats } from '../domain/personal';
import type { PersonalOps, Run } from './shared';

const shortId = (id: string) => id.slice(0, 8);
export function GoalObjectives({ goal, data, tasks, today, ops, run }: { goal: Goal; data: PersonalData; tasks: Task[]; today: string; ops: PersonalOps; run: Run }) {
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const linked = data.objectives.filter(link => link.goalId === goal.id);
  const candidates = [
    ...tasks.filter(task => !linked.some(link => link.taskId === task.id)).map(task => ({ value: `task:${task.id}`, label: `Task · ${task.title} · ${shortId(task.id)}` })),
    ...data.habits.filter(habit => habit.status !== 'archived' && !linked.some(link => link.habitId === habit.id)).map(habit => ({ value: `habit:${habit.id}`, label: `Habit · ${habit.name} · ${shortId(habit.id)}` })),
  ];
  const add = async () => {
    if (!target) return;
    const isTask = target.startsWith('task:'); const id = target.slice(isTask ? 5 : 6);
    const message = await run(() => ops.linkGoalObjective(crypto.randomUUID(), goal.id, isTask ? id : null, isTask ? null : id));
    setError(message ?? ''); if (!message) setTarget('');
  };
  return <section className="goal-objectives" aria-label={'Objectives for ' + goal.title}>
    <h3>Daily objectives</h3><p className="quiet-note">Link existing tasks or habits. Completing them does not add numeric goal progress; use Log progress when you want to record a measurement.</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!linked.length ? <p className="quiet-note">No objectives linked yet.</p> : <ul className="course-list">{linked.map(link => {
      const task = link.taskId ? tasks.find(item => item.id === link.taskId) : null;
      const habit = link.habitId ? data.habits.find(item => item.id === link.habitId) : null;
      const status = task ? task.completedAtMs ? 'Completed' : 'Open' : habit ? habitStats(habit, data.habitSchedules, data.habitCheckins, today).doneToday ? 'Done today' : 'Not checked in today' : 'Record unavailable';
      return <li key={link.id} className="course-row"><span className="course-row-text"><strong>{task?.title ?? habit?.name ?? 'Record unavailable'}</strong><small>{link.taskId ? 'Task' : 'Habit'} · {shortId(link.taskId ?? link.habitId ?? link.id)} · {status}</small></span><button className="soft-button" aria-label={'Unlink objective ' + link.id} onClick={() => void run(() => ops.unlinkGoalObjective(link.id)).then(message => setError(message ?? ''))}>Unlink</button></li>;
    })}</ul>}
    <div className="connection-add"><label>Link an existing task or habit<select value={target} onChange={event => setTarget(event.target.value)}><option value="">Choose an objective</option>{candidates.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><button className="soft-button" disabled={!target} onClick={() => void add()}>Link objective</button></div>
  </section>;
}

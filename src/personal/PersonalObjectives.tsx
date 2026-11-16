import { useState } from 'react';
import { objectivesForToday } from '../domain/personal';
import type { PersonalData } from '../services/personal';
import type { Task } from '../services/workspace';
import type { PersonalOps, PersonalTab, Run } from './shared';

export function PersonalObjectives({ personal, tasks, today, excludedTaskIds, ops, run, complete, openPersonal }: {
  personal: PersonalData; tasks: Task[]; today: string; excludedTaskIds: Set<string>;
  ops: PersonalOps; run: Run; complete: (id: string, done: boolean) => Promise<void>; openPersonal: (tab: PersonalTab) => void;
}) {
  const [error, setError] = useState('');
  const rows = objectivesForToday(personal, tasks, today).filter(item => item.kind === 'habit' || !excludedTaskIds.has(item.targetId));
  if (!personal.goals.some(g => g.status === 'active')) return null;
  return <section className="personal-objectives" aria-labelledby="personal-objectives-heading">
    <div className="button-row"><h2 id="personal-objectives-heading">Personal objectives</h2><button className="text-link" onClick={() => openPersonal('goals')}>Manage goals</button></div>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!rows.length ? <p className="quiet-note">No separate objectives to act on today. Linked tasks already in Today's priorities or tasks appear there.</p> : <ul className="day-list" aria-label="Personal objectives for today">{rows.map(item => <li key={item.link.id} className="day-row">
      <button className={'task-check' + (item.done ? ' checked' : '')} role="checkbox" aria-checked={item.done} aria-label={(item.done ? 'Undo ' : 'Complete ') + item.title + ' for ' + item.goal.title}
        onClick={() => { if (item.kind === 'task') void complete(item.targetId, !item.done); else void run(() => ops.setHabitCheckin(item.targetId, today, !item.done, today)).then(message => setError(message ?? '')); }}/>
      <span className="day-row-text"><strong>{item.title}</strong><small>{item.goal.title} · {item.kind === 'task' ? 'Task' : 'Habit'} · {item.done ? 'Done today' : 'To do'}</small></span>
    </li>)}</ul>}
  </section>;
}

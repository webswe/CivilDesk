import { useState } from 'react';
import { useLanguage } from '../i18n/LanguageProvider';
import { LocalizedError } from '../i18n/LocalizedError';
import type { DisplayError } from '../i18n/appError';
import { objectivesForToday } from '../domain/personal';
import type { PersonalData } from '../services/personal';
import type { Task } from '../services/workspace';
import type { PersonalOps, PersonalTab, Run } from './shared';

export function PersonalObjectives({ personal, tasks, today, excludedTaskIds, ops, run, complete, openPersonal }: {
  personal: PersonalData; tasks: Task[]; today: string; excludedTaskIds: Set<string>;
  ops: PersonalOps; run: Run; complete: (id: string, done: boolean) => Promise<void>; openPersonal: (tab: PersonalTab) => void;
}) {
  const [error, setError] = useState<DisplayError>('');
  const { t } = useLanguage();
  const rows = objectivesForToday(personal, tasks, today).filter(item => item.kind === 'habit' || !excludedTaskIds.has(item.targetId));
  if (!personal.goals.some(g => g.status === 'active')) return null;
  return <section className="personal-objectives" aria-labelledby="personal-objectives-heading">
    <div className="button-row"><h2 id="personal-objectives-heading">{t('day.personalObjectives')}</h2><button className="text-link" onClick={() => openPersonal('goals')}>{t('day.openGoals')}</button></div>
    {error && <p role="alert" className="form-error"><LocalizedError error={error}/></p>}
    {!rows.length ? <p className="quiet-note">{t('day.noObjectives')}</p> : <ul className="day-list" aria-label={t('day.personalObjectivesList')}>{rows.map(item => <li key={item.link.id} className="day-row">
      <button className={'task-check' + (item.done ? ' checked' : '')} role="checkbox" aria-checked={item.done} aria-label={`${item.done ? t('day.undo') : t('day.complete')} ${item.title} ${t('day.for')} ${item.goal.title}`}
        onClick={() => { if (item.kind === 'task') void complete(item.targetId, !item.done); else void run(() => ops.setHabitCheckin(item.targetId, today, !item.done, today)).then(message => setError(message ?? '')); }}/>
      <span className="day-row-text"><strong>{item.title}</strong><small>{item.goal.title} · {item.kind === 'task' ? t('day.task') : t('day.habit')} · {item.done ? t('day.doneToday') : t('day.todo')}</small></span>
    </li>)}</ul>}
  </section>;
}

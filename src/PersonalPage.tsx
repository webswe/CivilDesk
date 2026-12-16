import { Star } from 'lucide-react';
import { TasksPage, type TaskScope } from './ProductivityPages';
import type { Task, TaskInput, WorkspaceData } from './services/workspace';
import type { PersonalData } from './services/personal';
import { objectiveWeek, objectivesForToday, occurrenceRuleByTask, prioritiesFor, weeklyReview } from './domain/personal';
import { TodayHabits } from './personal/TodayHabits';
import { GoalsView } from './personal/GoalsView';
import { HabitsView } from './personal/HabitsView';
import { RoutinesView } from './personal/RoutinesView';
import { WeekView } from './personal/WeekView';
import { DailyPriorities } from './personal/DailyPriorities';
import { RecurringSection } from './personal/RecurringSection';
import type { PersonalOps, PersonalTab, Run } from './personal/shared';
import { personalCount, recurrenceSchedule } from './personal/format';
import { useLanguage } from './i18n/LanguageProvider';
import { displayNumber } from './i18n/format';
import type { TranslationKey } from './i18n/catalog';

const tabLabels: Record<PersonalTab, TranslationKey> = { overview: 'personal.overview', goals: 'personal.goals', habits: 'personal.habits', routines: 'personal.routines', week: 'personal.week' };
const blurbs: Record<Exclude<PersonalTab, 'overview'>, TranslationKey> = {
  goals: 'personal.goalsBlurb', habits: 'personal.habitsBlurb', routines: 'personal.routinesBlurb', week: 'personal.weekBlurb',
};

export interface PersonalPageProps {
  data: WorkspaceData; personal: PersonalData; today: string; tab: PersonalTab; onTab: (tab: PersonalTab) => void;
  ops: PersonalOps; run: Run;
  startWithNew: boolean; onScope: (scope: TaskScope) => void;
  save: (task: TaskInput) => Promise<boolean>; remove: (id: string) => Promise<void>; complete: (id: string, value: boolean) => Promise<void>;
  startFocus: (taskId: string) => void;
  /** A quiet Pip reaction (no XP) after finishing a routine or checking in a habit. */
  onProgress: () => void;
}

export function PersonalPage(p: PersonalPageProps) {
  const { locale, t } = useLanguage();
  const { data, personal, today, tab, onTab, ops, run } = p;
  const tabs = <div className="segmented personal-views" role="group" aria-label={t('personal.view')}>{(Object.keys(tabLabels) as PersonalTab[]).map(item => <button key={item} className={tab === item ? 'active' : ''} aria-pressed={tab === item} onClick={() => onTab(item)}>{t(tabLabels[item])}</button>)}</div>;
  if (tab !== 'overview') {
    return <div className="page-panel wide-panel"><div className="page-head"><div><h1>{t('personal.title')}</h1><p>{t(blurbs[tab])}</p></div></div>{tabs}
      {tab === 'goals' && <GoalsView data={personal} today={today} ops={ops} run={run} tasks={data.tasks}/>}
      {tab === 'habits' && <HabitsView data={personal} today={today} ops={ops} run={run} onCheckin={p.onProgress}/>}
      {tab === 'routines' && <RoutinesView data={personal} today={today} ops={ops} run={run} onDone={p.onProgress}/>}
      {tab === 'week' && <WeekView personal={personal} tasks={data.tasks} today={today}/>}
    </div>;
  }
  const ruleByTask = occurrenceRuleByTask(personal.occurrences, personal.rules);
  const planned = new Set(prioritiesFor(today, personal.priorities, data.tasks).map(t => t.id));
  const togglePriority = (t: Task) => { const ids = prioritiesFor(today, personal.priorities, data.tasks).map(x => x.id); void run(() => ops.setDailyPriorities(today, planned.has(t.id) ? ids.filter(x => x !== t.id) : [...ids, t.id], today)); };
  return <TasksPage data={data} scope="personal" startWithNew={p.startWithNew} onScope={p.onScope} save={p.save} remove={p.remove} complete={p.complete} extras={{
    tabs,
    listHeading: t('personal.listTasks'),
    areaSwitcherInList: true,
    above: ({ newTask }) => <Overview {...p} newTask={newTask}/>,
    rowExtra: task => { const rule = ruleByTask.get(task.id); return <>
      {rule && <span className="tag" title={recurrenceSchedule(rule, locale, t)}>{t('personal.repeats')}</span>}
      {!task.completedAtMs && <button className={'icon-button priority-toggle' + (planned.has(task.id) ? ' on' : '')} aria-label={t('personal.priorityLabel', { name: task.title })} aria-pressed={planned.has(task.id)} title={t(planned.has(task.id) ? 'personal.removePriority' : 'personal.makePriority')} onClick={() => togglePriority(task)}><Star size={16} fill={planned.has(task.id) ? 'currentColor' : 'none'}/></button>}
      {rule && !task.completedAtMs && <button className="soft-button" aria-label={t('personal.skipTask', { name: task.title })} title={t('personal.skipHint')} onClick={() => void run(() => ops.skipOccurrence(task.id))}>{t('personal.skip')}</button>}
    </>; },
  }}/>;
}

function Overview({ data, personal, today, ops, run, onTab, complete, startFocus, onProgress, newTask }: PersonalPageProps & { newTask: () => void }) {
  const { locale, t } = useLanguage();
  const week = weeklyReview(today, personal, data.tasks, today);
  const habitsDone = week.habits.reduce((n, h) => n + h.done, 0); const habitsExpected = week.habits.reduce((n, h) => n + h.expected, 0);
  const activeGoals = personal.goals.filter(g => g.status === 'active').length;
  const dailyObjectives = objectivesForToday(personal, data.tasks, today);
  const linkedWeek = objectiveWeek(personal, data.tasks, today);
  return <div className="personal-overview">
    <DailyPriorities tasks={data.tasks} personal={personal} today={today} ops={ops} run={run} complete={complete} startFocus={startFocus} newTask={newTask}/>
    <TodayHabits personal={personal} today={today} ops={ops} run={run} onProgress={onProgress} openPersonal={onTab} headingId="ov-habits-heading"/>
    {activeGoals > 0 && <p className="quiet-note overview-summary" aria-label={t('personal.development')}>{personalCount(activeGoals, locale, t, 'personal.oneActiveGoal', 'personal.manyActiveGoals')} · {t('personal.objectivesDone', { done: displayNumber(dailyObjectives.filter(item => item.done).length, locale), total: displayNumber(dailyObjectives.length, locale) })} · {t('personal.actionsWeek', { count: displayNumber(linkedWeek.completed, locale) })}. <button className="text-link inline-link" onClick={() => onTab('goals')}>{t('personal.reviewGoals')}</button></p>}
    <p className="quiet-note overview-summary" aria-label={t('personal.progressWeek')}>{t('personal.weekSummary', { count: personalCount(week.tasksCompleted, locale, t, 'personal.oneTask', 'personal.manyTasks') })}
      {habitsExpected > 0 ? ' · ' + t('personal.habitSummary', { done: displayNumber(habitsDone, locale), total: displayNumber(habitsExpected, locale) }) : ''}{week.routines.completed ? ' · ' + t('personal.routineSummary', { count: personalCount(week.routines.completed, locale, t, 'personal.oneRoutine', 'personal.manyRoutines') }) : ''}{activeGoals ? ' · ' + personalCount(activeGoals, locale, t, 'personal.oneActiveGoal', 'personal.manyActiveGoals') : ''}. <button className="text-link inline-link" onClick={() => onTab('week')}>{t('personal.weeklyReview')}</button></p>
    <RecurringSection personal={personal} tasks={data.tasks} today={today} ops={ops} run={run}/>
  </div>;
}

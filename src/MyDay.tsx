import { ChevronRight, Play, Plus } from 'lucide-react';
import { buildAgenda, type AgendaItem } from './domain/agenda';
import { useState } from 'react';
import { useLanguage } from './i18n/LanguageProvider';
import { displayNumber, displayTime } from './i18n/format';
import { formatDue, relativeDay } from './domain/format';
import { taskArea } from './domain/areas';
import type { Task, WorkspaceData } from './services/workspace';
import type { ChallengeData } from './services/challenges';
import type { ProjectsData } from './services/projects';
import type { AcademicData } from './services/academic';
import type { StudyBlock, StudyData } from './services/study';
import { agendaStudy, blockState, timeRange } from './domain/study';
import { Play as PlayIcon } from 'lucide-react';
import { courseworkItems, itemFor } from './domain/academic';
import { academicContext } from './i18n/academicFormat';
import { studyTimeRange } from './i18n/studyFormat';
import type { PersonalData } from './services/personal';
import { prioritiesFor } from './domain/personal';
import { DailyPriorities } from './personal/DailyPriorities';
import { TodayHabits } from './personal/TodayHabits';
import { PersonalObjectives } from './personal/PersonalObjectives';
import type { PersonalOps, PersonalTab, Run } from './personal/shared';

function greeting(now: Date): string { const h = now.getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

interface Props {
  personal: PersonalData; personalOps: PersonalOps; run: Run; openPersonal: (tab: PersonalTab) => void; onProgress: () => void;
  name: string; academic: AcademicData; study: StudyData; openStudyBlock: (blockId: string) => void; startBlock: (block: StudyBlock) => void; openCoursework: (taskId: string) => void; data: WorkspaceData; projects: ProjectsData; challenges: ChallengeData;
  complete: (id: string, value: boolean) => Promise<void>;
  goTo: (page: string) => void; openItem: (item: Pick<AgendaItem, 'kind' | 'recordId'> & Partial<Pick<AgendaItem,'date'>>) => boolean; newTask: () => void; startFocus: (taskId: string | null) => void;
}
export function MyDay({ personal, personalOps, run, openPersonal, onProgress, name, academic, study, openStudyBlock, startBlock, openCoursework, data, projects, challenges, complete, goTo, openItem, newTask, startFocus }: Props) {
  const { locale, t } = useLanguage();
  const [navigationFailed, setNavigationFailed] = useState(false);
  const open = (item: Pick<AgendaItem, 'kind' | 'recordId'> & Partial<Pick<AgendaItem,'date'>>) => setNavigationFailed(!openItem(item));
  const now = new Date();
  const coursework = courseworkItems(data.tasks, academic);
  const areaText = (task: Task) => academicContext(itemFor(coursework, task.id), t) || t(({ school: 'task.schoolArea', personal: 'task.personalArea', engineering: 'task.engineeringArea' } as const)[taskArea(task.category, Boolean(task.projectId))]);
  const blockRange = (block: StudyBlock) => locale === 'en-US' ? timeRange(block) : studyTimeRange({ ...block, isNew: false }, locale, t);
  const agenda = buildAgenda(data, projects, challenges, now);
  const dueNow: Task[] = [...agenda.overdue, ...agenda.todayTasks];
  // Tasks already shown under "Today's priorities" are not listed twice. A priority never changes when a task is due.
  const planned = new Set(prioritiesFor(agenda.today, personal.priorities, data.tasks).map(t => t.id));
  const alreadyListed = new Set([...dueNow.map(t => t.id), ...planned, ...(agenda.next ? [agenda.next.id] : [])]);
  const objectiveHabits = new Set(personal.objectives.filter(link => link.habitId && personal.goals.some(goal => goal.id === link.goalId && goal.status === 'active')).map(link => link.habitId!));
  const unplanned = dueNow.filter(t => !planned.has(t.id));
  const remaining = dueNow.length;
  const total = remaining + agenda.doneToday;
  const dayStudy = agendaStudy(study, now);
  const courseCode = (id: string) => academic.courses.find(c => c.id === id)?.code ?? '';
  const nothingToday = !agenda.schedule.length && !remaining && !dayStudy.today.length;
  const row = (task: Task) => { const due = task.dueDate ? formatDue(task.dueDate, task.dueTime, now, locale) : null; return <li key={task.id} className="day-row">
    <button className="task-check" aria-label={t('day.completeTask', { name: task.title })} onClick={() => void complete(task.id, true)}/>
    <span className="day-row-text"><strong><button className="day-item-link" onClick={() => open({kind:'task',recordId:task.id})}>{task.title}</button></strong><small>{[itemFor(coursework, task.id) ? <button key="course" className="context-link" aria-label={t('day.openCourse', { name: task.title, course: itemFor(coursework, task.id)!.course.code })} onClick={() => openCoursework(task.id)}>{areaText(task)}</button> : areaText(task), due && (due.overdue ? due.text : task.dueTime ? t('day.atTime', { time: displayTime(task.dueTime, locale) }) : ''), task.priority === 'high' ? t('day.highPriority') : ''].filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x])}</small></span>
    {due?.overdue && <span className="tag overdue">{t('day.overdue')}</span>}
  </li>; };
  return <div className="myday">
    <header className="day-head">
      <div><h1>{locale === 'fr-FR' ? t(now.getHours() < 5 ? 'day.stillUp' : now.getHours() < 12 ? 'day.goodMorning' : now.getHours() < 18 ? 'day.goodAfternoon' : 'day.goodEvening') : greeting(now)}, {name.split(' ')[0]}</h1><p>{now.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
      <button className="soft-button" onClick={newTask}><Plus size={15}/> {t('day.newTask')}</button>
    </header>
    <section className="next-up" aria-label={t('day.focusNext')}>
      <div><span className="label">{t('day.nextUp')}</span><strong>{agenda.next ? <button className="day-item-link" onClick={() => open({kind:'task',recordId:agenda.next!.id})}>{agenda.next.title}</button> : t('day.nothingQueued')}</strong><small>{agenda.next ? [agenda.next.dueDate ? formatDue(agenda.next.dueDate, agenda.next.dueTime, now, locale).text : t('day.noDueDate'), areaText(agenda.next)].join(' · ') : t('day.nextHint')}</small></div>
      <button className="primary-button" onClick={() => startFocus(agenda.next?.id ?? null)}><Play size={15}/> {t('day.startFocus')}</button>
    </section>
    {navigationFailed && <p role="status" className="quiet-note">{t('day.unavailable')}</p>}
    <div className="day-grid">
      <section aria-labelledby="today-heading">
        <h2 id="today-heading">{t('day.today')}</h2>
        {nothingToday ? <p className="quiet-note">{t(total > 0 ? 'day.emptyDone' : 'day.emptyOpen')}</p>
          : <>{agenda.schedule.length > 0 && <ul className="day-list" aria-label={t('day.schedule')}>{agenda.schedule.map(e => <li key={e.key} className="day-row event"><span className="day-time">{e.time ? displayTime(e.time, locale) : t('day.allDay')}</span><span className="day-row-text"><strong><button className="day-item-link" onClick={() => open(e)}>{e.title}</button></strong>{e.time && <small>{e.note}</small>}</span></li>)}</ul>}
            {unplanned.length > 0 && <ul className="day-list" aria-label={t('day.tasksToday')}>{unplanned.map(row)}</ul>}
            {dayStudy.today.length > 0 && <ul className="day-list" aria-label={t('day.studyToday')}>{dayStudy.today.map(b => { const missed = blockState(b, study.sessions, now) === 'missed'; const label = b.title || t('day.studySession');
              return <li key={b.id} className="day-row study"><span className="day-time">{displayTime(b.startTime, locale)}</span><span className="day-row-text"><strong>{label}</strong><small><button className="context-link" aria-label={t('day.studyBlock', { name: label })} onClick={() => openStudyBlock(b.id)}>{t('day.study') + ' · ' + courseCode(b.courseId)}</button>{' · ' + blockRange(b) + (missed ? ' · ' + t('day.earlierToday') : '')}</small></span>
                <button className="soft-button" aria-label={t('day.startStudying', { name: label })} onClick={() => startBlock(b)}><PlayIcon size={13}/> {t('day.start')}</button></li>; })}</ul>}</>}
        <DailyPriorities tasks={data.tasks} personal={personal} today={agenda.today} ops={personalOps} run={run} complete={complete} startFocus={id => startFocus(id)} openTask={id => open({kind:'task',recordId:id})} newTask={newTask} label={t('priority.title')}/>
        <PersonalObjectives personal={personal} tasks={data.tasks} today={agenda.today} excludedTaskIds={alreadyListed} ops={personalOps} run={run} complete={complete} openPersonal={openPersonal}/>
        {total > 0 && <div className="day-progress" aria-label={t('day.progress')}><progress max={total} value={agenda.doneToday} aria-label={t('day.tasksCompleted')}/><span>{t('day.doneCount', { done: displayNumber(agenda.doneToday, locale), total: displayNumber(total, locale) })}{agenda.focusMinutesToday > 0 ? ' · ' + t('day.focusMinutes', { count: displayNumber(agenda.focusMinutesToday, locale) }) : ''}</span></div>}
        {total === 0 && agenda.focusMinutesToday > 0 && <p className="quiet-note">{t('day.focusMinutesToday', { count: displayNumber(agenda.focusMinutesToday, locale) })}</p>}
        <button className="text-link" onClick={() => goTo('Tasks')}>{t('day.allTasks')} <ChevronRight size={13}/></button>
      </section>
      <aside>
        <section aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading">{t('day.comingUp')}</h2>
          {(agenda.upcoming.length || dayStudy.coming.length) ? <ul className="day-list" aria-label={t('day.comingUp')}>{[...agenda.upcoming.map(u => ({ ...u, study: false as const, sort: u.date + ' ' + (u.time ?? '') })), ...dayStudy.coming.map(b => ({ key: 's' + b.id, kind: 'study' as const, title: b.title || t('day.study') + ' · ' + courseCode(b.courseId), date: b.startDate, time: b.startTime, note: blockRange(b), taskId: undefined, study: true as const, sort: b.startDate + ' ' + b.startTime }))].sort((a, b) => a.sort.localeCompare(b.sort)).slice(0, 6).map(u => u.study ? <li key={u.key} className="day-row study"><span className="day-time">{relativeDay(u.date, now, locale)}</span><span className="day-row-text"><strong><button className="day-item-link" onClick={() => openStudyBlock(u.key.slice(1))}>{u.title}</button></strong><small>{t('day.study') + ' · ' + u.note}</small></span></li> : <li key={u.key} className="day-row"><span className="day-time">{relativeDay(u.date, now, locale)}</span><span className="day-row-text"><strong><button className="day-item-link" onClick={() => open(u)}>{u.title}</button></strong>{(u.kind === 'challenge' || u.kind === 'milestone') ? <small>{u.note}</small> : (u.taskId && itemFor(coursework, u.taskId)) || u.time ? <small>{[u.taskId ? academicContext(itemFor(coursework, u.taskId), t) : '', u.time && displayTime(u.time, locale)].filter(Boolean).join(' · ')}</small> : null}</span></li>)}</ul>
            : <p className="quiet-note">{t('day.nothingNextWeek')}</p>}
          <button className="text-link" onClick={() => goTo('Calendar')}>{t('day.openCalendar')} <ChevronRight size={13}/></button>
        </section>
        <TodayHabits personal={personal} today={agenda.today} ops={personalOps} run={run} onProgress={onProgress} openPersonal={openPersonal} headingId="habits-heading" excludedHabitIds={objectiveHabits}/>
        {agenda.activeChallenge && <section aria-labelledby="eng-heading">
          <h2 id="eng-heading">{t('day.inProgress')}</h2>
          <button className="inline-card" onClick={() => open({kind:'challenge',recordId:agenda.activeChallenge!.id})}><span><strong>{agenda.activeChallenge.title}</strong><small>{t('day.challengeChecks', { done: displayNumber(agenda.activeChallenge.checks, locale), total: displayNumber(agenda.activeChallenge.total, locale) })}{agenda.activeChallenge.checks >= agenda.activeChallenge.total ? ' · ' + t('day.readyToMark') : ''}</small></span><ChevronRight size={16}/></button>
        </section>}
      </aside>
    </div>
  </div>;
}

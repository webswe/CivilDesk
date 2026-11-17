import { useMemo, useState, type ReactNode } from 'react';
import { Archive, CalendarPlus, ChevronLeft, ChevronRight, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Modal } from './components/Modal';
import { ClassesWorkspace } from './ClassesWorkspace';
import { AssignmentCalendar } from './AssignmentCalendar';
import type { CalendarAssignment } from './domain/assignmentCalendar';
import { BlockDialog, GoalDialog, StudyView } from './StudyPanel';
import { assessmentStudy, editBlockDraft, newBlockDraft, type BlockDraft, goalProgress, upcomingBlocks, weekStartOf, weekTotals } from './domain/study';
import type { StudyBlock, StudyBlockInput, StudyData, StudyGoal } from './services/study';
import { TasksPage, type TaskScope } from './ProductivityPages';
import { taskDraft } from './domain/drafts';
import { activeSemester, academicTaskIds, attention, courseworkFor, courseworkItems, coursesIn, deadlineState, progress, validateSemesterDates, type CourseworkItem } from './domain/academic';
import { addDays } from './domain/agenda';
import { formatDue, relativeDay } from './domain/format';
import { localDate } from './domain/scheduling';
import { workTypeOrder, type AcademicData, type Course, type CourseInput, type CourseworkInput, type Semester, type SemesterInput, type WorkType } from './services/academic';
import type { Task, TaskInput, WorkspaceData } from './services/workspace';
import { useLanguage } from './i18n/LanguageProvider';
import { LocalizedError } from './i18n/LocalizedError';
import type { DisplayError } from './i18n/appError';
import { displayNumber, displayTime } from './i18n/format';
import { studyDate, studyDuration, studyTimeRange } from './i18n/studyFormat';
import { academicContext } from './i18n/academicFormat';

/** Where to land in School when another page opens an item: a course/coursework row, or a study block. */
export interface SchoolFocus { courseId: string | null; taskId: string | null; blockId?: string | null; view?: 'study' }
export interface StudyContext { courseId?: string | null; taskId?: string | null; blockId?: string | null }
/** Runs a save and resolves to an error message (or null) so dialogs can show it next to the form. */
export type RunAcademic = (operation: () => Promise<void>) => Promise<DisplayError | null>;
interface Operations {
  saveSemester: (s: SemesterInput) => Promise<void>; setActive: (id: string | null) => Promise<void>; archiveSemester: (id: string, archived: boolean) => Promise<void>;
  saveCourse: (c: CourseInput) => Promise<void>; archiveCourse: (id: string, archived: boolean) => Promise<void>; saveCoursework: (c: CourseworkInput) => Promise<void>;
  saveBlock: (b: StudyBlockInput) => Promise<void>; cancelBlock: (id: string, cancelled: boolean) => Promise<void>; saveGoal: (g: StudyGoal) => Promise<void>;
}
interface Props {
  data: WorkspaceData; academic: AcademicData; study: StudyData; focus: SchoolFocus | null; startWithNew: boolean; ops: Operations; run: RunAcademic;
  onScope: (scope: TaskScope) => void; save: (task: TaskInput) => Promise<boolean>; remove: (id: string) => Promise<void>;
  complete: (id: string, value: boolean) => Promise<void>; startFocus: (taskId: string) => void; startStudy: (context: StudyContext) => void;
}
type Tab = 'upcoming' | 'assignments' | 'exams' | 'done';
const tabs = [{ id: 'upcoming', label: 'school.open' }, { id: 'assignments', label: 'school.assignments' }, { id: 'exams', label: 'school.quizzesExams' }, { id: 'done', label: 'school.completed' }] as const;
const palette = ['#c58d9b', '#a98bd0', '#7aa7d2', '#74b8a2', '#cdb078', '#cf8b7a'];
const HORIZON_DAYS = 14;

const blankSemester = (hasActive: boolean): SemesterInput => ({ id: crypto.randomUUID(), name: '', institution: '', startDate: '', endDate: '', makeActive: !hasActive });
const semesterDraft = (s: Semester): SemesterInput => ({ id: s.id, name: s.name, institution: s.institution, startDate: s.startDate, endDate: s.endDate, makeActive: false });
const blankCourse = (semesterId: string): CourseInput => ({ id: crypto.randomUUID(), semesterId, code: '', name: '', instructor: '', description: '', meetingSchedule: '', location: '', color: palette[0]! });
const courseDraft = (c: Course): CourseInput => ({ id: c.id, semesterId: c.semesterId, code: c.code, name: c.name, instructor: c.instructor, description: c.description, meetingSchedule: c.meetingSchedule, location: c.location, color: c.color });

export function SchoolPage({ data, academic, study, focus, startWithNew, ops, run, onScope, save, remove, complete, startFocus, startStudy }: Props) {
  const { locale, t } = useLanguage();
  const now = new Date();
  const today = localDate(now);
  const items = useMemo(() => courseworkItems(data.tasks, academic), [data.tasks, academic]);
  const linkedIds = useMemo(() => academicTaskIds(data.tasks, academic), [data.tasks, academic]);
  const focusCourse = focus ? academic.courses.find(c => c.id === focus.courseId) : undefined;
  const [semesterId, setSemesterId] = useState<string | null>(focusCourse?.semesterId ?? null);
  const [courseId, setCourseId] = useState<string | null>(focusCourse?.id ?? null);
  const [tab, setTab] = useState<Tab>(() => { const t = focus && data.tasks.find(x => x.id === focus.taskId); return t?.completedAtMs ? 'done' : 'upcoming'; });
  const [semDraft, setSemDraft] = useState<SemesterInput | null>(null);
  const [courseForm, setCourseForm] = useState<CourseInput | null>(null);
  const [work, setWork] = useState<(CourseworkInput & { isNew: boolean }) | null>(null);
  const [formError, setFormError] = useState<DisplayError>('');
  const [actionError, setActionError] = useState<DisplayError>('');
  const [view, setView] = useState<'overview' | 'classes' | 'calendar' | 'study'>(focus?.view ?? 'overview');
  const [calendarCourse, setCalendarCourse] = useState<string | null>(null);
  const [calendarVisited, setCalendarVisited] = useState(false);
  const [requestedClass, setRequestedClass] = useState<string | null>(null);
  const [blockDraft, setBlockDraft] = useState<BlockDraft | null>(null);
  const [originTaskId, setOriginTaskId] = useState<string | null>(null);
  const [goalCourse, setGoalCourse] = useState<Course | null>(null);

  const semester = academic.semesters.find(s => s.id === semesterId) ?? activeSemester(academic) ?? academic.semesters.find(s => !s.archived) ?? academic.semesters[0] ?? null;
  const courses = semester ? coursesIn(academic, semester.id) : [];
  const archivedCourses = semester ? coursesIn(academic, semester.id, true).filter(c => c.archived) : [];
  const course = courseId ? academic.courses.find(c => c.id === courseId) ?? null : null;
  const semesterItems = semester ? items.filter(i => i.course.semesterId === semester.id) : [];
  const attentionItems = (() => { const a = attention(semesterItems.filter(i => !i.course.archived), today, localDate(addDays(now, HORIZON_DAYS))); return [...a.overdue, ...a.today, ...a.upcoming]; })();
  const stats = progress(semesterItems);
  const undated = semesterItems.filter(i => !i.task.completedAtMs && !i.task.dueDate).length;
  const hasActive = academic.semesters.some(s => s.active);
  const readOnly = semester?.archived ?? false;
  const duration = (minutes: number) => studyDuration(minutes, locale, t);
  const range = (block: StudyBlock) => studyTimeRange({ ...block, isNew: false }, locale, t);
  const workLabel = (type: WorkType) => t(({ assignment: 'school.assignment', quiz: 'school.quiz', exam: 'school.exam', general: 'school.generalWork' } as const)[type]);

  const close = () => { setSemDraft(null); setCourseForm(null); setWork(null); setBlockDraft(null); setGoalCourse(null); setFormError(''); };
  const week = weekStartOf(now);
  function openBlock(courseId?: string, taskId: string | null = null, block?: StudyBlock) {
    const target = courseId ?? block?.courseId ?? course?.id ?? courses[0]?.id; if (!target) return;
    setFormError(''); setBlockDraft(block ? editBlockDraft(block) : newBlockDraft(target, taskId, now));
  }
  function planLocalAssignment(item: CalendarAssignment) {
    if (item.source !== 'local' || !item.taskId) return;
    const linked = items.find(x => x.task.id === item.taskId && x.course.id === item.courseKey.slice('local:'.length) && x.link.workType === 'assignment');
    if (!linked || linked.course.archived || academic.semesters.find(s => s.id === linked.course.semesterId)?.archived) return;
    setSemesterId(linked.course.semesterId);
    setCourseId(linked.course.id);
    setOriginTaskId(linked.task.id);
    setView('study');
    setFormError('');
    setBlockDraft({ ...newBlockDraft(linked.course.id, linked.task.id, now), title: linked.task.title.slice(0, 120), startDate: '', startTime: '' });
  }
  const blockCourses = academic.courses.filter(c => (semester && c.semesterId === semester.id && !c.archived) || c.id === blockDraft?.courseId);
  const originItem = originTaskId ? items.find(i => i.task.id === originTaskId && i.link.workType === 'assignment') : undefined;
  const blockSourceContext = originItem && blockDraft?.taskId === originItem.task.id
    ? `${t('school.localAssignment')} · ${originItem.course.code} · ${originItem.course.name} · ${originItem.task.dueDate ? t('school.dueContext', { date: studyDate(originItem.task.dueDate, locale) }) + (originItem.task.dueTime ? ' ' + t('school.atTime', { time: displayTime(originItem.task.dueTime, locale) }) : '') : t('school.noDueContext')}`
    : undefined;
  const semesterStudy = { blocks: study.blocks.filter(b => courses.some(c => c.id === b.courseId)), sessions: study.sessions.filter(s => courses.some(c => c.id === s.courseId)) };
  const nextBlock = upcomingBlocks(semesterStudy, now)[0];
  const weekDone = weekTotals(semesterStudy.sessions, week);
  async function submit(operation: () => Promise<void>) { const message = await run(operation); if (message) setFormError(message); else close(); }
  function openNewWork(forCourse?: Course, task?: Task) {
    const target = forCourse ?? course ?? courses[0]; if (!target) return;
    setFormError(''); setWork({ task: task ? taskDraft(task) : taskDraft(undefined, 'school'), courseId: target.id, workType: 'assignment', referenceNotes: '', isNew: true });
  }
  function openEditWork(item: CourseworkItem) { setFormError(''); setWork({ task: taskDraft(item.task), courseId: item.course.id, workType: item.link.workType, referenceNotes: item.link.referenceNotes, isNew: false }); }
  const patchWork = (p: Partial<TaskInput>) => setWork(w => w ? { ...w, task: { ...w.task, ...p } } : w);

  const dueText = (task: Task) => task.dueDate ? formatDue(task.dueDate, task.dueTime, now, locale) : null;
  const plainDue = (task: Task) => task.dueDate ? relativeDay(task.dueDate, now, locale) + (task.dueTime ? ' ' + t('school.atTime', { time: displayTime(task.dueTime, locale) }) : '') : '';
  function row(item: CourseworkItem, opts: { showCourse: boolean; lead?: boolean }) {
    const task = item.task; const due = dueText(task); const state = deadlineState(task, today);
    const assessment = (item.link.workType === 'exam' || item.link.workType === 'quiz') && !task.completedAtMs;
    const prep = assessment ? assessmentStudy(task.id, study, now) : null;
    const prepText = prep && (prep.completedMinutes || prep.plannedMinutes) ? [prep.completedMinutes ? t('school.assessmentStudied', { duration: duration(prep.completedMinutes) }) : '', prep.plannedMinutes ? t('school.assessmentPlanned', { duration: duration(prep.plannedMinutes) }) : ''].filter(Boolean).join(', ') : '';
    return <li key={task.id} className={'course-row' + (focus?.taskId === task.id ? ' highlight' : '') + (task.completedAtMs ? ' task-done' : '')} aria-current={focus?.taskId === task.id ? 'true' : undefined}>
      <button className="task-check" aria-label={t(task.completedAtMs ? 'task.reopen' : 'task.complete', { name: task.title })} onClick={() => void complete(task.id, !task.completedAtMs)}>{task.completedAtMs ? '✓' : null}</button>
      <span className="course-row-text"><strong>{task.title}</strong>
        <small>{[opts.showCourse ? academicContext(item, t) : item.link.workType === 'general' ? '' : workLabel(item.link.workType), due ? (state === 'completed' ? plainDue(task) : due.text) : t('school.noDueDate'), task.priority === 'high' ? t('school.highPriority') : '', task.subtasks.length ? t(task.subtasks.length === 1 ? 'school.stepsOne' : 'school.stepsMany', { done: displayNumber(task.subtasks.filter(s => s.done).length, locale), total: displayNumber(task.subtasks.length, locale) }) : '', prepText].filter(Boolean).join(' · ')}</small>
        {task.description && focus?.taskId === task.id && <small className="course-row-note">{task.description}</small>}
      </span>
      {state === 'overdue' && <span className="tag overdue">{t('school.overdue')}</span>}{state === 'today' && <span className="tag">{t('school.today')}</span>}{opts.lead && <span className="tag">{t('school.next')}</span>}
      {assessment && !item.course.archived && <button className="icon-button" aria-label={t('school.planFor', { name: task.title })} title={t('school.planStudy')} onClick={() => openBlock(item.course.id, task.id)}><CalendarPlus size={15}/></button>}
      {!task.completedAtMs && <button className="icon-button" aria-label={t('school.focusFor', { name: task.title })} title={t('school.startFocus')} onClick={() => startFocus(task.id)}><Play size={15}/></button>}
      <button className="icon-button" aria-label={t('school.editTask', { name: task.title })} onClick={() => openEditWork(item)}><Pencil size={15}/></button>
    </li>;
  }

  const semesterBar = <div className="semester-bar">
    {semester ? <>
      <label className="semester-select"><span className="sr-only">{t('school.semester')}</span><select aria-label={t('school.semester')} value={semester.id} onChange={e => { setSemesterId(e.target.value); setCourseId(null); }}>
        {academic.semesters.filter(s => !s.archived).map(s => <option key={s.id} value={s.id}>{s.name}{s.active ? t('school.activeSuffix') : ''}</option>)}
        {academic.semesters.some(s => s.archived) && <optgroup label={t('school.archived')}>{academic.semesters.filter(s => s.archived).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
      </select></label>
      {semester.active ? <span className="tag active-tag">{t('school.activeSemester')}</span> : !semester.archived && <button className="soft-button" onClick={() => void run(() => ops.setActive(semester.id)).then(error => setActionError(error ?? ''))}>{t('school.makeActive')}</button>}
      {semester.archived && <span className="tag">{t('school.archived')}</span>}
      <button className="icon-button" aria-label={t('school.editSemester')} title={t('school.editSemester')} onClick={() => { setFormError(''); setSemDraft(semesterDraft(semester)); }}><Pencil size={15}/></button>
      <button className="icon-button" aria-label={t(semester.archived ? 'school.restoreSemester' : 'school.archiveSemester')} title={t(semester.archived ? 'school.restoreSemester' : 'school.archiveSemester')} onClick={() => { if (semester.archived || window.confirm(t('school.archiveSemesterConfirm', { name: semester.name }))) void run(() => ops.archiveSemester(semester.id, !semester.archived)).then(error => setActionError(error ?? '')); }}>{semester.archived ? <RotateCcw size={15}/> : <Archive size={15}/>}</button>
    </> : null}
    <span className="bar-spacer"/>
    <button className="soft-button" onClick={() => { setFormError(''); setSemDraft(blankSemester(hasActive)); }}><Plus size={14}/> {t('school.newSemester')}</button>
    {semester && !readOnly && <button className="soft-button" onClick={() => { setFormError(''); setCourseForm(blankCourse(semester.id)); }}><Plus size={14}/> {t('school.addCourse')}</button>}
    {semester && !readOnly && <button className="primary-button" disabled={!courses.length} title={courses.length ? undefined : t('school.addCourseFirst')} onClick={() => openNewWork()}><Plus size={14}/> {t('school.addCoursework')}</button>}
  </div>;

  const viewTabs = <div className="segmented school-views" role="group" aria-label={t('school.view')}>{(semester ? ['overview', 'classes', 'calendar', 'study'] as const : ['overview', 'classes', 'calendar'] as const).map(v => <button key={v} className={view === v ? 'active' : ''} aria-pressed={view === v} onClick={() => { setView(v); if (v === 'calendar') setCalendarVisited(true); if (v === 'overview') setCourseId(null); }}>{t(({ overview: 'school.overview', classes: 'school.classes', calendar: 'school.assignmentCalendar', study: 'school.study' } as const)[v])}</button>)}</div>;
  let body: ReactNode;
  if (view === 'classes' || view === 'calendar') {
    body = null;
  } else if (!semester) {
    body = <div className="empty-state"><h2>{t('school.noSemesters')}</h2><p>{t('school.noSemestersHelp')}</p><button className="primary-button" onClick={() => { setFormError(''); setSemDraft(blankSemester(hasActive)); }}>{t('school.firstSemester')}</button></div>;
  } else if (view === 'study') {
    body = <>{originItem && <button className="text-link" onClick={() => { setCalendarVisited(true); setView('calendar'); }}><ChevronLeft size={14}/> {t('school.backAssignment')}</button>}<StudyView study={study} academic={academic} courses={courses} tasks={data.tasks} now={now} highlightBlock={focus?.blockId ?? null} schedule={() => openBlock()} editBlock={b => openBlock(undefined, null, b)} startBlock={b => startStudy({ blockId: b.id, courseId: b.courseId, taskId: b.taskId })} startFocus={() => startStudy({})} setCancelled={(id, cancelled) => run(() => ops.cancelBlock(id, cancelled))} editGoal={c => { setFormError(''); setGoalCourse(c); }}/></>;
  } else if (course) {
    const all = courseworkFor(items, course.id);
    const shown = all.filter(i => tab === 'done' ? i.task.completedAtMs : !i.task.completedAtMs && (tab === 'upcoming' || (tab === 'assignments' ? i.link.workType === 'assignment' || i.link.workType === 'general' : i.link.workType === 'quiz' || i.link.workType === 'exam')));
    const counts: Record<Tab, number> = { upcoming: all.filter(i => !i.task.completedAtMs).length, assignments: all.filter(i => !i.task.completedAtMs && (i.link.workType === 'assignment' || i.link.workType === 'general')).length, exams: all.filter(i => !i.task.completedAtMs && (i.link.workType === 'quiz' || i.link.workType === 'exam')).length, done: all.filter(i => i.task.completedAtMs).length };
    const details = [course.instructor, course.location, course.meetingSchedule].filter(Boolean);
    body = <section className="course-detail" aria-label={course.code + ' ' + course.name}>
      <button className="text-link" onClick={() => setCourseId(null)}><ChevronLeft size={14}/> {t('school.allCourses')}</button>
      <div className="course-head"><span className="course-swatch" style={{ background: course.color || '#6b5360' }} aria-hidden="true"/><div><h2>{course.code}{course.archived && <span className="tag"> {t('school.archived')}</span>}</h2><p>{course.name}</p>{details.length > 0 && <small>{details.join(' · ')}</small>}</div>
        <div className="button-row"><button className="icon-button" aria-label={t('school.editCourse')} title={t('school.editCourse')} onClick={() => { setFormError(''); setCourseForm(courseDraft(course)); }}><Pencil size={15}/></button>
          <button className="icon-button" aria-label={t(course.archived ? 'school.restoreCourse' : 'school.archiveCourse')} title={t(course.archived ? 'school.restoreCourse' : 'school.archiveCourse')} onClick={() => { if (course.archived || window.confirm(t('school.archiveCourseConfirm', { code: course.code }))) void run(() => ops.archiveCourse(course.id, !course.archived)); }}>{course.archived ? <RotateCcw size={15}/> : <Archive size={15}/>}</button></div></div>
      {course.description && <p className="course-description">{course.description}</p>}
      {(() => {
        const mine = { blocks: study.blocks.filter(b => b.courseId === course.id), sessions: study.sessions.filter(x => x.courseId === course.id) };
        const next = upcomingBlocks(mine, now)[0]; const gp = goalProgress(study, course.id, week); const done = weekTotals(mine.sessions, week);
        const text = (gp?.goal.weeklyMinutes ? t('study.studiedOfGoal', { done: duration(done.minutes), goal: duration(gp.goal.weeklyMinutes) }) : t('study.studiedThisWeek', { duration: duration(done.minutes) })) + (gp?.minutesMet ? ' · ' + t('study.goalMet') : '') + (next ? ' · ' + t('study.nextBlock', { date: relativeDay(next.startDate, now, locale), time: range(next) }) : '');
        return <div className="course-study" aria-label={t('study.forCourse')}><span>{text}</span>{!course.archived && <><button className="soft-button" onClick={() => openBlock(course.id)}><CalendarPlus size={14}/> {t('study.schedule')}</button><button className="soft-button" onClick={() => startStudy({ courseId: course.id })}><Play size={14}/> {t('school.startFocus')}</button></>}</div>;
      })()}
      <div className="segmented" role="group" aria-label={t('school.filter')}>{tabs.map(x => <button key={x.id} className={tab === x.id ? 'active' : ''} aria-pressed={tab === x.id} onClick={() => setTab(x.id)}>{t(x.label)}<span>{displayNumber(counts[x.id], locale)}</span></button>)}</div>
      {shown.length ? <ul className="course-list" aria-label={t('school.coursework')}>{shown.map(i => row(i, { showCourse: false }))}</ul>
        : <div className="empty-state"><h2>{t(all.length === 0 ? 'school.noCoursework' : tab === 'done' ? 'school.noneCompleted' : 'school.noneOpen')}</h2><p>{t(all.length === 0 ? 'school.noCourseworkHelp' : tab === 'done' ? 'school.noneCompletedHelp' : 'school.noneOpenHelp')}</p>{all.length === 0 && !course.archived && <button className="primary-button" onClick={() => openNewWork(course)}>{t('school.addCoursework')}</button>}</div>}
    </section>;
  } else {
    body = <>
      <section aria-labelledby="attention-heading" className="school-section">
        <h2 id="attention-heading">{t('school.needsAttention')}</h2>
        {!courses.length ? null : attentionItems.length ? <ul className="course-list" aria-label={t('school.upcomingCoursework')}>{attentionItems.map((i, n) => row(i, { showCourse: true, lead: n === 0 }))}</ul>
          : <p className="quiet-note">{t(semesterItems.length ? 'school.nothingDue' : 'school.noCourseworkAttention')}</p>}
      </section>
      {courses.length > 0 && (nextBlock || weekDone.sessions > 0) && <p className="quiet-note study-glance" aria-label={t('study.forCourse')}>{[nextBlock ? t('study.nextStudy', { date: relativeDay(nextBlock.startDate, now, locale), time: range(nextBlock), code: academic.courses.find(c => c.id === nextBlock.courseId)?.code ?? '' }) : '', weekDone.sessions ? t('study.studiedThisWeek', { duration: duration(weekDone.minutes) }) : ''].filter(Boolean).join(' · ')} <button className="text-link" onClick={() => setView('study')}>{t('study.open')}</button></p>}
      <section aria-labelledby="courses-heading" className="school-section">
        <div className="classes-overview-link"><h2 id="courses-heading">{t('school.courses')}</h2><button className="text-link" onClick={() => setView('classes')}>{t('school.exploreClasses')} <ChevronRight size={14}/></button><button className="text-link" onClick={() => { setCalendarVisited(true); setView('calendar'); }}>{t('school.assignmentCalendar')} <ChevronRight size={14}/></button></div>
        {courses.length ? <div className="course-grid">{courses.map(c => { const mine = courseworkFor(items, c.id); const open = mine.filter(i => !i.task.completedAtMs); const nextDue = open.find(i => i.task.dueDate);
          return <button key={c.id} className="course-card" onClick={() => { setCourseId(c.id); setTab('upcoming'); }}><span className="course-swatch" style={{ background: c.color || '#6b5360' }} aria-hidden="true"/><span><strong>{c.code}</strong><span className="course-name">{c.name}</span><small>{t(open.length === 1 ? 'school.openCountOne' : 'school.openCountMany', { count: displayNumber(open.length, locale) })}{nextDue ? ' · ' + t('school.nextDue', { date: plainDue(nextDue.task) }) : ''}</small></span><ChevronRight size={15}/></button>; })}</div>
          : <div className="empty-state"><h2>{t('school.noCoursesIn', { name: semester.name })}</h2><p>{t(readOnly ? 'school.archivedSemesterHelp' : 'school.addClassesHelp')}</p>{!readOnly && <button className="primary-button" onClick={() => { setFormError(''); setCourseForm(blankCourse(semester.id)); }}>{t('school.addCourseArticle')}</button>}</div>}
        {stats.total > 0 && <div className="day-progress" aria-label={t('school.semesterProgress')}><progress max={stats.total} value={stats.done} aria-label={t('school.completedProgress')}/><span>{t(stats.total === 1 ? 'school.progressOne' : 'school.progressMany', { done: displayNumber(stats.done, locale), total: displayNumber(stats.total, locale) })}{undated ? ' · ' + t(undated === 1 ? 'school.undatedOne' : 'school.undatedMany', { count: displayNumber(undated, locale) }) : ''}</span></div>}
      </section>
      {(semesterItems.some(i => i.task.completedAtMs) || archivedCourses.length > 0) && <details className="more-options school-more">
        <summary>{t('school.completedArchived')}</summary>
        {archivedCourses.length > 0 && <><h3>{t('school.archivedCourses')}</h3><ul className="course-list">{archivedCourses.map(c => <li key={c.id} className="course-row"><span className="course-row-text"><strong>{c.code}</strong><small>{c.name}</small></span><button className="soft-button" onClick={() => { setCourseId(c.id); setTab('upcoming'); }}>{t('school.open')}</button><button className="soft-button" onClick={() => void run(() => ops.archiveCourse(c.id, false))}>{t('school.restore')}</button></li>)}</ul></>}
        {semesterItems.some(i => i.task.completedAtMs) && <><h3>{t('school.completedCoursework')}</h3><ul className="course-list" aria-label={t('school.completedCoursework')}>{semesterItems.filter(i => i.task.completedAtMs).sort((a, b) => (b.task.completedAtMs ?? 0) - (a.task.completedAtMs ?? 0)).map(i => row(i, { showCourse: true }))}</ul></>}
      </details>}
    </>;
  }

  const above = <div className="school-workspace">
    {semesterBar}{actionError && <p role="alert" className="form-error"><LocalizedError error={actionError}/></p>}{viewTabs}<ClassesWorkspace active={view === 'classes'} localCourses={academic.courses.filter(c => !c.archived)} requestedCourse={requestedClass} onOpenCalendar={key => { setCalendarCourse(key); setCalendarVisited(true); setView('calendar'); }} onOpenLocal={id => { setCourseId(id); setSemesterId(academic.courses.find(c => c.id === id)?.semesterId ?? null); setView('overview'); }}/>{calendarVisited && <AssignmentCalendar active={view === 'calendar'} data={data} academic={academic} requestedCourse={calendarCourse} onPlanLocal={planLocalAssignment} onOpenCourse={key => { if (key.startsWith('local:')) { const id = key.slice(6); setCourseId(id); setSemesterId(academic.courses.find(c => c.id === id)?.semesterId ?? null); setView('overview'); } else { setRequestedClass(key.slice(10)); setView('classes'); } }} onOpenLocalAssignment={id => { const linked = items.find(i => i.task.id === id); if (linked) { setCourseId(linked.course.id); setSemesterId(linked.course.semesterId); setTab('assignments'); setView('overview'); } }}/>} {body}
    <BlockDialog draft={blockDraft} setDraft={setBlockDraft} courses={blockCourses} academic={academic} tasks={data.tasks} sourceContext={blockSourceContext} error={formError} onClose={close} onSave={d => { const { isNew, ...input } = d; void isNew; void submit(() => ops.saveBlock(input)); }}/>
    <GoalDialog key={goalCourse?.id ?? 'none'} course={goalCourse} goal={goalCourse ? study.goals.filter(g => g.courseId === goalCourse.id && g.effectiveWeek <= week).sort((a, b) => b.effectiveWeek.localeCompare(a.effectiveWeek))[0] ?? null : null} week={week} error={formError} onClose={close} onSave={g => void submit(() => ops.saveGoal(g))}/>
    <Modal open={Boolean(semDraft)} title={t(semDraft && academic.semesters.some(s => s.id === semDraft.id) ? 'school.editSemesterTitle' : 'school.newSemester')} onClose={close}>{semDraft && (() => {
      const dateError = semDraft.startDate && semDraft.endDate ? validateSemesterDates(semDraft.startDate, semDraft.endDate) : '';
      const editing = academic.semesters.find(s => s.id === semDraft.id);
      return <form onSubmit={e => { e.preventDefault(); if (validateSemesterDates(semDraft.startDate, semDraft.endDate)) return; void submit(() => ops.saveSemester(semDraft)); }}>
        <h2>{t(editing ? 'school.editSemesterTitle' : 'school.newSemester')}</h2>
        <label>{t('school.name')}<input autoFocus required maxLength={80} placeholder={t('school.semesterExample')} value={semDraft.name} onChange={e => setSemDraft({ ...semDraft, name: e.target.value })}/></label>
        <label>{t('school.institution')}<input maxLength={120} value={semDraft.institution} onChange={e => setSemDraft({ ...semDraft, institution: e.target.value })}/></label>
        <div className="form-grid"><label>{t('school.startDate')}<input type="date" required value={semDraft.startDate} onChange={e => setSemDraft({ ...semDraft, startDate: e.target.value })}/></label><label>{t('school.endDate')}<input type="date" required value={semDraft.endDate} onChange={e => setSemDraft({ ...semDraft, endDate: e.target.value })}/></label></div>
        {dateError && <p role="alert" className="form-error">{t('school.datesOrder')}</p>}
        {!editing?.active && !editing?.archived && <label className="check-row">{t('school.makeActiveCheckbox')}<input type="checkbox" checked={semDraft.makeActive} onChange={e => setSemDraft({ ...semDraft, makeActive: e.target.checked })}/></label>}
        {formError && <p role="alert" className="form-error"><LocalizedError error={formError}/></p>}
        <div className="dialog-actions"><button type="button" className="soft-button" onClick={close}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('school.saveSemester')}</button></div>
      </form>; })()}</Modal>
    <Modal open={Boolean(courseForm)} title={t(courseForm && academic.courses.some(c => c.id === courseForm.id) ? 'school.editCourse' : 'school.newCourse')} onClose={close}>{courseForm && <form onSubmit={e => { e.preventDefault(); void submit(() => ops.saveCourse(courseForm)); }}>
      <h2>{t(academic.courses.some(c => c.id === courseForm.id) ? 'school.editCourse' : 'school.newCourse')}</h2>
      <div className="form-grid"><label>{t('school.courseCode')}<input autoFocus required maxLength={30} placeholder="CSE 1321" value={courseForm.code} onChange={e => setCourseForm({ ...courseForm, code: e.target.value })}/></label>
        <label>{t('school.semester')}<select value={courseForm.semesterId} onChange={e => setCourseForm({ ...courseForm, semesterId: e.target.value })}>{academic.semesters.filter(s => !s.archived || s.id === courseForm.semesterId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
      <label>{t('school.courseName')}<input required maxLength={120} placeholder={t('school.courseName')} value={courseForm.name} onChange={e => setCourseForm({ ...courseForm, name: e.target.value })}/></label>
      <div className="form-grid"><label>{t('school.instructor')}<input maxLength={120} value={courseForm.instructor} onChange={e => setCourseForm({ ...courseForm, instructor: e.target.value })}/></label><label>{t('school.location')}<input maxLength={120} value={courseForm.location} onChange={e => setCourseForm({ ...courseForm, location: e.target.value })}/></label></div>
      <label>{t('school.meetingSchedule')}<input maxLength={200} placeholder={t('school.meetingExample')} value={courseForm.meetingSchedule} onChange={e => setCourseForm({ ...courseForm, meetingSchedule: e.target.value })}/></label>
      <p className="time-zone-note">{t('school.scheduleNote')}</p>
      <label>{t('school.description')}<textarea rows={2} maxLength={5000} value={courseForm.description} onChange={e => setCourseForm({ ...courseForm, description: e.target.value })}/></label>
      <fieldset className="swatches"><legend>{t('school.color')}</legend>{palette.map(color => <label key={color} className="swatch"><input type="radio" name="course-color" checked={courseForm.color === color} onChange={() => setCourseForm({ ...courseForm, color })}/><span style={{ background: color }} title={color}/><span className="sr-only">{color}</span></label>)}</fieldset>
      {formError && <p role="alert" className="form-error"><LocalizedError error={formError}/></p>}
      <div className="dialog-actions"><button type="button" className="soft-button" onClick={close}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('school.saveCourse')}</button></div>
    </form>}</Modal>
    <Modal open={Boolean(work)} title={t(work?.isNew ? 'school.newWork' : 'school.editWork')} onClose={close}>{work && <form onSubmit={e => { e.preventDefault(); void submit(() => ops.saveCoursework({ task: work.task, courseId: work.courseId, workType: work.workType, referenceNotes: work.referenceNotes })); }}>
      <h2>{t(work.isNew ? 'school.newWork' : 'school.editWork')}</h2>
      <label>{t('school.title')}<input autoFocus required maxLength={200} value={work.task.title} onChange={e => patchWork({ title: e.target.value })}/></label>
      <div className="form-grid">
        <label>{t('school.type')}<select value={work.workType} onChange={e => setWork({ ...work, workType: e.target.value as WorkType })}>{workTypeOrder.map(type => <option key={type} value={type}>{workLabel(type)}</option>)}</select></label>
        <label>{t('school.courseCode')}<select value={work.courseId} onChange={e => setWork({ ...work, courseId: e.target.value })}>{academic.courses.filter(c => (!c.archived && !(academic.semesters.find(s => s.id === c.semesterId)?.archived)) || c.id === work.courseId).sort((a, b) => a.code.localeCompare(b.code)).map(c => <option key={c.id} value={c.id}>{c.code} · {academic.semesters.find(s => s.id === c.semesterId)?.name}</option>)}</select></label>
        <label>{t('school.dueDate')}<input type="date" value={work.task.dueDate || ''} onChange={e => patchWork({ dueDate: e.target.value || null, dueTime: e.target.value ? work.task.dueTime : null })}/></label>
        <label>{t('school.dueTime')}<input type="time" disabled={!work.task.dueDate} value={work.task.dueTime || ''} onChange={e => patchWork({ dueTime: e.target.value || null })}/></label>
        <label>{t('school.priority')}<select value={work.task.priority} onChange={e => patchWork({ priority: e.target.value as TaskInput['priority'] })}><option value="low">{t('school.low')}</option><option value="normal">{t('school.normal')}</option><option value="high">{t('school.high')}</option></select></label>
        {work.task.dueDate && <label>{t('school.reminder')}<select value={work.task.reminderOffsetMinutes ?? ''} onChange={e => patchWork({ reminderOffsetMinutes: e.target.value === '' ? null : Number(e.target.value) })}><option value="">{t('school.none')}</option><option value="0">{t('school.atDue')}</option><option value="60">{t('school.hourBefore')}</option><option value="1440">{t('school.dayBefore')}</option></select></label>}
      </div>
      <details className="more-options" open={Boolean(work.task.description || work.referenceNotes || work.task.subtasks.length)}><summary>{t('school.moreWork')}</summary>
        <label>{t('school.instructions')}<textarea rows={3} maxLength={10000} value={work.task.description} onChange={e => patchWork({ description: e.target.value })}/></label>
        <label>{t('school.references')}<textarea rows={2} maxLength={5000} value={work.referenceNotes} onChange={e => setWork({ ...work, referenceNotes: e.target.value })}/></label>
        <fieldset className="subtasks"><legend>{t('school.steps')}</legend>{work.task.subtasks.map((s, i) => <div className="subtask-row" key={s.id}><input type="checkbox" aria-label={t('task.completeStep', { count: displayNumber(i + 1, locale) })} checked={s.done} onChange={e => patchWork({ subtasks: work.task.subtasks.map(x => x.id === s.id ? { ...x, done: e.target.checked } : x) })}/><input aria-label={t('task.step', { count: displayNumber(i + 1, locale) })} value={s.title} maxLength={200} onChange={e => patchWork({ subtasks: work.task.subtasks.map(x => x.id === s.id ? { ...x, title: e.target.value } : x) })}/><button type="button" className="icon-button" aria-label={t('task.removeStep', { count: displayNumber(i + 1, locale) })} onClick={() => patchWork({ subtasks: work.task.subtasks.filter(x => x.id !== s.id) })}><Trash2 size={15}/></button></div>)}<button type="button" className="soft-button" onClick={() => patchWork({ subtasks: [...work.task.subtasks, { id: crypto.randomUUID(), title: '', done: false }] })}><Plus size={14}/> {t('task.addStep')}</button></fieldset>
      </details>
      {formError && <p role="alert" className="form-error"><LocalizedError error={formError}/></p>}
      <div className="dialog-actions">{!work.isNew && linkedIds.has(work.task.id) && <button type="button" className="soft-button danger-link" onClick={() => { if (window.confirm(t('task.deleteConfirm', { name: work.task.title }))) { const id = work.task.id; close(); void remove(id); } }}><Trash2 size={14}/> {t('school.delete')}</button>}<span className="bar-spacer"/><button type="button" className="soft-button" onClick={close}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('school.saveWork')}</button></div>
    </form>}</Modal>
  </div>;

  const extras = {
    academicIds: linkedIds, above, hide: (t: Task) => linkedIds.has(t.id),
    listHeading: t('school.otherTasks'),
    rowExtra: (task: Task) => courses.length && !readOnly && !task.completedAtMs ? <button className="soft-button" aria-label={t('school.addTaskToCourse', { name: task.title })} onClick={() => openNewWork(undefined, task)}>{t('school.addCourse')}</button> : null,
  };
  return <TasksPage data={data} scope="school" startWithNew={startWithNew} onScope={onScope} save={save} remove={remove} complete={complete} extras={extras}/>;
}

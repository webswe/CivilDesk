import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Clock3, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { formatDue } from './domain/format';
import { PipIllustration } from './components/PipIllustration';
import { achievementProgress, type PipPose } from './domain/pip';
import { remainingMs } from './domain/scheduling';
import { areaLabels, areaOrder, taskArea, type Area } from './domain/areas';
import { taskDraft } from './domain/drafts';
import { PipTabs } from './components/PipTabs';
import { achievementDefinitions, cosmeticDefinitions, type FocusContext, type Task, type TaskInput, type WorkspaceData } from './services/workspace';
import { useLanguage } from './i18n/LanguageProvider';
import { displayNumber } from './i18n/format';
import type { TranslationKey } from './i18n/catalog';
import { personalCount } from './personal/format';
import { achievementRequirementKey, achievementRewardKey, achievementTitleKey, cosmeticRequirementKey, cosmeticTitleKey } from './i18n/pipDisplay';

export type TaskScope = Area | 'all';
const scopeCopy: Record<TaskScope, { title: TranslationKey; blurb: TranslationKey; empty: TranslationKey }> = {
  all: { title: 'task.allTitle', blurb: 'task.allBlurb', empty: 'task.allEmpty' },
  school: { title: 'task.schoolTitle', blurb: 'task.schoolBlurb', empty: 'task.schoolEmpty' },
  personal: { title: 'task.personalTitle', blurb: 'task.personalBlurb', empty: 'task.personalEmpty' },
  engineering: { title: 'task.engineeringTitle', blurb: 'task.engineeringBlurb', empty: 'task.engineeringEmpty' },
};
const areaKey: Record<Area, TranslationKey> = { school: 'task.schoolArea', personal: 'task.personalArea', engineering: 'task.engineeringArea' };
/** Optional academic hooks that let the School page embed this list without a second task system. */
export interface TaskListExtras {
  /** Tasks linked to a course are always School work, whatever their stored category says. */
  academicIds?: Set<string>;
  /** Rendered directly under the page heading (the Personal workspace tabs). */
  tabs?: ReactNode;
  /** Rendered between the area switcher and the list (the School workspace). Receives helpers for opening the new-task dialog. */
  above?: ReactNode | ((api: { newTask: () => void }) => ReactNode);
  /** Show the task-area filter inside the list section (under its heading) instead of beside the page heading. */
  areaSwitcherInList?: boolean;
  /** Tasks already shown by `above` are left out of the list so nothing appears twice. */
  hide?: (task: Task) => boolean;
  listHeading?: string;
  rowExtra?: (task: Task) => ReactNode;
}
export function TasksPage({ data, scope, startWithNew = false, initialTaskId, onScope, save, remove, complete, extras = {} }: {
  extras?: TaskListExtras;
  data: WorkspaceData; scope: TaskScope; startWithNew?: boolean; initialTaskId?: string | null; onScope: (scope: TaskScope) => void; save: (task: TaskInput) => Promise<boolean>; remove: (id: string) => Promise<void>; complete: (id: string, value: boolean) => Promise<void>;
}) {
  const { locale, t } = useLanguage();
  const [draft, setDraft] = useState<TaskInput | null>(() => startWithNew ? taskDraft(undefined, scope === 'all' ? 'personal' : scope) : null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(() => data.tasks.find(t => t.id === initialTaskId)?.completedAtMs ? 'all' : 'open');
  const [sort, setSort] = useState('due');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (draft) dialog.current?.showModal(); else dialog.current?.close(); }, [draft]);
  useEffect(() => { if (!initialTaskId) return; const target = document.getElementById('task-'+initialTaskId); target?.focus(); target?.scrollIntoView?.({behavior:'auto',block:'nearest'}); }, [initialTaskId,filter]);
  const hasProject = (t: Task) => Boolean(t.projectId);
  const areaOf = (t: Task): Area => extras.academicIds?.has(t.id) ? 'school' : taskArea(t.category, hasProject(t));
  const inScope = (t: Task) => (scope === 'all' || areaOf(t) === scope) && !extras.hide?.(t);
  const scoped = data.tasks.filter(inScope);
  const visible = scoped.filter(t => (filter === 'all' || (filter === 'open' ? !t.completedAtMs : Boolean(t.completedAtMs)))
    && (t.title + ' ' + t.description + ' ' + t.category).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => sort === 'new' ? b.createdAtMs - a.createdAtMs : sort === 'priority'
      ? ['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority)
      : (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99') || (a.dueTime || '').localeCompare(b.dueTime || ''));
  const patch = (value: Partial<TaskInput>) => setDraft(d => d ? { ...d, ...value } : d);
  const copy = scopeCopy[scope];
  const openCount = (s: TaskScope) => data.tasks.filter(t => !t.completedAtMs && (s === 'all' || areaOf(t) === s)).length;
  const newTask = () => setDraft(taskDraft(undefined, scope === 'all' ? 'personal' : scope));
  const filtersActive = search !== '' || filter !== 'open';
  const areaSwitcher = <div className={'segmented' + (extras.areaSwitcherInList ? ' area-filter' : '')} role="group" aria-label={t('task.area')}>{(['all', ...areaOrder] as TaskScope[]).map(s => <button key={s} className={scope === s ? 'active' : ''} aria-pressed={scope === s} onClick={() => onScope(s)}>{s === 'all' ? t('task.allArea') : t(areaKey[s])}<span>{displayNumber(openCount(s), locale)}</span></button>)}</div>;
  const customCategory = draft && draft.category && !areaOrder.some(a => areaLabels[a] === draft.category) ? draft.category : '';
  return <div className="page-panel wide-panel"><div className="page-head"><div><h1>{t(copy.title)}</h1><p>{t(copy.blurb)}</p></div><button className="primary-button" onClick={newTask}><Plus size={16}/> {t('task.new')}</button></div>
    {extras.tabs}
    {!extras.areaSwitcherInList && areaSwitcher}
    {typeof extras.above === 'function' ? extras.above({ newTask }) : extras.above}
    {extras.listHeading && <h2 className="list-heading">{extras.listHeading}</h2>}
    {extras.areaSwitcherInList && areaSwitcher}
    <div className="toolbar"><label className="search-field"><Search size={16}/><span className="sr-only">{t('task.search')}</span><input aria-label={t('task.search')} placeholder={t('task.search')} value={search} onChange={e => setSearch(e.target.value)}/></label><select aria-label={t('task.filter')} value={filter} onChange={e => setFilter(e.target.value)}><option value="open">{t('task.open')}</option><option value="done">{t('task.completed')}</option><option value="all">{t('task.allTitle')}</option></select><select aria-label={t('task.sort')} value={sort} onChange={e => setSort(e.target.value)}><option value="due">{t('task.dueSort')}</option><option value="priority">{t('task.prioritySort')}</option><option value="new">{t('task.newest')}</option></select></div>
    {visible.length ? <div className="task-list">{visible.map(task => { const due = task.dueDate ? formatDue(task.dueDate, task.dueTime, undefined, locale) : null; const area = areaOf(task); const label = task.category && !areaOrder.some(a => areaLabels[a] === task.category) ? task.category : ''; return <article id={'task-'+task.id} tabIndex={initialTaskId===task.id?-1:undefined} className={'task-row ' + (task.completedAtMs ? 'task-done ' : '') + (initialTaskId===task.id?'project-item-target':'')} key={task.id}><button className="task-check" aria-label={t(task.completedAtMs ? 'task.reopen' : 'task.complete', { name: task.title })} onClick={() => void complete(task.id, !task.completedAtMs)}>{task.completedAtMs && <Check size={15}/>}</button><div className="task-main"><strong>{task.title}</strong>{task.description && <p>{task.description}</p>}<div className="task-meta">{scope === 'all' && <span>{t(areaKey[area])}</span>}{label && <span>{label}</span>}{due && <span className={!task.completedAtMs && due.overdue ? 'overdue' : ''}>{due.text}</span>}{task.priority === 'high' && <span className="high">{t('task.high')}</span>}{task.priority === 'low' && <span>{t('task.low')}</span>}{task.subtasks.length > 0 && <span>{t(task.subtasks.length === 1 ? 'task.stepCountOne' : 'task.stepCountMany', { done: displayNumber(task.subtasks.filter(s => s.done).length, locale), total: displayNumber(task.subtasks.length, locale) })}</span>}</div></div>{extras.rowExtra?.(task)}<button className="icon-button" aria-label={t('task.editLabel', { name: task.title })} onClick={() => setDraft(taskDraft(task))}><Pencil size={16}/></button><button className="icon-button" aria-label={t('task.deleteLabel', { name: task.title })} onClick={() => { if (window.confirm(t('task.deleteConfirm', { name: task.title }))) void remove(task.id); }}><Trash2 size={16}/></button></article>; })}</div>
      : <div className="empty-state compact" role="status">{scoped.length
        ? <><p><strong>{t(filtersActive ? 'task.noneMatch' : 'task.noneOpen')}</strong> {t(filtersActive ? 'task.stillHere' : 'task.allDone')}</p>{filtersActive ? <button className="soft-button" onClick={() => { setSearch(''); setFilter('open'); }}>{t('task.clear')}</button> : <button className="soft-button" onClick={() => setFilter('all')}>{t('task.showCompleted')}</button>}</>
        : <><p><strong>{t('task.nothing')}</strong> {t(copy.empty)}</p><button className="soft-button" onClick={newTask}><Plus size={14}/> {t('task.addFirst')}</button></>}</div>}
    <dialog className="rose-dialog" ref={dialog} onClose={() => setDraft(null)} aria-labelledby="task-dialog-title">{draft && <form onSubmit={e => { e.preventDefault(); void save(draft).then(ok => { if (ok) setDraft(null); }); }}>
      <h2 id="task-dialog-title">{t(data.tasks.some(task => task.id === draft.id) ? 'task.edit' : 'task.new')}</h2>
      <label>{t('task.title')}<input autoFocus required maxLength={200} value={draft.title} onChange={e => patch({ title: e.target.value })}/></label>
      <div className="form-grid">
        <label>{t('task.category')}<select value={draft.category} onChange={e => patch({ category: e.target.value })}>{areaOrder.map(area => <option key={area} value={areaLabels[area]}>{t(areaKey[area])}</option>)}{customCategory && <option value={customCategory}>{t('task.existingCategory', { name: customCategory })}</option>}</select></label>
        <label>{t('task.priority')}<select value={draft.priority} onChange={e => patch({ priority: e.target.value as TaskInput['priority'] })}><option value="low">{t('task.lowOption')}</option><option value="normal">{t('task.normalOption')}</option><option value="high">{t('task.highOption')}</option></select></label>
        <label>{t('task.dueDate')}<input type="date" value={draft.dueDate || ''} onChange={e => patch({ dueDate: e.target.value || null, dueTime: e.target.value ? draft.dueTime : null })}/></label>
        <label>{t('task.dueTime')}<input type="time" disabled={!draft.dueDate} value={draft.dueTime || ''} onChange={e => patch({ dueTime: e.target.value || null })}/></label>
      </div>
      <details className="more-options" open={Boolean(draft.description || draft.subtasks.length || draft.reminderOffsetMinutes !== null)}><summary>{t('task.more')}</summary>
        <label>{t('task.description')}<textarea rows={3} maxLength={10000} value={draft.description} onChange={e => patch({ description: e.target.value })}/></label>
        {draft.dueDate && <label>{t('task.reminder')}<select value={draft.reminderOffsetMinutes ?? ''} onChange={e => patch({ reminderOffsetMinutes: e.target.value === '' ? null : Number(e.target.value) })}><option value="">{t('task.none')}</option><option value="0">{t('task.atDue')}</option><option value="5">{t('task.fiveBefore')}</option><option value="15">{t('task.fifteenBefore')}</option><option value="60">{t('task.hourBefore')}</option><option value="1440">{t('task.dayBefore')}</option></select></label>}
        <fieldset className="subtasks"><legend>{t('task.subtasks')}</legend>{draft.subtasks.map((step, i) => <div className="subtask-row" key={step.id}><input type="checkbox" aria-label={t('task.completeStep', { count: displayNumber(i + 1, locale) })} checked={step.done} onChange={e => patch({ subtasks: draft.subtasks.map(x => x.id === step.id ? { ...x, done: e.target.checked } : x) })}/><input aria-label={t('task.step', { count: displayNumber(i + 1, locale) })} value={step.title} maxLength={200} onChange={e => patch({ subtasks: draft.subtasks.map(x => x.id === step.id ? { ...x, title: e.target.value } : x) })}/><button type="button" className="icon-button" aria-label={t('task.removeStep', { count: displayNumber(i + 1, locale) })} onClick={() => patch({ subtasks: draft.subtasks.filter(x => x.id !== step.id) })}><Trash2 size={15}/></button></div>)}<button type="button" className="soft-button" onClick={() => patch({ subtasks: [...draft.subtasks, { id: crypto.randomUUID(), title: '', done: false }] })}><Plus size={14}/> {t('task.addStep')}</button></fieldset>
      </details>
      <div className="dialog-actions"><button type="button" className="soft-button" onClick={() => setDraft(null)}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('task.save')}</button></div>
    </form>}</dialog>
  </div>;
}
export function FocusPage({ data, initialTaskId = '', initialContext = {}, contextText = '', courseLabel = () => '', taskLabel = () => '', defaults, action }: { data: WorkspaceData; initialTaskId?: string; initialContext?: FocusContext; contextText?: string; courseLabel?: (courseId: string) => string; taskLabel?: (taskId: string) => string; defaults: (duration: number, breakMinutes: number) => Promise<boolean>; action: (kind: 'start' | 'pause' | 'resume' | 'stop' | 'complete', id: string, taskId?: string | null, duration?: number, breakMinutes?: number, context?: FocusContext) => Promise<void> }) {
  const { locale, t } = useLanguage();
  const [now, setNow] = useState(Date.now());
  const [duration, setDuration] = useState(data.focusDurationMinutes);
  const [breakMinutes, setBreakMinutes] = useState(data.breakDurationMinutes);
  const [context, setContext] = useState<FocusContext>(initialContext);
  const [taskId, setTaskId] = useState(data.tasks.some(t => t.id === initialTaskId && !t.completedAtMs) ? initialTaskId : '');
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const active = data.sessions.find(s => s.status === 'running' || s.status === 'paused');
  const remain = active ? remainingMs(active, now) : 0;
  const completed = data.sessions.filter(s => s.status === 'completed');
  const latest = completed[0];
  const breakRemaining = latest?.finishedAtMs ? Math.max(0, latest.breakMinutes * 60_000 - (now - latest.finishedAtMs)) : 0;
  const minutes = Math.floor(remain / 60000); const seconds = Math.ceil((remain % 60000) / 1000) % 60;
  const minuteCount = (count: number) => personalCount(count, locale, t, 'focus.oneMinute', 'focus.manyMinutes');
  return <div className="page-panel wide-panel"><h1>{t('focus.title')}</h1><p>{t('focus.intro')}</p>
    <div className="focus-layout"><section className="focus-clock"><Clock3 size={23}/>
      <div className="timer" role="timer" aria-label={t(active ? 'focus.timerRemaining' : 'focus.timerPlanned')}>{active ? String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0') : String(duration).padStart(2, '0') + ':00'}</div>
      <p role="status">{active ? active.status === 'paused' ? t('focus.paused') : remain === 0 ? t('focus.timeComplete') : t('focus.running') : t('focus.ready')}</p>
      {!active && breakRemaining > 0 && <p className="break-timer">{t('focus.breakRemaining', { count: minuteCount(Math.ceil(breakRemaining / 60000)) })}</p>}
      {active ? <div className="button-row"><button className="soft-button" onClick={() => void action(active.status === 'running' ? 'pause' : 'resume', active.id)}>{t(active.status === 'running' ? 'common.pause' : 'common.resume')}</button><button className="soft-button" onClick={() => { if (window.confirm(t('focus.stopConfirm'))) void action('stop', active.id); }}>{t('focus.stop')}</button>{active.status === 'running' && remain === 0 && <button className="primary-button" onClick={() => void action('complete', active.id)}>{t('focus.complete')}</button>}</div> : <div className="button-row"><button className="primary-button" onClick={() => void defaults(duration, breakMinutes).then(ok => { if (ok) void action('start', crypto.randomUUID(), taskId || null, duration, breakMinutes, context); })}>{t('focus.start')}</button></div>}
    </section><section className="focus-options"><h2>{t('focus.session')}</h2>
      <label>{t('focus.minutes')}<input type="number" min={1} max={180} value={duration} disabled={!!active} onChange={e => setDuration(Number(e.target.value))}/></label>
      <label>{t('focus.breakMinutes')}<input type="number" min={1} max={60} value={breakMinutes} disabled={!!active} onChange={e => setBreakMinutes(Number(e.target.value))}/></label>
      {!active && (context.courseId || context.studyBlockId) && contextText && <p className="focus-context">{t('focus.studyingFor')} <strong>{contextText}</strong> <button type="button" className="text-link" onClick={() => setContext({})}>{t('focus.clear')}</button></p>}
      {active?.courseId && <p className="focus-context">{t('focus.studyingFor')} <strong>{courseLabel(active.courseId)}</strong></p>}
      <label>{t('focus.workingOn')}<select value={taskId} disabled={!!active} onChange={e => setTaskId(e.target.value)}><option value="">{t('focus.noTask')}</option>{data.tasks.filter(task => !task.completedAtMs).map(task => <option key={task.id} value={task.id}>{task.title + (taskLabel(task.id) ? ' (' + taskLabel(task.id) + ')' : '')}</option>)}</select></label>
      <p>{t('focus.breakHelp')}</p>
    </section></div>
    <div className="setting-group"><h2>{t('focus.recent')}</h2>{completed.length ? <ul className="simple-list">{completed.slice(0, 8).map(session => <li key={session.id}><span>{minuteCount(session.durationMinutes)}{data.tasks.find(task => task.id === session.taskId) ? ' · ' + data.tasks.find(task => task.id === session.taskId)!.title + (taskLabel(session.taskId!) ? ' · ' + taskLabel(session.taskId!) : '') : ''}</span><small>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(session.finishedAtMs || session.startedAtMs))}</small></li>)}</ul> : <p>{t('focus.historyEmpty')}</p>}<p>{personalCount(completed.length, locale, t, 'focus.completedOne', 'focus.completedMany')} · {personalCount(completed.reduce((n, session) => n + session.durationMinutes, 0), locale, t, 'focus.plannedOne', 'focus.plannedMany')}</p></div>
  </div>;
}
export function CustomizationPage({ data, goTo, state, reducedMotion, equip }: { data: WorkspaceData; goTo: (page: string) => void; state: PipPose; reducedMotion: boolean; equip: (id: string, equipped: boolean) => Promise<void> }) {
  const { t } = useLanguage();
  const p = data.progression;
  const [preview, setPreview] = useState<string | null>(null);
  const previewStyle = preview === 'classic' || preview === 'berry' || preview === 'dusk' || preview === 'sage' ? preview : p.styleId;
  const previewScarf = preview === 'scarf' ? true : p.scarf;
  const previewHeadphones = preview === 'headphones' ? true : p.headphones;
  const previewCosmetic = cosmeticDefinitions.find(c => c.id === preview);
  return <div className="page-panel wide-panel"><PipTabs current="Customization" goTo={goTo}/><h1>{t('pip.wardrobe')}</h1><p>{t('pip.wardrobeIntro')}</p>
    <div className="custom-layout"><div className="custom-preview"><PipIllustration state={state} reducedMotion={reducedMotion} styleId={previewStyle} scarf={previewScarf} headphones={previewHeadphones} aura={p.earned.includes('level_five')}/>
      <strong>{previewCosmetic ? t('pip.previewing', { name: t(cosmeticTitleKey[previewCosmetic.id]!) }) : t('pip.yourPip')}</strong>
      <button className="soft-button" onClick={() => { setPreview(null); void equip('classic', true).then(() => equip('scarf', false)).then(() => equip('headphones', false)); }}>{t('pip.restore')}</button></div>
      <div className="cosmetic-list">{cosmeticDefinitions.map(c => {
        const unlocked = c.id === 'classic' || p.unlocked.includes(c.id);
        const selected = c.slot === 'style' ? p.styleId === c.id : c.id === 'scarf' ? p.scarf : p.headphones;
        const title = t(cosmeticTitleKey[c.id]!);
        const requirement = t(cosmeticRequirementKey[c.id]!);
        return <article key={c.id} className="cosmetic-card"><div><strong>{title}</strong><small>{t(selected ? 'pip.equippedRequirement' : unlocked ? 'pip.unlockedRequirement' : 'pip.lockedRequirement', { requirement })}</small></div>
          <div className="button-row"><button className="soft-button" aria-label={t('pip.previewName', { name: title })} onClick={() => setPreview(c.id)}>{t('pip.preview')}</button>
            <button className="primary-button" disabled={!unlocked || selected} onClick={() => void equip(c.id, true)}>{t(selected ? 'pip.equipped' : unlocked ? 'pip.equip' : 'pip.locked')}</button>
            {selected && c.slot === 'accessory' && <button className="soft-button" onClick={() => void equip(c.id, false)}>{t('pip.remove')}</button>}</div></article>;
      })}</div></div></div>;
}
export function AchievementsPage({ data, goTo }: { data: WorkspaceData; goTo: (page: string) => void }) {
  const { t, locale } = useLanguage();
  const stamp = (value: number) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  return <div className="page-panel wide-panel"><PipTabs current="Achievements" goTo={goTo}/><h1>{t('pip.achievements')}</h1><p>{t('pip.achievementsIntro')}</p>
    <div className="achievement-grid">{achievementDefinitions.map(a => {
      const earned = data.progression.earned.includes(a.id);
      const progress = earned ? null : achievementProgress(a.id, data.progression);
      return <article key={a.id} className={'achievement-card ' + (earned ? 'unlocked' : '')}><span>{t(earned ? 'pip.earned' : 'pip.toEarn')}</span>
        <h2>{t(achievementTitleKey[a.id]!)}</h2><p>{t(achievementRequirementKey[a.id]!)}</p>
        {a.cosmetic && <small>{t('pip.reward', { name: t(achievementRewardKey[a.id]!) })}</small>}
        {progress && <small className="progress-note">{t('pip.progress', { current: displayNumber(progress.current, locale), target: displayNumber(progress.target, locale), unit: a.id === 'level_five' ? ' XP' : '' })}</small>}
      </article>;
    })}</div>
    <div className="setting-group"><h2>{t('pip.history')}</h2>{data.progression.history.length ? <ul className="simple-list">{data.progression.history.map(e => <li key={e.id}><span>{t(e.kind === 'task_completed' ? 'pip.taskHistory' : 'pip.focusHistory', { xp: displayNumber(e.xp, locale) })}</span><small>{stamp(e.occurredAtMs)}</small></li>)}</ul> : <p>{t('pip.historyEmpty')}</p>}</div>
  </div>;
}

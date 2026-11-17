import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Menu, Moon, Sparkles, X } from 'lucide-react';
import type { AppSnapshot, Engagement } from './domain/types';
import { detectRewardSignal, transitionPip } from './domain/pip';
import type { PipEvent, PipPose, PipReactionEvent, RewardSeen } from './domain/pip';
import { usePipController } from './components/usePipController';
import { usePrefersReducedMotion, useWindowHidden } from './components/useEnvironment';
import { loadSnapshot, saveSnapshot } from './services/storage';
import { deleteTask, equipCosmetic, focusAction, loadWorkspace, saveTask, setFocusDefaults, setTaskCompleted, type TaskInput, type WorkspaceData } from './services/workspace';
import { AchievementsPage, CustomizationPage, FocusPage, TasksPage, type TaskScope } from './ProductivityPages';
import { MyDay } from './MyDay';
import { PipTabs } from './components/PipTabs';
import { isGroup, locate, mainNav, pageLabel, utilityNav, type NavItem } from './navigation';
import { CalendarPage, type CalendarPosition, type CalendarReturnTarget, type ProjectCalendarTarget } from './CalendarPage';
import { NotificationsPage } from './NotificationsPage';
import { claimReminder, deleteEvent, inQuietHours, reminderCandidates, saveEvent, saveReminderPreferences } from './services/calendar';
import { PipIllustration } from './components/PipIllustration';
import { Button } from './components/ui/button';
import { ProjectsPage } from './ProjectsPage';
import { ChallengesPage } from './ChallengesPage';
import { addChallengeEvidence, assignWeek, challengeAction, createChallengeProject, linkChallengeProject, loadChallenges, removeChallengeEvidence, saveChallengeSettings, weekStart, type ChallengeData } from './services/challenges';
import { SchoolPage, type SchoolFocus, type StudyContext } from './SchoolPage';
import { loadStudy, saveStudyBlock, saveStudyGoal, setStudyBlockCancelled, type StudyBlock, type StudyData } from './services/study';
import { type FocusContext } from './services/workspace';
import { courseworkItems, itemFor } from './domain/academic';
import { academicContext } from './i18n/academicFormat';
import { loadAcademic, saveCourse, saveCoursework, saveSemester, setActiveSemester, setCourseArchived, setSemesterArchived, type AcademicData } from './services/academic';
import { PersonalPage } from './PersonalPage';
import { useLanguage } from './i18n/LanguageProvider';
import { LanguageSettingsPanel } from './i18n/LanguageSettings';
import { en, type TranslationKey } from './i18n/catalog';
import { displayNumber } from './i18n/format';
import { appErrorText, isAppError, type AppError } from './i18n/appError';
import { LocalizedError } from './i18n/LocalizedError';
import { NotionSettings } from './NotionSettings';
import { BrightspaceSettings } from './BrightspaceSettings';
import { NotionWorkspace } from './notion/Workspace';
import { NotesPage } from './NotesPage';
import { KnowledgeMapPage } from './KnowledgeMapPage';
import type { NodeRef } from './domain/knowledge';
import { addGoalEntry, completeRoutine, generateRecurring, linkGoalObjective, loadPersonal, restoreOccurrence, saveGoal, saveHabit, saveRecurrence, saveRoutine, setDailyPriorities, setGoalStatus, setHabitCheckin, setHabitStatus, setRecurrenceStatus, setRoutineStatus, setRoutineStep, skipOccurrence, startRoutine, unlinkGoalObjective, voidGoalEntry, type PersonalData } from './services/personal';
import type { PersonalOps, PersonalTab } from './personal/shared';
import { localDate } from './domain/scheduling';
import { commitmentTarget } from './domain/commitmentNavigation';
import type { AgendaItem } from './domain/agenda';
import { associateTask, deleteProjectItem, loadProjects, openProjectFile, saveJournalEntry, saveMilestone, saveProject, saveProjectFile, setMilestoneCompleted, type ProjectsData } from './services/projects';

const personalOps: PersonalOps = { saveGoal, setGoalStatus, addGoalEntry, voidGoalEntry, linkGoalObjective, unlinkGoalObjective, saveHabit, setHabitStatus, setHabitCheckin, saveRoutine, setRoutineStatus, startRoutine, setRoutineStep, completeRoutine, saveRecurrence, setRecurrenceStatus, skipOccurrence, restoreOccurrence, setDailyPriorities };
function Onboarding({ onDone }: { onDone: (name: string, visible: boolean, engagement: Engagement) => void }) {
  const { t, locale, settings, setSettings } = useLanguage();
  const [name, setName] = useState('');
  const [visible, setVisible] = useState(true);
  const [engagement, setEngagement] = useState<Engagement>('balanced');
  return <main className="onboarding"><div className="onboarding-card"><div className="brand-mark">C</div>{locale === 'fr-FR' && <button className="soft-button" onClick={() => void setSettings({ ...settings, englishOverrideDate: localDate() })}>{t('shell.backToEnglish')}</button>}<span className="eyebrow">{t('onboarding.welcome')}</span><h1>{t('onboarding.title')}</h1><p>{t('onboarding.intro')}</p><form onSubmit={e => { e.preventDefault(); if (name.trim()) onDone(name.trim(), visible, engagement); }}><label htmlFor="display-name">{t('onboarding.name')}</label><input id="display-name" autoFocus maxLength={60} required placeholder={t('onboarding.namePlaceholder')} value={name} onChange={e => setName(e.target.value)}/><div className="onboarding-choice"><div><strong>{t('onboarding.appearance')}</strong><small>{t('onboarding.appearanceHelp')}</small></div><span className="theme-swatch" aria-label={t('onboarding.selected')}/></div><label className="onboarding-choice check-row"><span><strong>{t('onboarding.meetPip')}</strong><small>{t('onboarding.pipHelp')}</small></span><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)}/></label>{visible && <><label htmlFor="engagement">{t('onboarding.pipPresence')}</label><select id="engagement" value={engagement} onChange={e => setEngagement(e.target.value as Engagement)}><option value="quiet">{t('onboarding.quiet')}</option><option value="balanced">{t('onboarding.balanced')}</option><option value="playful">{t('onboarding.playful')}</option></select></>}<Button className="primary-button" type="submit">{t('onboarding.enter')} <ChevronRight size={17}/></Button></form><small className="footnote">{t('onboarding.offline')}</small></div></main>;
}
const pipCaptionKey: Record<PipPose, TranslationKey> = {
  waking: 'pip.waking', celebrating: 'pip.celebrating', happy: 'pip.happy', sleeping: 'pip.sleeping',
  focused: 'pip.focused', affectionate: 'pip.affectionate', curious: 'pip.curious',
  relaxed: 'pip.awake', awake: 'pip.awake', bored: 'pip.awake', sleepy: 'pip.awake', startled: 'pip.awake',
};
const pipMessageKey: Partial<Record<PipReactionEvent, TranslationKey>> = {
  TASK_COMPLETED: 'pip.taskCompleted', FOCUS_COMPLETED: 'pip.focusCompleted',
  ACHIEVEMENT: 'pip.achievementUnlocked', HABIT_PROGRESS: 'pip.niceWork', ENGINEERING_ACCOMPLISHMENT: 'pip.niceWork',
};
function PipCard({ snapshot, data, pose, message, reducedMotion, onPip, onHide }: { snapshot: AppSnapshot; data: WorkspaceData; pose: PipPose; message: string | null; reducedMotion: boolean; onPip: (event: PipEvent) => void; onHide: () => void }) {
  const { t, locale } = useLanguage();
  const { companion, preferences } = snapshot;
  const sleeping = companion.state === 'sleeping';
  const progress = data.progression;
  return <section className="pip-card" aria-label={t('pip.companionLabel')}><div className="card-heading"><h2>{t('pip.hello')}</h2><button className="icon-button" aria-label={t('pip.hide')} title={t('pip.hide')} onClick={onHide}><X size={17}/></button></div>
    <button className="pip-interaction" onClick={() => onPip(sleeping ? 'WAKE' : 'PET')} aria-label={t(sleeping ? 'pip.wake' : 'pip.pet')}><PipIllustration state={pose} reducedMotion={reducedMotion} styleId={progress.styleId} scarf={progress.scarf} headphones={progress.headphones} aura={progress.earned.includes('level_five')}/></button>
    <div className="pip-caption">{t(pipCaptionKey[pose])}</div><p className="pip-message" role="status">{message}</p>
    <div className="pip-actions"><button onClick={() => onPip(sleeping ? 'WAKE' : 'REST')} className="soft-button"><Moon size={15}/>{t(sleeping ? 'pip.wake' : 'pip.rest')}</button><button onClick={() => onPip('EXPLORE')} className="soft-button" disabled={sleeping || preferences.focusMode}><Sparkles size={15}/>{t('pip.explore')}</button></div>
    <div className="pip-level">{t('pip.level', { level: displayNumber(progress.level, locale), xp: displayNumber(progress.xp, locale) })}</div>
  </section>;
}
/** A small, always-in-the-same-place companion in the sidebar footer. It never carries notifications or XP prompts. */
function PipDock({ snapshot, data, pose, message, reducedMotion, collapsed, onPip, open }: { snapshot: AppSnapshot; data: WorkspaceData; pose: PipPose; message: string | null; reducedMotion: boolean; collapsed: boolean; onPip: (event: PipEvent) => void; open: () => void }) {
  const { t, locale } = useLanguage();
  const { companion, preferences } = snapshot;
  if (!preferences.pipVisible || !preferences.dashboardPipEnabled) return null;
  const sleeping = companion.state === 'sleeping';
  const progress = data.progression;
  return <div className="pip-dock"><button className="pip-dock-art" onClick={() => onPip(sleeping ? 'WAKE' : 'PET')} aria-label={t(sleeping ? 'pip.wake' : 'pip.pet')} title={t(pipCaptionKey[pose])}><PipIllustration state={pose} reducedMotion={reducedMotion} styleId={progress.styleId} scarf={progress.scarf} headphones={progress.headphones} aura={progress.earned.includes('level_five')}/></button>
    {!collapsed && <button className="pip-dock-text" onClick={open} aria-label={t('pip.open')}>Pip<small aria-live="polite">{message ?? `${t('pip.level', { level: displayNumber(progress.level, locale), xp: displayNumber(progress.xp, locale) })} · ${t(sleeping ? 'pip.resting' : 'pip.here')}`}</small></button>}</div>;
}
function Settings({ snapshot, update, openNotion }: { snapshot: AppSnapshot; update: (next: AppSnapshot) => void; openNotion: () => void }) {
  const { t } = useLanguage();
  const p = snapshot.preferences;
  const set = (patch: Partial<typeof p>) => update({ ...snapshot, preferences: { ...p, ...patch }, companion: patch.focusMode === undefined ? snapshot.companion : { ...snapshot.companion, state: patch.focusMode ? 'focused' : 'relaxed' } });
  return <div className="page-panel"><h1>{t('settings.title')}</h1><p>{t('settings.intro')}</p>
    <LanguageSettingsPanel/>
    <div className="setting-group"><h2>{t('settings.profile')}</h2><label htmlFor="settings-name">{t('settings.displayName')}</label><input id="settings-name" value={p.displayName} maxLength={60} onChange={e => set({ displayName: e.target.value })}/></div>
    <div className="setting-group"><h2>{t('settings.companion')}</h2>
      <label className="setting-row"><span><strong>{t('settings.showPip')}</strong><small>{t('settings.showPipHelp')}</small></span><input type="checkbox" checked={p.pipVisible} onChange={e => set({ pipVisible: e.target.checked })}/></label>
      <label className="setting-row"><span><strong>{t('settings.sidebarPip')}</strong><small>{t('settings.sidebarPipHelp')}</small></span><input type="checkbox" checked={p.dashboardPipEnabled} onChange={e => set({ dashboardPipEnabled: e.target.checked })}/></label>
      <label htmlFor="engagement-setting">{t('settings.engagement')}</label><small className="field-help">{t('settings.engagementHelp')}</small><select id="engagement-setting" value={p.engagement} onChange={e => set({ engagement: e.target.value as Engagement })}><option value="quiet">{t('settings.quiet')}</option><option value="balanced">{t('settings.balanced')}</option><option value="playful">{t('settings.playful')}</option></select>
      <label className="setting-row"><span><strong>{t('settings.focus')}</strong><small>{t('settings.focusHelp')}</small></span><input type="checkbox" checked={p.focusMode} onChange={e => set({ focusMode: e.target.checked })}/></label>
      <label className="setting-row"><span><strong>{t('settings.reducedMotion')}</strong><small>{t('settings.reducedMotionHelp')}</small></span><input type="checkbox" checked={p.reducedMotion} onChange={e => set({ reducedMotion: e.target.checked })}/></label>
    </div><h2>{t('settings.integrations')}</h2><NotionSettings onOpenWorkspace={openNotion}/><BrightspaceSettings/></div>;
}
export default function App() {
  const { t, locale, settings: languageSettings, setSettings: setLanguageSettings, error: languageError } = useLanguage();
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [projects, setProjects] = useState<ProjectsData | null>(null);
  const [challenges, setChallenges] = useState<ChallengeData | null>(null);
  const [academic, setAcademic] = useState<AcademicData | null>(null);
  const [study, setStudy] = useState<StudyData | null>(null);
  const [personal, setPersonal] = useState<PersonalData | null>(null);
  const [personalTab, setPersonalTab] = useState<PersonalTab>('overview');
  const lastDay = useRef(localDate());
  const [schoolFocus, setSchoolFocus] = useState<SchoolFocus | null>(null);
  const [focusContext, setFocusContext] = useState<FocusContext>({});
  const [page, setPage] = useState('Dashboard');
  const [noteFocus, setNoteFocus] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<NodeRef | null>(null);
  const [projectFocus, setProjectFocus] = useState<{id:string;section:'Overview'|'Portfolio'|'Tasks'|'Milestones';itemId?:string;fromCalendar?:boolean}|null>(null);
  const [challengeFocus, setChallengeFocus] = useState<string|null>(null);
  const [challengeFromCalendar,setChallengeFromCalendar] = useState(false);
  const [calendarPosition,setCalendarPosition] = useState<CalendarPosition>(()=>({view:'month',cursor:localDate(),selected:localDate()}));
  const [calendarReturnFocus,setCalendarReturnFocus] = useState<CalendarReturnTarget|null>(null);
  const [calendarEventId,setCalendarEventId] = useState<string|null>(null);
  const [taskFocus,setTaskFocus] = useState<string|null>(null);
  const [startNewTask, setStartNewTask] = useState(false);
  const [focusTask, setFocusTask] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [narrow, setNarrow] = useState(() => window.innerWidth <= 760);
  useEffect(() => { const onResize = () => setNarrow(window.innerWidth <= 760); window.addEventListener('resize', onResize); return () => window.removeEventListener('resize', onResize); }, []);
  const go = (next: string) => { setStartNewTask(false); setSchoolFocus(null); setFocusContext({}); setProjectFocus(null); setChallengeFocus(null); setChallengeFromCalendar(false); setCalendarReturnFocus(null); setCalendarEventId(null); setTaskFocus(null); setNoteFocus(null); setMapFocus(null); if (next === 'Personal') setPersonalTab('overview'); setPage(next); };
  const openNote = (id: string) => { setNoteFocus(id); setMapFocus(null); setPage('Notes'); };
  const openConcept = (id: string) => { setMapFocus({ kind: 'concept', id }); setNoteFocus(null); setPage('Knowledge Map'); };
  const openPersonal = (tab: PersonalTab) => { setStartNewTask(false); setSchoolFocus(null); setFocusContext({}); setPersonalTab(tab); setPage('Personal'); };
  const [error, setError] = useState('');
  const [codedError, setCodedError] = useState<AppError | null>(null);
  const [saving, setSaving] = useState(false);
  const [reminderAlert, setReminderAlert] = useState<{ title: string } | { count: number } | null>(null);
  const [reminderClaimError, setReminderClaimError] = useState('');
  const attemptedWeek = useRef('');
  useEffect(() => {
    // Recurring responsibilities are created for today and the next few days before anything is shown. The call is idempotent.
    generateRecurring(localDate()).catch(e => setError('Could not prepare recurring tasks: ' + String(e)))
      .then(() => Promise.all([loadSnapshot(), loadWorkspace(), loadProjects(), loadChallenges(), loadAcademic(), loadStudy(), loadPersonal()]))
      .then(([s, w, p, c, a, st, pe]) => { setSnapshot(s); setWorkspace(w); setProjects(p); setChallenges(c); setAcademic(a); setStudy(st); setPersonal(pe); }).catch(e => setError(String(e)));
  }, []);
  useEffect(() => {
    // When the local date changes while the app is open, create the new day's occurrences and refresh.
    const timer = window.setInterval(() => {
      const day = localDate(); if (day === lastDay.current) return; lastDay.current = day;
      void generateRecurring(day).then(() => Promise.all([loadWorkspace(), loadPersonal()])).then(([w, pe]) => { setWorkspace(w); setPersonal(pe); }).catch(e => setError(String(e)));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!workspace || !workspace.reminderPreferences.enabled) return;
    let disposed = false;
    async function check() {
      if (!workspace || !workspace.reminderPreferences.enabled || workspace.sessions.some(s => s.status === 'running')) return;
      const now = new Date();
      if (inQuietHours(now, workspace.reminderPreferences)) return;
      const due = reminderCandidates(workspace, now.getTime()).filter(x => x.scheduledAtMs <= now.getTime() && x.dueAtMs >= now.getTime() - 7 * 24 * 60 * 60_000);
      const claimed = [];
      for (const item of due) {
        try { if (await claimReminder(item.kind, item.id, item.scheduledAtMs)) claimed.push(item); }
        catch (e) { if (!disposed) setReminderClaimError(String(e)); }
      }
      if (!disposed && claimed.length) setReminderAlert(claimed.length === 1 ? { title: claimed[0]!.title } : { count: claimed.length });
    }
    void check();
    const timer = window.setInterval(() => void check(), 30_000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [workspace]);
  async function update(next: AppSnapshot) { setSnapshot(next); setSaving(true); try { await saveSnapshot(next); setError(''); setCodedError(null); } catch (e) { setError(t('pip.saveError', { error: String(e) })); setCodedError(null); } finally { setSaving(false); } }
  async function mutate(operation: () => Promise<void>): Promise<boolean> {
    setSaving(true);
    try { await operation(); const [w,p,a,st,pe] = await Promise.all([loadWorkspace(),loadProjects(),loadAcademic(),loadStudy(),loadPersonal()]); setWorkspace(w); setProjects(p); setAcademic(a); setStudy(st); setPersonal(pe); setError(''); setCodedError(null); return true; }
    catch (e) { if (isAppError(e)) { setCodedError(e); setError(''); } else { setCodedError(null); setError(t('pip.saveError', { error: String(e) })); } return false; }
    finally { setSaving(false); }
  }
  useEffect(() => { if (!challenges?.settings.automatic) return; const week=weekStart(); if (attemptedWeek.current===week) return; attemptedWeek.current=week; void assignWeek(week).then(()=>loadChallenges()).then(setChallenges).catch(e=>setError(String(e))); }, [challenges]);
  const focusActive = !!workspace?.sessions.some(s => s.status === 'running');
  const osReducedMotion = usePrefersReducedMotion();
  const reducedMotion = !!snapshot?.preferences.reducedMotion || osReducedMotion;
  useEffect(() => { document.documentElement.classList.toggle('reduced-motion', reducedMotion); }, [reducedMotion]);
  useWindowHidden();
  const controller = usePipController({ baseline: snapshot?.companion.state ?? 'awake', focusActive, focusMode: !!snapshot?.preferences.focusMode, engagement: snapshot?.preferences.engagement ?? 'balanced' });
  // Reactions come from authoritative reward data (new reward events and newly earned achievements), never from list scanning.
  // The first observation after launch only records what already exists, so nothing from an earlier session is replayed.
  const rewardSeen = useRef<RewardSeen | null>(null);
  const { react: reactToPip } = controller;
  useEffect(() => {
    if (!workspace) return;
    const { next, event } = detectRewardSignal(rewardSeen.current, workspace.progression.history, workspace.progression.earned);
    rewardSeen.current = next;
    if (event) reactToPip(event);
  }, [workspace, reactToPip]);
  function pip(event: PipEvent, forceFocus = focusActive) {
    if (!snapshot) return;
    // Clicks are presentation only: they never write to the database and cannot create XP or achievements.
    if (event === 'PET' || event === 'EXPLORE') { controller.react(event); return; }
    if (event === 'WAKE') controller.react('WAKE');
    const result = transitionPip(snapshot.companion.state, event, { focusMode: snapshot.preferences.focusMode || forceFocus, engagement: snapshot.preferences.engagement, lastReactionAt: new Date(snapshot.companion.updatedAt).getTime(), now: Date.now() });
    void update({ ...snapshot, companion: { ...snapshot.companion, state: result.state, updatedAt: new Date(result.lastReactionAt).toISOString() } });
  }
  /** Runs an academic save and returns its error text so the open dialog can show it. */
  async function runAcademic(operation: () => Promise<void>): Promise<string | null> {
    setSaving(true);
    try { await operation(); const [w, a, st, pe] = await Promise.all([loadWorkspace(), loadAcademic(), loadStudy(), loadPersonal()]); setWorkspace(w); setAcademic(a); setStudy(st); setPersonal(pe); setError(''); setCodedError(null); return null; }
    catch (e) { return isAppError(e) ? appErrorText(e, t) : e instanceof Error ? e.message : String(e); }
    finally { setSaving(false); }
  }
  async function completeTask(id: string, value: boolean) { await mutate(() => setTaskCompleted(id, value)); }
  async function actFocus(action: 'start' | 'pause' | 'resume' | 'stop' | 'complete', id: string, taskId: string | null = null, duration = 0, breakMinutes = 0, context: FocusContext = {}) {
    if (await mutate(() => focusAction(action, id, taskId, duration, breakMinutes, context))) {
      if (action === 'start' || action === 'resume') pip('FOCUS_START', false);
      if (action === 'stop') pip('FOCUS_END', false);
      if (action === 'complete') pip('FOCUS_END', false);
    }
  }
  if (error && !snapshot) return <div className="fatal"><h1>{t('shell.couldNotOpen')}</h1><p>{error}</p><button onClick={() => window.location.reload()}>{t('shell.tryAgain')}</button></div>;
  if (!snapshot || !workspace || !projects || !challenges || !academic || !study || !personal) return <div className="loading">{t('shell.opening')}</div>;
  if (!snapshot.preferences.onboardingComplete) return <>{error && <div role="alert" className="error-banner">{error}</div>}<Onboarding onDone={(name, visible, engagement) => void update({ ...snapshot, preferences: { ...snapshot.preferences, displayName: name, pipVisible: visible, engagement, onboardingComplete: true } })}/></>;
  const collapsed = snapshot.preferences.sidebarCollapsed || narrow;
  const { activeId, group: activeGroup } = locate(page);
  const scopeOf: Record<string, TaskScope> = { School: 'school', Personal: 'personal', Tasks: 'all', 'Engineering Tasks': 'engineering' };
  const pageForScope = (scope: TaskScope) => scope === 'school' ? 'School' : scope === 'personal' ? 'Personal' : scope === 'engineering' ? 'Engineering Tasks' : 'Tasks';
  const translatedNav = (id: string) => { const key = 'nav.' + id; return key in en ? t(key as TranslationKey) : pageLabel(id); };
  const navButton = (item: NavItem, nested = false) => <button title={translatedNav(item.id)} key={item.id} className={'nav-item ' + (nested ? 'nested ' : '') + (activeId === item.id ? 'active' : '')} aria-current={activeId === item.id ? 'page' : undefined} onClick={() => go(item.id)}><item.icon size={17} strokeWidth={1.8}/><span>{translatedNav(item.id)}</span></button>;
  const courseworkAll = courseworkItems(workspace.tasks, academic);
  const openProject = (id: string, section: 'Overview' | 'Portfolio' = 'Overview') => { setChallengeFocus(null); setChallengeFromCalendar(false); setProjectFocus({ id, section }); setPage('Projects'); };
  const openProjectFromCalendar = (id:string,target:ProjectCalendarTarget) => { setChallengeFocus(null); setProjectFocus({id,section:target.kind==='task'?'Tasks':'Milestones',itemId:target.itemId,fromCalendar:true});setPage('Projects'); };
  const backToCalendar = () => { if(projectFocus?.itemId)setCalendarReturnFocus({kind:projectFocus.section==='Tasks'?'task':'milestone',itemId:projectFocus.itemId});setProjectFocus(null);setPage('Calendar'); };
  const openChallenge = (id: string) => { setProjectFocus(null); setChallengeFromCalendar(false); setChallengeFocus(id); setPage('Weekly Challenges'); };
  const openChallengeFromCalendar = (id:string) => { setProjectFocus(null); setChallengeFromCalendar(true); setChallengeFocus(id); setPage('Weekly Challenges'); };
  const backToCalendarFromChallenge = () => { if(challengeFocus)setCalendarReturnFocus({kind:'challenge',itemId:challengeFocus});setChallengeFromCalendar(false);setChallengeFocus(null);setPage('Calendar'); };
  const viewChallengeOnCalendar = (id:string,date:string) => { setCalendarPosition(p=>({...p,cursor:date,selected:date}));setCalendarReturnFocus({kind:'challenge',itemId:id});setChallengeFromCalendar(false);setChallengeFocus(null);setPage('Calendar'); };
  const openCoursework = (taskId: string) => { const item = itemFor(courseworkAll, taskId); if (!item) return; setStartNewTask(false); setSchoolFocus({ courseId: item.course.id, taskId }); setPage('School'); };
  const startStudy = (c: StudyContext) => { setStartNewTask(false); setSchoolFocus(null); setFocusTask(c.taskId ?? ''); setFocusContext({ courseId: c.courseId ?? null, studyBlockId: c.blockId ?? null }); setPage('Focus Sessions'); };
  const startBlock = (b: StudyBlock) => startStudy({ blockId: b.id, courseId: b.courseId, taskId: b.taskId });
  const openStudyBlock = (blockId: string) => { setStartNewTask(false); setSchoolFocus({ courseId: null, taskId: null, blockId, view: 'study' }); setPage('School'); };
  const openDayItem = (item: Pick<AgendaItem,'kind'|'recordId'> & Partial<Pick<AgendaItem,'date'>>): boolean => {
    const target = commitmentTarget(item,workspace,projects,challenges,academic);
    if (!target) return false;
    switch (target.kind) {
      case 'challenge': openChallenge(target.id); break;
      case 'projectTask': case 'milestone': setChallengeFocus(null); setProjectFocus({id:target.projectId,section:target.kind==='projectTask'?'Tasks':'Milestones',itemId:target.id}); setPage('Projects'); break;
      case 'event': setCalendarPosition(p=>({...p,cursor:target.date!,selected:target.date!})); setCalendarEventId(target.id); setPage('Calendar'); break;
      case 'coursework': openCoursework(target.id); break;
      case 'task': setTaskFocus(target.id); setPage('Tasks'); break;
    }
    return true;
  };
  const courseCode = (id: string | null) => academic.courses.find(c => c.id === id)?.code ?? '';
  const contextText = [courseCode(focusContext.courseId ?? null), study.blocks.find(b => b.id === focusContext.studyBlockId)?.title ?? ''].filter(Boolean).join(' · ');
  const academicLabel = (taskId: string) => academicContext(itemFor(courseworkAll, taskId), t);
  const hidePip = () => void update({ ...snapshot, preferences: { ...snapshot.preferences, pipVisible: false } });
  const crumbParent = activeGroup ? translatedNav(activeGroup.id) : activeId !== page ? translatedNav(activeId) : '';
  return <div className="shell"><aside className={'sidebar ' + (collapsed ? 'collapsed ' : '') + (narrow ? 'narrow' : '')}><div className="sidebar-top"><div className="brand"><span className="brand-mark small">C</span><span className="brand-name">CivilDesk</span></div><button className="icon-button collapse-button" aria-label={collapsed ? t('shell.expand') : t('shell.collapse')} onClick={() => void update({ ...snapshot, preferences: { ...snapshot.preferences, sidebarCollapsed: !collapsed } })}>{collapsed ? <Menu size={18}/> : <ChevronLeft size={18}/>}</button></div>
    <nav aria-label={t('shell.mainNav')}>{mainNav.map(entry => {
      if (!isGroup(entry)) return navButton(entry);
      const isOpen = collapsed || (expanded[entry.id] ?? activeGroup?.id === entry.id);
      return <div className="nav-section" key={entry.id}>{!collapsed && <button className={'nav-item nav-group-toggle ' + (activeGroup?.id === entry.id && !isOpen ? 'has-active' : '')} aria-expanded={isOpen} aria-controls={'nav-' + entry.id} onClick={() => setExpanded(x => ({ ...x, [entry.id]: !isOpen }))}><entry.icon size={17} strokeWidth={1.8}/><span>{translatedNav(entry.id)}</span><ChevronRight className="chevron" size={14}/></button>}{isOpen && <div id={'nav-' + entry.id} role="group" aria-label={translatedNav(entry.id)}>{entry.items.map(item => navButton(item, !collapsed))}</div>}</div>;
    })}</nav>
    <div className="sidebar-bottom"><PipDock snapshot={snapshot} data={workspace} pose={controller.pose} message={controller.messageEvent ? t(pipMessageKey[controller.messageEvent]!) : controller.message} reducedMotion={reducedMotion} collapsed={collapsed} onPip={pip} open={() => go('Pip')}/><div className="utility-nav">{utilityNav.map(item => navButton(item))}</div><div className="account"><span className="avatar">{snapshot.preferences.displayName.charAt(0).toUpperCase() || 'C'}</span><span className="account-name">{snapshot.preferences.displayName}<small>{t('shell.savedHere')}</small></span></div></div></aside>
    <main className="main"><header className="topbar"><nav className="breadcrumb" aria-label={t('shell.breadcrumb')}>{crumbParent && (activeGroup ? <span>{crumbParent}</span> : <button className="crumb-link" onClick={() => go(activeId)}>{crumbParent}</button>)}{crumbParent && <ChevronRight size={14}/>}<strong aria-current="page">{translatedNav(page)}</strong></nav><div className="top-actions">{locale === 'fr-FR' && <button className="soft-button language-return" onClick={() => void setLanguageSettings({ ...languageSettings, englishOverrideDate: localDate() })}>{t('shell.backToEnglish')}</button>}{saving && <span className="save-status" role="status">{t('shell.saving')}</span>}</div></header>{(codedError || error || reminderClaimError || languageError) && <div role="alert" className="error-banner">{codedError ? <LocalizedError error={codedError}/> : error || (reminderClaimError ? t('reminder.claimError', { error: reminderClaimError }) : `${t('shell.languageError')}: ${languageError}`)}</div>}{reminderAlert && <div className="reminder-banner" role="status"><span>{'title' in reminderAlert ? t('reminder.singleAlert', { title: reminderAlert.title }) : t('reminder.multipleAlert', { count: displayNumber(reminderAlert.count, locale) })}</span><button aria-label={t('shell.dismiss')} onClick={() => setReminderAlert(null)}>{t('shell.dismiss')}</button></div>}<div className={'content' + (page === 'Notion' ? ' content-workspace' : '')}>
    {page === 'Calendar' ? <CalendarPage position={calendarPosition} onPositionChange={setCalendarPosition} initialEventId={calendarEventId} returnFocus={calendarReturnFocus} onReturnFocused={()=>setCalendarReturnFocus(null)} openProject={openProjectFromCalendar} openChallenge={openChallengeFromCalendar} data={workspace} projects={projects} challenges={challenges} academic={academic} study={study} personal={personal} openPersonal={openPersonal} openStudyBlock={openStudyBlock} openCoursework={openCoursework} save={async event => mutate(() => saveEvent(event))} remove={async id => { await mutate(() => deleteEvent(id)); }}/>
      : page === 'Notifications' ? <NotificationsPage data={workspace} save={async prefs => { await mutate(() => saveReminderPreferences(prefs)); }}/>
      : page === 'Weekly Challenges' || page === 'Skills' ? <ChallengesPage key={page + (challengeFocus ?? '')} initialChallengeId={challengeFocus} backToCalendar={challengeFromCalendar?backToCalendarFromChallenge:undefined} openCalendar={viewChallengeOnCalendar} openProject={openProject} initialTab={page === 'Skills' ? 'skills' : 'board'} data={challenges} projects={projects} refresh={async()=>{const [c,p]=await Promise.all([loadChallenges(),loadProjects()]);setChallenges(c);setProjects(p)}} saveSettings={saveChallengeSettings} assign={assignWeek} act={async(id,action,options)=>{await challengeAction(id,action,options);if(action==='complete'&&challenges.progress.find(p=>p.challengeId===id)?.status!=='Completed')pip('ENGINEERING_ACCOMPLISHMENT')}} evidence={addChallengeEvidence} removeEvidence={removeChallengeEvidence} link={linkChallengeProject} createProject={async id=>{const existing=challenges.projects.some(p=>p.challengeId===id&&p.createdFromChallenge);const projectId=await createChallengeProject(id);if(!existing)pip('ENGINEERING_ACCOMPLISHMENT');return projectId}}/>
      : page === 'School' ? <SchoolPage key={schoolFocus ? (schoolFocus.taskId ?? schoolFocus.blockId ?? 'focus') : 'school'} data={workspace} academic={academic} study={study} focus={schoolFocus} startStudy={startStudy} startWithNew={startNewTask} onScope={scope => go(pageForScope(scope))} run={runAcademic} ops={{ saveSemester, setActive: setActiveSemester, archiveSemester: setSemesterArchived, saveCourse, archiveCourse: setCourseArchived, saveCoursework, saveBlock: saveStudyBlock, cancelBlock: setStudyBlockCancelled, saveGoal: saveStudyGoal }} save={async (task: TaskInput) => mutate(() => saveTask(task))} remove={async id => { await mutate(() => deleteTask(id)); }} complete={completeTask} startFocus={id => { setFocusTask(id); go('Focus Sessions'); }}/>
      : page === 'Personal' ? <PersonalPage data={workspace} personal={personal} today={localDate()} tab={personalTab} onTab={setPersonalTab} ops={personalOps} run={runAcademic} startWithNew={startNewTask} onScope={scope => go(pageForScope(scope))} save={async (task: TaskInput) => mutate(() => saveTask(task))} remove={async id => { await mutate(() => deleteTask(id)); }} complete={completeTask} startFocus={id => { setFocusTask(id); go('Focus Sessions'); }} onProgress={() => controller.react('HABIT_PROGRESS')}/>
      : page in scopeOf ? <TasksPage data={workspace} scope={scopeOf[page]!} startWithNew={startNewTask} initialTaskId={taskFocus} onScope={scope => go(pageForScope(scope))} save={async (task: TaskInput) => mutate(() => saveTask(task))} remove={async id => { await mutate(() => deleteTask(id)); }} complete={completeTask}/>
      : page === 'Projects' || page === 'Engineering Journal' ? <ProjectsPage key={page + (projectFocus?.id ?? '') + (projectFocus?.section ?? '')} initialProjectId={projectFocus?.id} initialSection={projectFocus?.section} initialItemId={projectFocus?.itemId} backToCalendar={projectFocus?.fromCalendar?backToCalendar:undefined} openChallenge={openChallenge} data={projects} workspace={workspace} saveProject={p=>mutate(()=>saveProject(p))} saveMilestone={m=>mutate(()=>saveMilestone(m))} completeMilestone={async(id,value)=>{await mutate(()=>setMilestoneCompleted(id,value))}} deleteItem={async(kind,id)=>{await mutate(()=>deleteProjectItem(kind,id))}} associateTask={async(taskId,projectId)=>{await mutate(()=>associateTask(taskId,projectId))}} saveTask={t=>mutate(()=>saveTask(t))} completeTask={completeTask} saveFile={f=>mutate(()=>saveProjectFile(f))} openFile={async id=>{try{await openProjectFile(id)}catch(e){setError(String(e))}}} saveJournal={j=>mutate(()=>saveJournalEntry(j))} challenges={challenges} refresh={async()=>{await mutate(async()=>{})}}/>
      : page === 'Focus Sessions' ? <FocusPage data={workspace} initialTaskId={focusTask} initialContext={focusContext} contextText={contextText} courseLabel={courseCode} taskLabel={academicLabel} defaults={async (d, b) => mutate(() => setFocusDefaults(d, b))} action={actFocus}/>
      : page === 'Notion' ? <NotionWorkspace onBack={() => go('Settings')}/>
      : page === 'Notes' ? <NotesPage key={noteFocus ?? 'notes'} initialNoteId={noteFocus} openConcept={openConcept}/>
      : page === 'Knowledge Map' ? <KnowledgeMapPage key={mapFocus?.kind + ':' + mapFocus?.id} initialNode={mapFocus} openNote={openNote}/>
      : page === 'Settings' ? <Settings snapshot={snapshot} update={next => void update(next)} openNotion={() => go('Notion')}/>
      : page === 'Pip' ? <div className="page-panel"><PipTabs current="Pip" goTo={go}/><h1>Pip</h1><p>{t('pip.intro')}</p>{snapshot.preferences.pipVisible ? <div className="pip-page"><PipCard snapshot={snapshot} data={workspace} pose={controller.pose} message={controller.messageEvent ? t(pipMessageKey[controller.messageEvent]!) : controller.message} reducedMotion={reducedMotion} onPip={pip} onHide={hidePip}/></div> : <div className="empty-state"><h2>{t('pip.breakTitle')}</h2><p>{t('pip.breakHelp')}</p><button className="primary-button" onClick={() => void update({ ...snapshot, preferences: { ...snapshot.preferences, pipVisible: true } })}>{t('pip.show')}</button></div>}</div>
      : page === 'Customization' ? <CustomizationPage data={workspace} goTo={go} state={controller.pose} reducedMotion={reducedMotion} equip={async (id, equipped) => { await mutate(() => equipCosmetic(id, equipped)); }}/>
      : page === 'Achievements' ? <AchievementsPage data={workspace} goTo={go}/>
      : page === 'About and Updates' ? <div className="page-panel"><h1>{t('about.title')}</h1><p>{t('about.intro')}</p><div className="roadmap"><h2>{t('about.available')}</h2><p>{t('about.features')}</p></div></div>
      : <MyDay personal={personal} personalOps={personalOps} run={runAcademic} openPersonal={openPersonal} onProgress={() => controller.react('HABIT_PROGRESS')} name={snapshot.preferences.displayName} academic={academic} study={study} openCoursework={openCoursework} openStudyBlock={openStudyBlock} startBlock={startBlock} data={workspace} projects={projects} challenges={challenges} complete={completeTask} goTo={go} openItem={openDayItem} newTask={() => { setStartNewTask(true); setPage('Tasks'); }} startFocus={id => { setFocusTask(id ?? ''); go('Focus Sessions'); }}/>}
  </div></main></div>;
}

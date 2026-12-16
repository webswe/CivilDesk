import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { addDays } from './domain/dates';
import { calendarAssignments, compareAssignments, localCourseKey, monthDays, shiftMonth, sourceCourseKey, upcomingAssignments, weekDays, type CalendarAssignment } from './domain/assignmentCalendar';
import { brightspaceAssignments, brightspaceCancel, brightspaceCourseMode, type AssignmentSnapshot, type BrightspaceCourseMode } from './services/brightspace';
import { localDate } from './domain/scheduling';
import type { AcademicData } from './services/academic';
import type { WorkspaceData } from './services/workspace';
import { useLanguage } from './i18n/LanguageProvider';
import { displayDate, displayNumber, displayTime } from './i18n/format';
import './assignment-calendar.css';

type View = 'month' | 'week' | 'upcoming';
interface Props { data: WorkspaceData; academic: AcademicData; active: boolean; requestedCourse: string | null; onOpenCourse: (key: string) => void; onOpenLocalAssignment: (taskId: string) => void; onPlanLocal: (item: CalendarAssignment) => void }
const today = () => localDate(new Date());
const palette = ['#c58d9b', '#a98bd0', '#7aa7d2', '#74b8a2', '#cdb078', '#cf8b7a'];
const courseColor = (key: string) => palette[[...key].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % palette.length]!;
export function AssignmentCalendar({ data, academic, active, requestedCourse, onOpenCourse, onOpenLocalAssignment, onPlanLocal }: Props) {
  const { locale, t } = useLanguage();
  const sourceLabel = (item: CalendarAssignment) => t(item.source === 'local' ? 'assign.localSource' : 'assign.syntheticSource');
  const deadlineLabel = (item: CalendarAssignment) => {
    const due = item.deadline;
    if (!due) return t('assign.noDue');
    return `${displayDate(due.date, locale)}${due.time ? ' ' + t('assign.at', { time: displayTime(due.time, locale) }) : ' · ' + t('assign.dateOnly')}${due.zone === 'unverified' ? ' · ' + t('assign.zoneUnverified') : due.zone === 'offset' ? ' · ' + t('assign.sourceOffset') : ''}`;
  };
  const [snapshot, setSnapshot] = useState<AssignmentSnapshot | null>(null);
  const [mode, setMode] = useState<BrightspaceCourseMode | null>(null);
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(today);
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [previewDate, setPreviewDate] = useState('');
  const [previewTime, setPreviewTime] = useState('');
  const [previewMinutes, setPreviewMinutes] = useState(45);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => { let mounted = true; void brightspaceCourseMode().then(value => { if (mounted) setMode(value); }).catch(() => { if (mounted) setMode('unavailable'); }); return () => { mounted = false; }; }, []);
  useEffect(() => { const change = () => setOffline(!navigator.onLine); window.addEventListener('online', change); window.addEventListener('offline', change); return () => { window.removeEventListener('online', change); window.removeEventListener('offline', change); }; }, []);
  useEffect(() => { if (requestedCourse) setSelectedCourses([requestedCourse]); }, [requestedCourse]);
  const all = useMemo(() => calendarAssignments(data, academic, snapshot), [data, academic, snapshot]);
  const visible = useMemo(() => all.filter(item => !selectedCourses.length || selectedCourses.includes(item.courseKey)).sort(compareAssignments), [all, selectedCourses]);
  const courses = useMemo(() => [
    ...academic.courses.filter(c => !c.archived).map(c => ({ key: localCourseKey(c.id), label: `${c.code} · ${c.name}`, source: t('assign.localTag') })),
    ...(snapshot?.courses ?? []).map(c => ({ key: sourceCourseKey(snapshot!.portalOrigin, c.id), label: `${c.code || c.id} · ${c.name}`, source: t('assign.syntheticTag') })),
  ], [academic.courses, snapshot, t]);
  const days = view === 'week' ? weekDays(cursor) : monthDays(cursor);
  const chosen = all.find(item => item.key === selectedItem) ?? null;
  const preview = chosen?.source === 'synthetic' && previewKey === chosen.key;
  const dayItems = visible.filter(item => item.deadline?.date === selectedDay);
  const unscheduled = visible.filter(item => !item.deadline);
  const upcoming = upcomingAssignments(visible, today());
  const warnings = snapshot?.results.filter(r => r.error || r.completeness?.status !== 'below_page_size_boundary') ?? [];
  const refresh = async () => {
    if (busy || offline || !mode || mode === 'unavailable') return;
    setBusy(true); setError('');
    try { const next = await brightspaceAssignments(); setSnapshot(next); }
    catch { setError('assignmentRefreshFailed'); }
    finally { setBusy(false); }
  };
  const step = (delta: number) => { const next = view === 'week' ? addDays(cursor, delta * 7) : shiftMonth(cursor, delta); setCursor(next); setSelectedDay(next); };
  const card = (item: CalendarAssignment) => <button key={item.key} className={`assignment-card ${item.source}`} style={{ borderLeftColor: courseColor(item.courseKey) }} onClick={() => setSelectedItem(item.key)}><strong>{item.title}</strong><small>{item.courseCode || item.courseName} · {sourceLabel(item)}</small><span>{deadlineLabel(item)}</span></button>;
  return <section className="assignment-calendar" hidden={!active} aria-label={t('assign.calendar')}>
    <header className="assignment-head"><div><span className="classes-eyebrow">{t('assign.eyebrow')}</span><h2>{t('assign.calendar')}</h2><p>{t('assign.intro')}</p></div><div className="button-row">{mode !== 'unavailable' && <button className="soft-button" onClick={() => void refresh()} disabled={busy || offline || !mode}><RefreshCw size={15}/> {t(busy ? 'classes.refreshing' : 'classes.refresh')}</button>}{busy && <button className="soft-button" onClick={() => void brightspaceCancel()}>{t('classes.cancel')}</button>}</div></header>
    <p className="assignment-status" role="status">{offline ? t('assign.offline') : mode === 'unavailable' ? t('assign.unavailable') : busy ? t('assign.loading') : error && snapshot ? t('assign.stale') : snapshot ? t('assign.retrieved', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(snapshot.retrievedAtMs)) }) : t('assign.localAvailable')}</p>
    {error && <p className="classes-error" role="alert">{error === 'assignmentRefreshFailed' ? t('assign.refreshError') : error}</p>}
    {snapshot?.limitedCourseCount && <p className="assignment-warning">{t('assign.firstTwelve')}</p>}
    {warnings.map(w => <p className="assignment-warning" key={w.courseId}>{snapshot?.courses.find(c => c.id === w.courseId)?.name || w.courseId}: {w.error || t(w.completeness?.status === 'potentially_truncated' ? 'assign.truncated' : 'assign.unknownCompleteness')}</p>)}
    <div className="assignment-layout"><aside className="assignment-filters"><h3>{t('assign.classes')}</h3><button className="text-link" onClick={() => setSelectedCourses([])}>{t('assign.clearFilters')}</button>{courses.map(course => <label key={course.key}><input type="checkbox" checked={selectedCourses.includes(course.key)} onChange={e => setSelectedCourses(old => e.target.checked ? [...old, course.key] : old.filter(k => k !== course.key))}/><i className="assignment-color" style={{ background: courseColor(course.key) }} aria-hidden="true"/><span>{course.label}<small>{course.source}</small></span></label>)}</aside>
      <div className="assignment-main"><div className="assignment-toolbar"><div className="button-row"><button className="icon-button" aria-label={t('assign.previous')} onClick={() => step(-1)}><ChevronLeft size={17}/></button><button className="soft-button" onClick={() => { setCursor(today()); setSelectedDay(today()); }}>{t('assign.today')}</button><button className="icon-button" aria-label={t('assign.next')} onClick={() => step(1)}><ChevronRight size={17}/></button><strong>{view === 'week' ? `${displayDate(days[0]!, locale, { month: 'short', day: 'numeric' })} – ${displayDate(days[6]!, locale, { month: 'short', day: 'numeric' })}` : displayDate(cursor, locale, { month: 'long', year: 'numeric' })}</strong></div><div className="button-row">{(['month', 'week', 'upcoming'] as const).map(v => <button key={v} className={view === v ? 'primary-button' : 'soft-button'} aria-pressed={view === v} onClick={() => { setView(v); if (v !== 'upcoming') setCursor(selectedDay); }}>{t(({ month: 'assign.month', week: 'assign.week', upcoming: 'assign.upcoming' } as const)[v])}</button>)}</div></div>
        {view === 'upcoming' ? <section><h3>{t('assign.upcomingTitle')}</h3>{upcoming.length ? <div className="assignment-list">{upcoming.map(card)}</div> : <p className="classes-empty">{t('assign.noUpcoming')}</p>}</section> : <><div className={`assignment-days ${view}`}><div className="assignment-weekdays">{weekDays(cursor).map(d => <span key={d}>{displayDate(d, locale, { weekday: 'short' })}</span>)}</div><div className="assignment-cells">{days.map(day => { const items = visible.filter(item => item.deadline?.date === day); return <button key={day} className={`assignment-day ${day === selectedDay ? 'selected' : ''} ${view === 'month' && day.slice(0, 7) !== cursor.slice(0, 7) ? 'other-month' : ''}`} onClick={() => setSelectedDay(day)} aria-label={t(items.length === 1 ? 'assign.dayLabelOne' : 'assign.dayLabelMany', { date: displayDate(day, locale), count: displayNumber(items.length, locale) })}><strong>{displayNumber(Number(day.slice(8)), locale)}</strong>{items.slice(0, view === 'week' ? 5 : 2).map(item => <span className={`assignment-chip ${item.source}`} style={{ background: `color-mix(in srgb, ${courseColor(item.courseKey)} 45%, #30252d)` }} key={item.key}>{item.title}</span>)}{items.length > (view === 'week' ? 5 : 2) && <small>{t('assign.more', { count: displayNumber(items.length - (view === 'week' ? 5 : 2), locale) })}</small>}</button>; })}</div></div><section><h3>{displayDate(selectedDay, locale)}</h3>{dayItems.length ? <div className="assignment-list">{dayItems.map(card)}</div> : <p className="classes-empty">{t('assign.noDay')}</p>}</section></>}
        <section><h3>{t('assign.unscheduled')}</h3><p className="assignment-note">{t('assign.unscheduledHelp')}</p>{unscheduled.length ? <div className="assignment-list">{unscheduled.map(card)}</div> : <p className="classes-empty">{t('assign.noUnscheduled')}</p>}</section>
      </div></div>
    {chosen && <div className="assignment-detail" role="dialog" aria-label={t('assign.details')}><button className="text-link" onClick={() => { setSelectedItem(null); setPreviewKey(null); }}><ChevronLeft size={15}/> {t('assign.back')}</button><h3>{chosen.title}</h3><p>{chosen.courseName} · {chosen.courseCode || t('classes.codeUnavailable')}</p><dl><dt>{t('assign.source')}</dt><dd>{sourceLabel(chosen)}</dd><dt>{t('assign.due')}</dt><dd>{deadlineLabel(chosen)}</dd>{chosen.status && <><dt>{t('assign.sourceStatus')}</dt><dd>{chosen.status}</dd></>}{chosen.description && <><dt>{t('assign.description')}</dt><dd>{chosen.description}</dd></>}</dl><div className="button-row"><button className="soft-button" onClick={() => { onOpenCourse(chosen.courseKey); setSelectedItem(null); }}>{t('assign.openClass')}</button>{chosen.taskId && <button className="soft-button" onClick={() => onOpenLocalAssignment(chosen.taskId!)}>{t('assign.openLocal')}</button>}<button className="primary-button" onClick={() => { if (chosen.source === 'local') onPlanLocal(chosen); else { setPreviewKey(chosen.key); setPreviewDate(''); setPreviewTime(''); setPreviewMinutes(45); } }}>{t('assign.plan')}</button></div>
      {preview && <section className="assignment-plan-preview" aria-label={t('assign.preview')}><h4>{t('assign.previewTitle')}</h4><p>{t('assign.previewHelp')}</p><p><strong>{chosen.courseCode || chosen.courseName}</strong> · {chosen.title}</p><p>{t('assign.duePreview', { due: deadlineLabel(chosen) })}</p><div className="assignment-plan-fields"><label>{t('assign.studyDate')}<input type="date" value={previewDate} onChange={e => setPreviewDate(e.target.value)}/></label><label>{t('assign.studyTime')}<input type="time" value={previewTime} onChange={e => setPreviewTime(e.target.value)}/></label><label>{t('assign.duration')}<input type="number" min={5} max={480} step={5} value={previewMinutes} onChange={e => setPreviewMinutes(Number(e.target.value))}/></label></div>{previewDate && previewTime && previewMinutes >= 5 && previewMinutes <= 480 && <p role="status">{t('assign.previewStatus', { date: locale === 'en-US' ? previewDate : displayDate(previewDate, locale), time: locale === 'en-US' ? previewTime : displayTime(previewTime, locale), minutes: displayNumber(previewMinutes, locale) })}</p>}<button className="soft-button" onClick={() => setPreviewKey(null)}>{t('assign.closePreview')}</button></section>}
    </div>}
  </section>;
}

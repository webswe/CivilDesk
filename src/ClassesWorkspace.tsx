import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import { brightspaceAnnouncements, brightspaceCancel, brightspaceCourseMode, brightspaceCourses, brightspaceGrades, type BrightspaceAnnouncement, type BrightspaceGradeItem, type BrightspaceCourseMode, type BrightspaceCourseSnapshot, type ClassSnapshot } from './services/brightspace';
import type { Course } from './services/academic';
import { ClassInformation } from './ClassInformation';
import { useLanguage } from './i18n/LanguageProvider';
import './classes.css';

const colors = ['#c58d9b', '#a98bd0', '#7aa7d2', '#74b8a2', '#cdb078', '#cf8b7a'];
const courseKey = (portal: string, id: string) => `${portal}\u0000${id}`;
const display = (value: string, fallback: string) => value.trim() || fallback;

interface Props { localCourses: Course[]; onOpenLocal: (id: string) => void; onOpenCalendar?: (courseKey: string) => void; requestedCourse?: string | null; active: boolean }

export function ClassesWorkspace({ localCourses, onOpenLocal, onOpenCalendar, requestedCourse, active }: Props) {
  const { locale, t } = useLanguage();
  const [snapshot, setSnapshot] = useState<BrightspaceCourseSnapshot | null>(null);
  const [mode, setMode] = useState<BrightspaceCourseMode | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [gradeSnapshot, setGradeSnapshot] = useState<ClassSnapshot<BrightspaceGradeItem> | null>(null);
  const [announcementSnapshot, setAnnouncementSnapshot] = useState<ClassSnapshot<BrightspaceAnnouncement> | null>(null);
  const [gradeBusy, setGradeBusy] = useState(false);
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [announcementError, setAnnouncementError] = useState('');
  useEffect(() => { if (requestedCourse) setSelected(requestedCourse); }, [requestedCourse]);
  useEffect(() => {
    if (!requestedCourse || snapshot || !mode || mode === 'unavailable' || offline) return;
    let mounted = true;
    void brightspaceCourses().then(value => { if (mounted) setSnapshot(value); }).catch(() => { if (mounted) setError('selectedSampleFailed'); });
    return () => { mounted = false; };
  }, [requestedCourse, snapshot, mode, offline]);
  useEffect(() => { const update = () => setOffline(!navigator.onLine); window.addEventListener('online', update); window.addEventListener('offline', update); return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); }; }, []);
  useEffect(() => { let active = true; void brightspaceCourseMode().then(value => { if (active) setMode(value); }).catch(() => { if (active) setMode('unavailable'); }); return () => { active = false; }; }, []);
  const courses = useMemo(() => snapshot?.courses ?? [], [snapshot]);
  const current = selected && snapshot ? courses.find(c => courseKey(snapshot.portalOrigin, c.id) === selected) : null;
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return { remote: courses.filter(c => [c.name, c.code, c.semester_name].some(v => v.toLocaleLowerCase().includes(term))), local: localCourses.filter(c => [c.name, c.code].some(v => v.toLocaleLowerCase().includes(term))) };
  }, [courses, localCourses, query]);
  const refresh = async () => {
    if (busy || offline || !mode || mode === 'unavailable') return;
    setBusy(true); setError('');
    try {
      const next = await brightspaceCourses();
      setSnapshot(next);
      setSelected(old => old && next.courses.some(c => courseKey(next.portalOrigin, c.id) === old) ? old : null);
    } catch (reason) {
      // Rust returns fixed, sanitized messages. Keep unknown failures private.
      setError(typeof reason === 'string' ? reason : 'refreshFailed');
    } finally { setBusy(false); }
  };
  const mergePages = <T,>(previous: ClassSnapshot<T> | null, next: ClassSnapshot<T>): ClassSnapshot<T> => ({
    ...next, results: next.results.map(result => {
      const old = previous?.portalOrigin === next.portalOrigin ? previous.results.find(r => r.courseId === result.courseId && r.retrievedAtMs !== null) : null;
      return result.error && old ? { ...result, items: old.items, retrievedAtMs: old.retrievedAtMs } : result;
    }),
  });
  const refreshGrades = async () => {
    if (gradeBusy || offline) return;
    setGradeBusy(true); setGradeError('');
    try { const next = await brightspaceGrades(); setGradeSnapshot(old => mergePages(old, next)); }
    catch { setGradeError('gradesRefreshFailed'); }
    finally { setGradeBusy(false); }
  };
  const refreshAnnouncements = async () => {
    if (announcementBusy || offline) return;
    setAnnouncementBusy(true); setAnnouncementError('');
    try { const next = await brightspaceAnnouncements(); setAnnouncementSnapshot(old => mergePages(old, next)); }
    catch { setAnnouncementError('announcementsRefreshFailed'); }
    finally { setAnnouncementBusy(false); }
  };
  return <section className="classes-workspace" hidden={!active} aria-label={t('classes.workspace')}>
    {current && snapshot ? <ClassInformation key={selected} course={current} portal={snapshot.portalOrigin} mode={snapshot.mode} offline={offline} onBack={() => setSelected(null)} onOpenCalendar={onOpenCalendar} grades={{ snapshot: gradeSnapshot, busy: gradeBusy, error: gradeError === 'gradesRefreshFailed' ? t('classes.gradesError') : gradeError, refresh: refreshGrades }} announcements={{ snapshot: announcementSnapshot, busy: announcementBusy, error: announcementError === 'announcementsRefreshFailed' ? t('classes.announcementsError') : announcementError, refresh: refreshAnnouncements }}/> : <>
      <div className="classes-title"><div><span className="classes-eyebrow">{t('classes.eyebrow')}</span><h2>{t('classes.title')}</h2><p>{t('classes.intro')}</p></div><div className="classes-actions">{mode !== 'unavailable' && <button className="soft-button" onClick={() => void refresh()} disabled={busy || offline || !mode}><RefreshCw size={15}/> {t(busy ? 'classes.refreshing' : 'classes.refresh')}</button>}{busy && <button className="soft-button" onClick={() => void brightspaceCancel()}><X size={14}/> {t('classes.cancel')}</button>}</div></div>
      <div className="classes-status" role="status">{offline ? t('classes.offline') : mode === 'unavailable' ? t('classes.unavailable') : !mode ? t('classes.checking') : busy ? t('classes.loading') : error && snapshot ? t('classes.refreshFailed') : snapshot ? t('classes.retrieved', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(snapshot.retrievedAtMs)), result: t(snapshot.complete ? 'classes.complete' : 'classes.incomplete') }) : t('classes.notLoaded')}</div>
      {error && <p className="classes-error" role="alert">{error === 'selectedSampleFailed' ? t('classes.selectedFailed') : error === 'refreshFailed' ? t('classes.refreshError') : error}</p>}
      {snapshot?.warnings.map((warning, index) => <p className="classes-error" key={index}>{warning}</p>)}
      <label className="classes-search"><Search size={16}/><span className="sr-only">{t('classes.search')}</span><input aria-label={t('classes.search')} value={query} onChange={e => setQuery(e.target.value)} placeholder={t('classes.searchPlaceholder')}/></label>
      <div className="classes-columns"><section aria-labelledby="sample-classes-heading"><div className="classes-section-heading"><h3 id="sample-classes-heading">{t('classes.brightspaceCourses')}</h3><span className="classes-source">{t(mode === 'unavailable' ? 'classes.unavailableTag' : 'classes.syntheticTag')}</span></div>
        {!snapshot ? <div className="classes-empty">{t(mode === 'unavailable' ? 'classes.discoveryReserved' : 'classes.refreshToLoad')}</div> : filtered.remote.length ? <div className="classes-grid">{filtered.remote.map((c, index) => <button className="classes-card" key={courseKey(snapshot.portalOrigin, c.id)} onClick={() => setSelected(courseKey(snapshot.portalOrigin, c.id))}><span className="classes-card-top"><span className="classes-swatch" style={{ background: colors[index % colors.length] }}/><span className="classes-code">{display(c.code, t('classes.codeUnavailable'))}</span><ChevronRight size={16}/></span><strong>{display(c.name, t('classes.untitledCourse'))}</strong><span className="classes-term">{display(c.semester_name, t('classes.termUnavailable'))}{!c.can_access ? ' · ' + t('classes.accessUnavailable') : ''}</span><span className="classes-card-source">{t('classes.syntheticId', { id: c.id })}</span></button>)}</div> : <div className="classes-empty">{t(courses.length ? 'classes.noSampleMatch' : 'classes.emptySample')}</div>}
      </section><section aria-labelledby="local-classes-heading"><div className="classes-section-heading"><h3 id="local-classes-heading">{t('classes.localCourses')}</h3><span className="classes-source">CivilDesk</span></div>{filtered.local.length ? <div className="classes-local-list">{filtered.local.map(c => <button key={c.id} onClick={() => onOpenLocal(c.id)}><span className="classes-swatch" style={{ background: c.color || colors[0] }}/><span><strong>{c.code}</strong><small>{c.name}</small></span><ChevronRight size={15}/></button>)}</div> : <div className="classes-empty">{t(localCourses.length ? 'classes.noLocalMatch' : 'classes.noLocal')}</div>}</section></div>
    </>}
  </section>;
}

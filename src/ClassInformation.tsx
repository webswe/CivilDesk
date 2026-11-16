import { useState } from 'react';
import { ChevronLeft, RefreshCw, X } from 'lucide-react';
import { brightspaceCancel, type BrightspaceAnnouncement, type BrightspaceCourse, type BrightspaceGradeItem, type ClassSnapshot } from './services/brightspace';
import { useLanguage } from './i18n/LanguageProvider';
import { displayNumber } from './i18n/format';

type Kind = 'overview' | 'grades' | 'announcements';
interface Feed<T> { snapshot: ClassSnapshot<T> | null; busy: boolean; error: string; refresh: () => Promise<void> }
interface Props {
  course: BrightspaceCourse; portal: string; mode: 'demo' | 'synthetic_cli'; offline: boolean;
  onBack: () => void; onOpenCalendar?: (courseKey: string) => void;
  grades: Feed<BrightspaceGradeItem>; announcements: Feed<BrightspaceAnnouncement>;
}
const display = (value: string, fallback: string) => value.trim() || fallback;
export function ClassInformation({ course, portal, mode, offline, onBack, onOpenCalendar, grades, announcements }: Props) {
  const { locale, t } = useLanguage();
  const source = () => t(mode === 'demo' ? 'classes.fictional' : 'classes.fixture');
  const stamp = (ms: number) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
  const [view, setView] = useState<Kind>('overview');
  const selected = view === 'grades' ? grades : view === 'announcements' ? announcements : null;
  const page = selected?.snapshot?.portalOrigin === portal ? selected.snapshot.results.find(r => r.courseId === course.id) : null;
  const hasResult = page?.retrievedAtMs != null;
  return <article className="classes-detail">
    <button className="text-link" onClick={onBack}><ChevronLeft size={15}/> {t('classes.back')}</button>
    <span className="classes-eyebrow">{t('classes.syntheticClass')}</span>
    <h2>{display(course.name, t('classes.untitledCourse'))}</h2>
    <p className="classes-detail-code">{display(course.code, t('classes.codeUnavailable'))} · {display(course.semester_name, t('classes.termUnavailable'))}</p>
    <nav className="classes-detail-tabs" aria-label={t('classes.information')}>
      {(['overview', 'grades', 'announcements'] as const).map(tab => <button key={tab} className={view === tab ? 'primary-button' : 'soft-button'} aria-current={view === tab ? 'page' : undefined} onClick={() => setView(tab)}>{t(({ overview: 'classes.overview', grades: 'classes.grades', announcements: 'classes.announcements' } as const)[tab])}</button>)}
      {onOpenCalendar && <button className="soft-button" onClick={() => onOpenCalendar(`synthetic:${portal}\u0000${course.id}`)}>{t('classes.assignments')}</button>}
    </nav>
    {view === 'overview' ? <section aria-label={t('classes.overview')}><div className="classes-detail-meta">
      <div><span>{t('classes.source')}</span><strong>{source()}</strong></div><div><span>{t('classes.courseId')}</span><strong>{course.id}</strong></div>
      <div><span>{t('classes.portal')}</span><strong>{portal} ({t('classes.syntheticSuffix')})</strong></div><div><span>{t('classes.accessFlag')}</span><strong>{t(course.can_access ? 'classes.availableSample' : 'classes.unavailableSample')}</strong></div>
      <div><span>{t('classes.sourceStatus')}</span><strong>{t(course.is_active ? 'classes.active' : 'classes.inactive')}</strong></div>{course.is_new_enrollment && <div><span>{t('classes.enrollment')}</span><strong>{t('classes.newEnrollment')}</strong></div>}
      {course.start_date && <div><span>{t('classes.sourceStart')}</span><strong>{course.start_date}</strong></div>}{course.end_date && <div><span>{t('classes.sourceEnd')}</span><strong>{course.end_date}</strong></div>}
    </div><p className="classes-info-note">{t('classes.readOnly')}</p></section> : <section className="classes-feed" aria-label={t('classes.feedFor', { kind: t(view === 'grades' ? 'classes.grades' : 'classes.announcements'), name: course.name })}>
      <div className="classes-feed-head"><div><h3>{t(view === 'grades' ? 'classes.grades' : 'classes.announcements')}</h3><p>{t('classes.sourceCourse', { source: source(), id: course.id })}</p></div>
        <div className="classes-actions"><button className="soft-button" onClick={() => void selected?.refresh()} disabled={selected?.busy || offline}><RefreshCw size={15}/> {t(selected?.busy ? 'classes.refreshing' : 'classes.refresh')}</button>{selected?.busy && <button className="soft-button" onClick={() => void brightspaceCancel()}><X size={14}/> {t('classes.cancel')}</button>}</div></div>
      <p className="classes-status" role="status">{offline ? t('classes.offlineDetail') : selected?.busy ? t('classes.loadingFeed', { kind: view === 'grades' ? t('classes.grades').toLowerCase() : t('classes.announcements').toLowerCase() }) : selected?.error || page?.error ? t('classes.feedStale') : hasResult ? t('classes.lastRetrieval', { date: stamp(page!.retrievedAtMs!) }) : t('classes.refreshFeed', { kind: view === 'grades' ? t('classes.grades').toLowerCase() : t('classes.announcements').toLowerCase() })}</p>
      {hasResult && (offline || selected?.error || page?.error) && <p className="classes-info-note">{t('classes.lastForClass', { date: stamp(page!.retrievedAtMs!) })}</p>}
      {selected?.error && <p className="classes-error" role="alert">{selected.error}</p>}{page?.error && <p className="classes-error" role="alert">{page.error}</p>}
      {selected?.snapshot?.limitedCourseCount && <p className="classes-error">{t('classes.firstTwelve')}</p>}
      {hasResult && <p className="classes-info-note">{t(view === 'grades' ? 'classes.completenessGrades' : 'classes.completenessAnnouncements')}</p>}
      {view === 'grades' && page && !page.error && page.items.length === 0 && <p className="classes-empty">{t('classes.noGrades')}</p>}
      {view === 'announcements' && page && !page.error && page.items.length === 0 && <p className="classes-empty">{t('classes.noAnnouncements')}</p>}
      {view === 'grades' && page && <div className="classes-feed-list">{(page.items as BrightspaceGradeItem[]).map((item, index) => <article className="classes-feed-card" key={`${course.id}:${index}`}>
        <h4>{item.label}</h4><p className="classes-feed-source">{t('classes.displayOrder', { source: source(), count: displayNumber(index + 1, locale) })}</p>
        <dl><div><dt>{t('classes.displayedGrade')}</dt><dd>{item.displayed_grade ?? t('classes.notShownGrade')}</dd></div><div><dt>{t('classes.displayedPoints')}</dt><dd>{item.displayed_points ?? t('classes.notShownPoints')}</dd></div><div><dt>{t('classes.displayedWeight')}</dt><dd>{item.displayed_weight ?? t('classes.notShown')}</dd></div><div><dt>{t('classes.feedback')}</dt><dd>{t(item.feedback_availability === 'present' ? 'classes.feedbackPresent' : item.feedback_availability === 'none' ? 'classes.noFeedback' : 'classes.availabilityUnknown')}</dd></div></dl>
      </article>)}</div>}
      {view === 'announcements' && page && <div className="classes-feed-list">{(page.items as BrightspaceAnnouncement[]).map(item => <article className="classes-feed-card" key={`${portal}:${course.id}:${item.announcement_id}`}>
        <h4>{item.title}</h4><p className="classes-feed-source">{t('classes.announcementId', { source: source(), id: item.announcement_id })}</p>
        <p className="classes-announcement-body">{item.body ?? t('classes.noBody')}</p><p className="classes-info-note">{t('classes.publicationUnknown')}</p>
      </article>)}</div>}
    </section>}
  </article>;
}

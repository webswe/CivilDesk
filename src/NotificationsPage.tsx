import { useState } from 'react';
import { useLanguage } from './i18n/LanguageProvider';
import { displayTime } from './i18n/format';
import { reminderCandidates, type ReminderPreferences } from './services/calendar';
import type { WorkspaceData } from './services/workspace';

export function NotificationsPage({ data, save }: { data: WorkspaceData; save: (p: ReminderPreferences) => Promise<void> }) {
  const { t, locale } = useLanguage();
  const [draft, setDraft] = useState(data.reminderPreferences);
  const now = Date.now();
  const items = reminderCandidates(data, now);
  const overdue = items.filter(item => item.dueAtMs < now);
  const upcoming = items.filter(item => item.dueAtMs >= now);
  const stamp = (value: number) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  const list = (entries: typeof items) => <ul className="simple-list">{entries.map(item => <li key={item.kind + item.id}><span>{item.title}<small>{t(item.kind === 'task' ? 'reminder.taskDeadline' : 'reminder.calendarEvent')}</small></span><small>{stamp(item.dueAtMs)}</small></li>)}</ul>;
  return <div className="page-panel wide-panel">
    <h1>{t('reminder.title')}</h1><p>{t('reminder.intro')}</p>
    <div className="setting-group"><h2>{t('reminder.preferences')}</h2>
      <label className="setting-row"><span><strong>{t('reminder.enable')}</strong><small>{t('reminder.enableHelp')}</small></span><input type="checkbox" checked={draft.enabled} onChange={event => setDraft({ ...draft, enabled: event.target.checked })}/></label>
      <div className="form-grid"><label>{t('reminder.quietStart')}<input type="time" value={draft.quietStart} onChange={event => setDraft({ ...draft, quietStart: event.target.value })}/></label><label>{t('reminder.quietEnd')}<input type="time" value={draft.quietEnd} onChange={event => setDraft({ ...draft, quietEnd: event.target.value })}/></label></div>
      <p className="quiet-note">{t('reminder.quietRange', { start: displayTime(draft.quietStart, locale), end: displayTime(draft.quietEnd, locale) })}</p>
      <button className="primary-button" onClick={() => void save(draft)}>{t('reminder.save')}</button>
    </div>
    <div className="reminder-columns"><section><h2>{t('reminder.upcoming')}</h2>{upcoming.length ? list(upcoming) : <p>{t('reminder.upcomingEmpty')}</p>}</section><section><h2>{t('reminder.overdue')}</h2>{overdue.length ? list(overdue) : <p>{t('reminder.overdueEmpty')}</p>}</section></div>
  </div>;
}

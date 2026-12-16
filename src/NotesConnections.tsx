import { useLanguage } from './i18n/LanguageProvider';
import { useEffect, useState } from 'react';
import type { Note } from './services/notes';
import { addConceptLink, addNoteLink, createConcept, loadKnowledge, removeConceptLink, removeNoteLink, type KnowledgeData } from './services/knowledge';
import { neighbors, shortId } from './domain/knowledge';

export function NotesConnections({ note, notes, openNote, openConcept }: { note: Note; notes: Note[]; openNote: (note: Note) => void; openConcept: (id: string) => void }) {
  const { t } = useLanguage();
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteTarget, setNoteTarget] = useState('');
  const [conceptTarget, setConceptTarget] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  useEffect(() => { let live = true; loadKnowledge().then(value => { if (live) setData(value); }, cause => { if (live) setError(String(cause)); }); return () => { live = false; }; }, []);
  const run = async (operation: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await operation(); setData(await loadKnowledge()); return true; }
    catch (cause) { setError(String(cause)); return false; }
    finally { setBusy(false); }
  };
  if (!data) return <section className="notes-connections" aria-label={t('knowledge.connections')}><h2>{t('knowledge.connections')}</h2>{error ? <p role="alert">{error}</p> : <p role="status">{t('knowledge.loading_connections')}</p>}</section>;
  const related = neighbors({ kind: 'note', id: note.id }, data, notes);
  const linkedNotes = new Set(related.filter(item => item.kind === 'note').map(item => item.id));
  const linkedConcepts = new Set(related.filter(item => item.kind === 'concept').map(item => item.id));
  return <section className="notes-connections" aria-label={t('knowledge.connections')}>
    <h2>{t('knowledge.connections')}</h2><p className="quiet-note">{t('knowledge.each_link_means_related_to_links_are_added_only_when_you_choose_them_your_note_text_stays_as_written')}</p>
    {error && <p role="alert" className="error-banner">{error}</p>}
    {!related.length ? <p className="quiet-note">{t('knowledge.no_connections_yet')}</p> : <ul className="connection-list">{related.map(item => { const title = item.missing ? t(item.kind === 'note' ? 'knowledge.note_unavailable' : 'knowledge.concept_unavailable') : item.title; return <li key={item.kind + item.id}><div><small>{item.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} · {shortId(item.id)}</small><strong>{title}</strong></div><div className="button-row"><button type="button" className="text-link" disabled={item.missing} onClick={() => item.kind === 'note' ? openNote(notes.find(value => value.id === item.id)!) : openConcept(item.id)}>{t('knowledge.open')}</button><button type="button" className="text-link" disabled={busy} aria-label={t('knowledge.remove_connection_to', { title, id: shortId(item.id) })} onClick={() => void run(() => item.kind === 'note' ? removeNoteLink(note.id, item.id) : removeConceptLink(note.id, item.id))}>{t('knowledge.remove')}</button></div></li>; })}</ul>}
    <details className="more-options"><summary>{t('knowledge.manage_connections')}</summary>
      <div className="connection-add"><label>{t('knowledge.link_another_note')}<select value={noteTarget} onChange={event => setNoteTarget(event.target.value)}><option value="">{t('knowledge.choose_a_note')}</option>{notes.filter(item => item.id !== note.id && !linkedNotes.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.title} · {shortId(item.id)}</option>)}</select></label><button type="button" className="soft-button" disabled={busy || !noteTarget} onClick={() => void run(() => addNoteLink(note.id, noteTarget)).then(ok => { if (ok) setNoteTarget(''); })}>{t('knowledge.link_note')}</button></div>
      <div className="connection-add"><label>{t('knowledge.link_a_concept')}<select value={conceptTarget} onChange={event => setConceptTarget(event.target.value)}><option value="">{t('knowledge.choose_a_concept')}</option>{data.concepts.filter(item => !linkedConcepts.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {shortId(item.id)}</option>)}</select></label><button type="button" className="soft-button" disabled={busy || !conceptTarget} onClick={() => void run(() => addConceptLink(note.id, conceptTarget)).then(ok => { if (ok) setConceptTarget(''); })}>{t('knowledge.link_concept')}</button></div>
      <details className="more-options"><summary>{t('knowledge.create_a_concept')}</summary><p className="quiet-note">{t('knowledge.concepts_organize_ideas_they_do_not_indicate_professional_qualification')}</p><label>{t('knowledge.concept_name')}<input maxLength={200} value={name} onChange={event => setName(event.target.value)}/></label><label>{t('knowledge.concept_description')}<textarea rows={3} maxLength={20000} value={description} onChange={event => setDescription(event.target.value)}/></label><button type="button" className="soft-button" disabled={busy || !name.trim()} onClick={() => void run(() => createConcept({ id: crypto.randomUUID(), name, description })).then(ok => { if (ok) { setName(''); setDescription(''); } })}>{t('knowledge.create_concept')}</button></details>
    </details>
  </section>;
}

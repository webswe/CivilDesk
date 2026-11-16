import { useLanguage } from './i18n/LanguageProvider';
import { useEffect, useMemo, useState } from 'react';
import { findNotes, noteTags } from './domain/notes';
import { createNote, deleteNote, loadNotes, updateNote, type Note, type NoteInput } from './services/notes';
import { NotesConnections } from './NotesConnections';
import { shortId } from './domain/knowledge';

const draftOf = (note: Note): NoteInput => ({ id: note.id, title: note.title, content: note.content, tags: [...note.tags] });

export function NotesPage({ initialNoteId, openConcept }: { initialNoteId?: string | null; openConcept?: (id: string) => void } = {}) {
  const { t, locale } = useLanguage();
  const stamp = (value: number) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missingInitialNote, setMissingInitialNote] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<NoteInput | null>(null);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { let live = true; loadNotes().then(value => { if (live) { setNotes(value); if (initialNoteId) { const found = value.find(note => note.id === initialNoteId); if (found) { setSelectedId(found.id); setDraft(draftOf(found)); } else setMissingInitialNote(true); } setLoading(false); } }, cause => { if (live) { setError(String(cause)); setLoading(false); } }); return () => { live = false; }; }, [initialNoteId]);
  const selected = notes.find(note => note.id === selectedId);
  const fresh = draft !== null && selectedId === null;
  const dirty = draft !== null && (fresh || !selected || JSON.stringify(draft) !== JSON.stringify(draftOf(selected)));
  const tags = useMemo(() => noteTags(notes), [notes]);
  useEffect(() => { if (tag && !tags.some(value => value.toLowerCase() === tag.toLowerCase())) setTag(''); }, [tag, tags]);
  const visible = useMemo(() => findNotes(notes, query, tag), [notes, query, tag]);
  const leaveDraft = () => !dirty || window.confirm(t('knowledge.discard_unsaved_note_changes'));
  const select = (note: Note) => { if (!leaveDraft()) return; setSelectedId(note.id); setDraft(draftOf(note)); setTagInput(''); setSaved(false); setError(''); setMissingInitialNote(false); };
  const create = () => { if (!leaveDraft()) return; setSelectedId(null); setDraft({ id: crypto.randomUUID(), title: '', content: '', tags: [] }); setTagInput(''); setSaved(false); setError(''); setMissingInitialNote(false); };
  const reload = async () => { const value = await loadNotes(); setNotes(value); return value; };
  const save = async () => {
    if (!draft || busy) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      if (fresh) await createNote(draft); else await updateNote(draft);
      const value = await reload();
      const current = value.find(note => note.id === draft.id);
      if (!current) throw new Error(t('knowledge.saved_note_could_not_be_loaded'));
      setSelectedId(current.id); setDraft(draftOf(current)); setSaved(true);
    } catch (cause) { setError(String(cause)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!selected || busy || !window.confirm(t('knowledge.delete_note_confirm', { title: selected.title }))) return;
    setBusy(true); setError(''); setSaved(false);
    try { await deleteNote(selected.id); await reload(); setSelectedId(null); setDraft(null); }
    catch (cause) { setError(String(cause)); }
    finally { setBusy(false); }
  };
  const addTag = () => {
    if (!draft) return;
    const value = tagInput.trim();
    if (!value) return;
    if (value.length > 40 || draft.tags.length >= 20) { setError(t('knowledge.use_up_to_20_tags_of_40_characters_each')); return; }
    if (!draft.tags.some(existing => existing.toLowerCase() === value.toLowerCase())) setDraft({ ...draft, tags: [...draft.tags, value] });
    setTagInput(''); setSaved(false); setError('');
  };
  return <div className="page-panel wide-panel notes-page">
    <div className="page-head"><div><span className="eyebrow">{t('knowledge.knowledge')}</span><h1>{t('knowledge.notes')}</h1><p>{t('knowledge.keep_academic_personal_and_engineering_notes_together_notes_stay_on_this_computer_and_are_independent_of_courses_and_projects')}</p></div><button className="primary-button" onClick={create}>{t('knowledge.new_note')}</button></div>
    {(error || missingInitialNote) && <p role="alert" className="error-banner">{error || t('knowledge.note_no_longer_exists')}</p>}
    <div className="notes-layout">
      <section className="notes-list" aria-label={t('knowledge.notes_list')}>
        <label>{t('knowledge.search_notes')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('knowledge.search_title_or_content')}/></label>
        <label>{t('knowledge.filter_by_tag')}<select value={tag} onChange={event => setTag(event.target.value)}><option value="">{t('knowledge.all_tags')}</option>{tags.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <h2>{t('knowledge.recently_edited')}</h2>
        {loading ? <p role="status">{t('knowledge.loading_notes')}</p> : !notes.length ? <div className="empty-state compact"><p>{t('knowledge.no_notes_yet_create_one_to_capture_an_idea_or_reference')}</p></div> : !visible.length ? <div className="empty-state compact"><p>{t('knowledge.no_notes_match_this_search_or_tag')}</p></div> : <ul>{visible.map(note => <li key={note.id}><button className={selectedId === note.id ? 'active' : ''} aria-current={selectedId === note.id ? 'true' : undefined} onClick={() => select(note)}><strong>{note.title}</strong><span>{note.content.slice(0, 100) || t('knowledge.no_content_yet')}</span><small>{t('knowledge.edited_on', { date: stamp(note.updatedAtMs), id: shortId(note.id) })}</small></button></li>)}</ul>}
      </section>
      <section className="notes-editor" aria-label={t('knowledge.note_editor')}>
        {!draft ? <div className="empty-state compact"><p>{t('knowledge.select_a_note_or_create_a_new_one_to_start_writing')}</p></div> : <><form onSubmit={event => { event.preventDefault(); void save(); }}>
          <label>{t('knowledge.title')}<input autoFocus maxLength={200} required value={draft.title} onChange={event => { setDraft({ ...draft, title: event.target.value }); setSaved(false); }}/></label>
          <label>{t('knowledge.content')}<textarea rows={14} maxLength={100000} value={draft.content} onChange={event => { setDraft({ ...draft, content: event.target.value }); setSaved(false); }} placeholder={t('knowledge.write_in_plain_text')}/></label>
          <div className="notes-tags"><strong>{t('knowledge.tags')}</strong><div className="chip-list" aria-label={t('knowledge.note_tags')}>{draft.tags.map(value => <span className="note-tag" key={value.toLowerCase()}>{value}<button type="button" className="icon-button" aria-label={t('knowledge.remove_tag', { name: value })} onClick={() => { setDraft({ ...draft, tags: draft.tags.filter(item => item !== value) }); setSaved(false); }}>×</button></span>)}</div><div className="inline-add"><label className="sr-only" htmlFor="note-tag-input">{t('knowledge.new_tag')}</label><input id="note-tag-input" maxLength={40} value={tagInput} onChange={event => setTagInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addTag(); } }} placeholder={t('knowledge.add_a_tag')}/><button type="button" className="soft-button" disabled={!tagInput.trim()} onClick={addTag}>{t('knowledge.add_tag')}</button></div></div>
          {selected && <p className="quiet-note">{t('knowledge.created_edited', { created: stamp(selected.createdAtMs), edited: stamp(selected.updatedAtMs) })}</p>}
          <div className="button-row notes-actions"><button className="primary-button" type="submit" disabled={busy || !dirty || !draft.title.trim()}>{t('knowledge.save_note')}</button>{selected && <button type="button" className="soft-button" disabled={busy} onClick={() => void remove()}>{t('knowledge.delete_note')}</button>}{saved && !dirty && <span role="status">{t('knowledge.note_saved')}</span>}{dirty && <span className="quiet-note">{t('knowledge.unsaved_changes')}</span>}</div>
        </form>{selected && <NotesConnections key={selected.id} note={selected} notes={notes} openNote={select} openConcept={id => openConcept?.(id)}/>}</>}
      </section>
    </div>
  </div>;
}

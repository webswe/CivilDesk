import { useEffect, useMemo, useState } from 'react';
import { findNotes, noteTags } from './domain/notes';
import { createNote, deleteNote, loadNotes, updateNote, type Note, type NoteInput } from './services/notes';
import { NotesConnections } from './NotesConnections';
import { shortId } from './domain/knowledge';

const stamp = (value: number) => new Date(value).toLocaleString();
const draftOf = (note: Note): NoteInput => ({ id: note.id, title: note.title, content: note.content, tags: [...note.tags] });

export function NotesPage({ initialNoteId, openConcept }: { initialNoteId?: string | null; openConcept?: (id: string) => void } = {}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<NoteInput | null>(null);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { let live = true; loadNotes().then(value => { if (live) { setNotes(value); if (initialNoteId) { const found = value.find(note => note.id === initialNoteId); if (found) { setSelectedId(found.id); setDraft(draftOf(found)); } else setError('Note no longer exists'); } setLoading(false); } }, cause => { if (live) { setError(String(cause)); setLoading(false); } }); return () => { live = false; }; }, [initialNoteId]);
  const selected = notes.find(note => note.id === selectedId);
  const fresh = draft !== null && selectedId === null;
  const dirty = draft !== null && (fresh || !selected || JSON.stringify(draft) !== JSON.stringify(draftOf(selected)));
  const tags = useMemo(() => noteTags(notes), [notes]);
  useEffect(() => { if (tag && !tags.some(value => value.toLowerCase() === tag.toLowerCase())) setTag(''); }, [tag, tags]);
  const visible = useMemo(() => findNotes(notes, query, tag), [notes, query, tag]);
  const leaveDraft = () => !dirty || window.confirm('Discard unsaved note changes?');
  const select = (note: Note) => { if (!leaveDraft()) return; setSelectedId(note.id); setDraft(draftOf(note)); setTagInput(''); setSaved(false); setError(''); };
  const create = () => { if (!leaveDraft()) return; setSelectedId(null); setDraft({ id: crypto.randomUUID(), title: '', content: '', tags: [] }); setTagInput(''); setSaved(false); setError(''); };
  const reload = async () => { const value = await loadNotes(); setNotes(value); return value; };
  const save = async () => {
    if (!draft || busy) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      if (fresh) await createNote(draft); else await updateNote(draft);
      const value = await reload();
      const current = value.find(note => note.id === draft.id);
      if (!current) throw new Error('Saved note could not be loaded');
      setSelectedId(current.id); setDraft(draftOf(current)); setSaved(true);
    } catch (cause) { setError(String(cause)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!selected || busy || !window.confirm(`Delete “${selected.title}”? This cannot be undone.`)) return;
    setBusy(true); setError(''); setSaved(false);
    try { await deleteNote(selected.id); await reload(); setSelectedId(null); setDraft(null); }
    catch (cause) { setError(String(cause)); }
    finally { setBusy(false); }
  };
  const addTag = () => {
    if (!draft) return;
    const value = tagInput.trim();
    if (!value) return;
    if (value.length > 40 || draft.tags.length >= 20) { setError('Use up to 20 tags of 40 characters each.'); return; }
    if (!draft.tags.some(existing => existing.toLowerCase() === value.toLowerCase())) setDraft({ ...draft, tags: [...draft.tags, value] });
    setTagInput(''); setSaved(false); setError('');
  };
  return <div className="page-panel wide-panel notes-page">
    <div className="page-head"><div><span className="eyebrow">KNOWLEDGE</span><h1>Notes</h1><p>Keep academic, personal and engineering notes together. Notes stay on this computer and are independent of courses and projects.</p></div><button className="primary-button" onClick={create}>New note</button></div>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="notes-layout">
      <section className="notes-list" aria-label="Notes list">
        <label>Search notes<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search title or content"/></label>
        <label>Filter by tag<select value={tag} onChange={event => setTag(event.target.value)}><option value="">All tags</option>{tags.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <h2>Recently edited</h2>
        {loading ? <p role="status">Loading notes…</p> : !notes.length ? <div className="empty-state compact"><p>No notes yet. Create one to capture an idea or reference.</p></div> : !visible.length ? <div className="empty-state compact"><p>No notes match this search or tag.</p></div> : <ul>{visible.map(note => <li key={note.id}><button className={selectedId === note.id ? 'active' : ''} aria-current={selectedId === note.id ? 'true' : undefined} onClick={() => select(note)}><strong>{note.title}</strong><span>{note.content.slice(0, 100) || 'No content yet'}</span><small>Edited {stamp(note.updatedAtMs)} · {shortId(note.id)}</small></button></li>)}</ul>}
      </section>
      <section className="notes-editor" aria-label="Note editor">
        {!draft ? <div className="empty-state compact"><p>Select a note or create a new one to start writing.</p></div> : <><form onSubmit={event => { event.preventDefault(); void save(); }}>
          <label>Title<input autoFocus maxLength={200} required value={draft.title} onChange={event => { setDraft({ ...draft, title: event.target.value }); setSaved(false); }}/></label>
          <label>Content<textarea rows={14} maxLength={100000} value={draft.content} onChange={event => { setDraft({ ...draft, content: event.target.value }); setSaved(false); }} placeholder="Write in plain text…"/></label>
          <div className="notes-tags"><strong>Tags</strong><div className="chip-list" aria-label="Note tags">{draft.tags.map(value => <span className="note-tag" key={value.toLowerCase()}>{value}<button type="button" className="icon-button" aria-label={'Remove tag ' + value} onClick={() => { setDraft({ ...draft, tags: draft.tags.filter(item => item !== value) }); setSaved(false); }}>×</button></span>)}</div><div className="inline-add"><label className="sr-only" htmlFor="note-tag-input">New tag</label><input id="note-tag-input" maxLength={40} value={tagInput} onChange={event => setTagInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addTag(); } }} placeholder="Add a tag"/><button type="button" className="soft-button" disabled={!tagInput.trim()} onClick={addTag}>Add tag</button></div></div>
          {selected && <p className="quiet-note">Created {stamp(selected.createdAtMs)} · Edited {stamp(selected.updatedAtMs)}</p>}
          <div className="button-row notes-actions"><button className="primary-button" type="submit" disabled={busy || !dirty || !draft.title.trim()}>Save note</button>{selected && <button type="button" className="soft-button" disabled={busy} onClick={() => void remove()}>Delete note</button>}{saved && !dirty && <span role="status">Note saved</span>}{dirty && <span className="quiet-note">Unsaved changes</span>}</div>
        </form>{selected && <NotesConnections key={selected.id} note={selected} notes={notes} openNote={select} openConcept={id => openConcept?.(id)}/>}</>}
      </section>
    </div>
  </div>;
}

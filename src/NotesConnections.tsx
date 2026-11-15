import { useEffect, useState } from 'react';
import type { Note } from './services/notes';
import { addConceptLink, addNoteLink, createConcept, loadKnowledge, removeConceptLink, removeNoteLink, type KnowledgeData } from './services/knowledge';
import { neighbors, shortId } from './domain/knowledge';

export function NotesConnections({ note, notes, openNote, openConcept }: { note: Note; notes: Note[]; openNote: (note: Note) => void; openConcept: (id: string) => void }) {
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
  if (!data) return <section className="notes-connections" aria-label="Connections"><h2>Connections</h2>{error ? <p role="alert">{error}</p> : <p role="status">Loading connections…</p>}</section>;
  const related = neighbors({ kind: 'note', id: note.id }, data, notes);
  const linkedNotes = new Set(related.filter(item => item.kind === 'note').map(item => item.id));
  const linkedConcepts = new Set(related.filter(item => item.kind === 'concept').map(item => item.id));
  return <section className="notes-connections" aria-label="Connections">
    <h2>Connections</h2><p className="quiet-note">Each link means “Related to.” Links are added only when you choose them. Your note text stays as written.</p>
    {error && <p role="alert" className="error-banner">{error}</p>}
    {!related.length ? <p className="quiet-note">No connections yet.</p> : <ul className="connection-list">{related.map(item => <li key={item.kind + item.id}><div><small>{item.kind === 'note' ? 'Note' : 'Concept'} · {shortId(item.id)}</small><strong>{item.title}</strong></div><div className="button-row"><button type="button" className="text-link" disabled={item.missing} onClick={() => item.kind === 'note' ? openNote(notes.find(value => value.id === item.id)!) : openConcept(item.id)}>Open</button><button type="button" className="text-link" disabled={busy} aria-label={'Remove connection to ' + item.title + ' ' + shortId(item.id)} onClick={() => void run(() => item.kind === 'note' ? removeNoteLink(note.id, item.id) : removeConceptLink(note.id, item.id))}>Remove</button></div></li>)}</ul>}
    <details className="more-options"><summary>Manage connections</summary>
      <div className="connection-add"><label>Link another note<select value={noteTarget} onChange={event => setNoteTarget(event.target.value)}><option value="">Choose a note</option>{notes.filter(item => item.id !== note.id && !linkedNotes.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.title} · {shortId(item.id)}</option>)}</select></label><button type="button" className="soft-button" disabled={busy || !noteTarget} onClick={() => void run(() => addNoteLink(note.id, noteTarget)).then(ok => { if (ok) setNoteTarget(''); })}>Link note</button></div>
      <div className="connection-add"><label>Link a concept<select value={conceptTarget} onChange={event => setConceptTarget(event.target.value)}><option value="">Choose a concept</option>{data.concepts.filter(item => !linkedConcepts.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {shortId(item.id)}</option>)}</select></label><button type="button" className="soft-button" disabled={busy || !conceptTarget} onClick={() => void run(() => addConceptLink(note.id, conceptTarget)).then(ok => { if (ok) setConceptTarget(''); })}>Link concept</button></div>
      <details className="more-options"><summary>Create a concept</summary><p className="quiet-note">Concepts organize ideas; they do not indicate professional qualification.</p><label>Concept name<input maxLength={200} value={name} onChange={event => setName(event.target.value)}/></label><label>Concept description<textarea rows={3} maxLength={20000} value={description} onChange={event => setDescription(event.target.value)}/></label><button type="button" className="soft-button" disabled={busy || !name.trim()} onClick={() => void run(() => createConcept({ id: crypto.randomUUID(), name, description })).then(ok => { if (ok) { setName(''); setDescription(''); } })}>Create concept</button></details>
    </details>
  </section>;
}

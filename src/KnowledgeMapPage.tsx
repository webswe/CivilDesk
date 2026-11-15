import { useEffect, useMemo, useState } from 'react';
import { neighbors, nodeView, searchNodes, shortId, type NodeRef } from './domain/knowledge';
import { addConceptPair, createConcept, deleteConcept, loadKnowledge, removeConceptPair, updateConcept, type Concept, type KnowledgeData } from './services/knowledge';
import { loadNotes, type Note } from './services/notes';
import { KnowledgeVisualMap } from './KnowledgeVisualMap';

export function KnowledgeMapPage({ initialNode, openNote }: { initialNode?: NodeRef | null; openNote: (id: string) => void }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'visual' | 'list'>('list');
  const [showNotes, setShowNotes] = useState(true);
  const [showConcepts, setShowConcepts] = useState(true);
  const [current, setCurrent] = useState<NodeRef | null>(initialNode ?? null);
  const [history, setHistory] = useState<NodeRef[]>([]);
  const [conceptTarget, setConceptTarget] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; Promise.all([loadNotes(), loadKnowledge()]).then(([foundNotes, foundData]) => { if (live) { setNotes(foundNotes); setData(foundData); setLoading(false); } }, cause => { if (live) { setError(String(cause)); setLoading(false); } }); return () => { live = false; }; }, []);
  const nodes = useMemo(() => searchNodes(notes, data?.concepts ?? [], query), [notes, data, query]);
  const selected = current && data ? nodeView(current, notes, data.concepts) : null;
  const concept = current?.kind === 'concept' ? data?.concepts.find(item => item.id === current.id) : undefined;
  const related = current && data ? neighbors(current, data, notes) : [];
  const linkedConcepts = new Set(related.filter(item => item.kind === 'concept').map(item => item.id));
  const choose = (ref: NodeRef) => { if (current && (current.id !== ref.id || current.kind !== ref.kind)) setHistory(items => [...items, current]); setCurrent(ref); setConceptTarget(''); setError(''); };
  const back = () => { const prior = history.at(-1); if (prior) { setCurrent(prior); setHistory(items => items.slice(0, -1)); setConceptTarget(''); setError(''); } };
  const run = async (operation: () => Promise<void>) => { setBusy(true); setError(''); try { await operation(); setData(await loadKnowledge()); return true; } catch (cause) { setError(String(cause)); return false; } finally { setBusy(false); } };
  const beginEdit = (item: Concept) => { setEditName(item.name); setEditDescription(item.description); };
  const create = async () => { const id = crypto.randomUUID(); if (await run(() => createConcept({ id, name: newName, description: newDescription }))) { setNewName(''); setNewDescription(''); choose({ kind: 'concept', id }); } };
  const update = async () => { if (concept) await run(() => updateConcept({ id: concept.id, name: editName, description: editDescription })); };
  const remove = async () => { if (!concept || !window.confirm(`Delete concept “${concept.name}”? Its links will be removed; notes are kept.`)) return; if (await run(() => deleteConcept(concept.id))) { setCurrent(null); setEditName(''); setEditDescription(''); } };

  return <div className="page-panel wide-panel knowledge-map-page">
    <div className="page-head"><div><span className="eyebrow">KNOWLEDGE</span><h1>Knowledge Map</h1><p>Explore the “Related to” links you created between notes and concepts. Connections are never inferred.</p></div></div>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="knowledge-controls">
      <div className="button-row" role="group" aria-label="Knowledge view"><button className="soft-button" aria-pressed={view === 'visual'} onClick={() => setView('visual')}>Visual Map</button><button className="soft-button" aria-pressed={view === 'list'} onClick={() => setView('list')}>List Explorer</button></div>
      <label>Search notes and concepts<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search names or text"/></label>
      {view === 'visual' && <div className="button-row knowledge-filters" role="group" aria-label="Visual map filters"><label><input type="checkbox" checked={showNotes} onChange={event => setShowNotes(event.target.checked)}/> Notes</label><label><input type="checkbox" checked={showConcepts} onChange={event => setShowConcepts(event.target.checked)}/> Concepts</label></div>}
    </div>
    <div className={`knowledge-layout${view === 'visual' ? ' visual' : ''}`}>
      {view === 'visual' && data ? <KnowledgeVisualMap notes={notes} data={data} query={query} showNotes={showNotes} showConcepts={showConcepts} current={current} choose={choose}/> : <section className="knowledge-browser" aria-label="Browse knowledge">
        <h2>Concepts and notes</h2>
        {loading ? <p role="status">Loading knowledge…</p> : !nodes.length ? <p className="quiet-note">{query ? 'No notes or concepts match.' : 'No notes or concepts yet. Start with a note or create a concept.'}</p> : <ul>{nodes.map(node => <li key={node.kind + node.id}><button className={current?.kind === node.kind && current.id === node.id ? 'active' : ''} aria-current={current?.kind === node.kind && current.id === node.id ? 'true' : undefined} onClick={() => choose(node)}><small>{node.kind === 'note' ? 'Note' : 'Concept'} · {shortId(node.id)}</small><strong>{node.title}</strong></button></li>)}</ul>}
        <details className="more-options"><summary>Create a concept</summary><p className="quiet-note">Concepts organize ideas; they do not indicate professional qualification.</p><label>New concept name<input maxLength={200} value={newName} onChange={event => setNewName(event.target.value)}/></label><label>New concept description<textarea rows={3} maxLength={20000} value={newDescription} onChange={event => setNewDescription(event.target.value)}/></label><button className="soft-button" disabled={busy || !newName.trim()} onClick={() => void create()}>Create concept</button></details>
      </section>}
      <section className="knowledge-detail" aria-label="Selected knowledge">
        <div className="button-row"><button className="text-link" disabled={!history.length} onClick={back}>← Back</button></div>
        {!selected ? <div className="empty-state compact"><p>Select a note or concept to see its immediate connections.</p></div> : <>
          <span className="eyebrow">{selected.kind === 'note' ? 'NOTE' : 'CONCEPT'} · {shortId(selected.id)}</span><h2>{selected.title}</h2>
          {selected.missing ? <p className="quiet-note">This record is unavailable. Its connection may have been removed elsewhere.</p> : <p className="knowledge-description">{selected.detail || 'No description yet.'}</p>}
          {selected.kind === 'note' && !selected.missing && <button className="soft-button" onClick={() => openNote(selected.id)}>Open note for editing</button>}
          {concept && <details className="more-options" key={concept.id + ':' + concept.updatedAtMs}><summary onClick={() => beginEdit(concept)}>Edit concept</summary><label>Concept name<input maxLength={200} value={editName} onChange={event => setEditName(event.target.value)}/></label><label>Concept description<textarea rows={3} maxLength={20000} value={editDescription} onChange={event => setEditDescription(event.target.value)}/></label><div className="button-row"><button className="soft-button" disabled={busy || !editName.trim()} onClick={() => void update()}>Save concept</button><button className="soft-button" disabled={busy} onClick={() => void remove()}>Delete concept</button></div></details>}
          {concept && <details className="more-options"><summary>Manage concept connections</summary><label>Link another concept<select value={conceptTarget} onChange={event => setConceptTarget(event.target.value)}><option value="">Choose a concept</option>{data?.concepts.filter(item => item.id !== concept.id && !linkedConcepts.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {shortId(item.id)}</option>)}</select></label><button className="soft-button" disabled={busy || !conceptTarget} onClick={() => void run(() => addConceptPair(concept.id, conceptTarget)).then(ok => { if (ok) setConceptTarget(''); })}>Link concept</button></details>}
          <h3>Connections</h3>{!related.length ? <p className="quiet-note">No connections yet. Open a note to add one.</p> : <ul className="knowledge-neighbors">{related.map(node => <li key={node.kind + node.id}><button disabled={node.missing} onClick={() => choose(node)}><small>{node.kind === 'note' ? 'Note' : 'Concept'} · {shortId(node.id)}</small><strong>{node.title}</strong></button>{node.missing && <small>Record unavailable</small>}{concept && node.kind === 'concept' && <button className="text-link" disabled={busy} aria-label={`Remove connection to ${node.title} ${shortId(node.id)}`} onClick={() => void run(() => removeConceptPair(concept.id, node.id))}>Remove</button>}</li>)}</ul>}
        </>}
      </section>
    </div>
  </div>;
}

import { useLanguage } from './i18n/LanguageProvider';
import { useEffect, useMemo, useState } from 'react';
import { neighbors, nodeView, searchNodes, shortId, type NodeRef } from './domain/knowledge';
import { addConceptPair, createConcept, deleteConcept, loadKnowledge, removeConceptPair, updateConcept, type Concept, type KnowledgeData } from './services/knowledge';
import { loadNotes, type Note } from './services/notes';
import { KnowledgeVisualMap } from './KnowledgeVisualMap';

export function KnowledgeMapPage({ initialNode, openNote }: { initialNode?: NodeRef | null; openNote: (id: string) => void }) {
  const { t } = useLanguage();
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
  const remove = async () => { if (!concept || !window.confirm(t('knowledge.delete_concept_confirm', { name: concept.name }))) return; if (await run(() => deleteConcept(concept.id))) { setCurrent(null); setEditName(''); setEditDescription(''); } };

  return <div className="page-panel wide-panel knowledge-map-page">
    <div className="page-head"><div><span className="eyebrow">{t('knowledge.knowledge')}</span><h1>{t('knowledge.knowledge_map')}</h1><p>{t('knowledge.explore_the_related_to_links_you_created_between_notes_and_concepts_connections_are_never_inferred')}</p></div></div>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="knowledge-controls">
      <div className="button-row" role="group" aria-label={t('knowledge.knowledge_view')}><button className="soft-button" aria-pressed={view === 'visual'} onClick={() => setView('visual')}>{t('knowledge.visual_map')}</button><button className="soft-button" aria-pressed={view === 'list'} onClick={() => setView('list')}>{t('knowledge.list_explorer')}</button></div>
      <label>{t('knowledge.search_notes_and_concepts')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('knowledge.search_names_or_text')}/></label>
      {view === 'visual' && <div className="button-row knowledge-filters" role="group" aria-label={t('knowledge.visual_map_filters')}><label><input type="checkbox" checked={showNotes} onChange={event => setShowNotes(event.target.checked)}/> {t('knowledge.notes')}</label><label><input type="checkbox" checked={showConcepts} onChange={event => setShowConcepts(event.target.checked)}/> {t('knowledge.concepts')}</label></div>}
    </div>
    <div className={`knowledge-layout${view === 'visual' ? ' visual' : ''}`}>
      {view === 'visual' && data ? <KnowledgeVisualMap notes={notes} data={data} query={query} showNotes={showNotes} showConcepts={showConcepts} current={current} choose={choose}/> : <section className="knowledge-browser" aria-label={t('knowledge.browse_knowledge')}>
        <h2>{t('knowledge.concepts_and_notes')}</h2>
        {loading ? <p role="status">{t('knowledge.loading_knowledge')}</p> : !nodes.length ? <p className="quiet-note">{query ? t('knowledge.no_notes_or_concepts_match') : t('knowledge.no_notes_or_concepts_yet_start_with_a_note_or_create_a_concept')}</p> : <ul>{nodes.map(node => <li key={node.kind + node.id}><button className={current?.kind === node.kind && current.id === node.id ? 'active' : ''} aria-current={current?.kind === node.kind && current.id === node.id ? 'true' : undefined} onClick={() => choose(node)}><small>{node.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} · {shortId(node.id)}</small><strong>{node.title}</strong></button></li>)}</ul>}
        <details className="more-options"><summary>{t('knowledge.create_a_concept')}</summary><p className="quiet-note">{t('knowledge.concepts_organize_ideas_they_do_not_indicate_professional_qualification')}</p><label>{t('knowledge.new_concept_name')}<input maxLength={200} value={newName} onChange={event => setNewName(event.target.value)}/></label><label>{t('knowledge.new_concept_description')}<textarea rows={3} maxLength={20000} value={newDescription} onChange={event => setNewDescription(event.target.value)}/></label><button className="soft-button" disabled={busy || !newName.trim()} onClick={() => void create()}>{t('knowledge.create_concept')}</button></details>
      </section>}
      <section className="knowledge-detail" aria-label={t('knowledge.selected_knowledge')}>
        <div className="button-row"><button className="text-link" disabled={!history.length} onClick={back}>{t('knowledge.back')}</button></div>
        {!selected ? <div className="empty-state compact"><p>{t('knowledge.select_a_note_or_concept_to_see_its_immediate_connections')}</p></div> : <>
          <span className="eyebrow">{selected.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} · {shortId(selected.id)}</span><h2>{selected.missing ? t(selected.kind === 'note' ? 'knowledge.note_unavailable' : 'knowledge.concept_unavailable') : selected.title}</h2>
          {selected.missing ? <p className="quiet-note">{t('knowledge.this_record_is_unavailable_its_connection_may_have_been_removed_elsewhere')}</p> : <p className="knowledge-description">{selected.detail || t('knowledge.no_description_yet')}</p>}
          {selected.kind === 'note' && !selected.missing && <button className="soft-button" onClick={() => openNote(selected.id)}>{t('knowledge.open_note_for_editing')}</button>}
          {concept && <details className="more-options" key={concept.id + ':' + concept.updatedAtMs}><summary onClick={() => beginEdit(concept)}>{t('knowledge.edit_concept')}</summary><label>{t('knowledge.concept_name')}<input maxLength={200} value={editName} onChange={event => setEditName(event.target.value)}/></label><label>{t('knowledge.concept_description')}<textarea rows={3} maxLength={20000} value={editDescription} onChange={event => setEditDescription(event.target.value)}/></label><div className="button-row"><button className="soft-button" disabled={busy || !editName.trim()} onClick={() => void update()}>{t('knowledge.save_concept')}</button><button className="soft-button" disabled={busy} onClick={() => void remove()}>{t('knowledge.delete_concept')}</button></div></details>}
          {concept && <details className="more-options"><summary>{t('knowledge.manage_concept_connections')}</summary><label>{t('knowledge.link_another_concept')}<select value={conceptTarget} onChange={event => setConceptTarget(event.target.value)}><option value="">{t('knowledge.choose_a_concept')}</option>{data?.concepts.filter(item => item.id !== concept.id && !linkedConcepts.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {shortId(item.id)}</option>)}</select></label><button className="soft-button" disabled={busy || !conceptTarget} onClick={() => void run(() => addConceptPair(concept.id, conceptTarget)).then(ok => { if (ok) setConceptTarget(''); })}>{t('knowledge.link_concept')}</button></details>}
          <h3>{t('knowledge.connections')}</h3>{!related.length ? <p className="quiet-note">{t('knowledge.no_connections_yet_open_a_note_to_add_one')}</p> : <ul className="knowledge-neighbors">{related.map(node => { const title = node.missing ? t(node.kind === 'note' ? 'knowledge.note_unavailable' : 'knowledge.concept_unavailable') : node.title; return <li key={node.kind + node.id}><button disabled={node.missing} onClick={() => choose(node)}><small>{node.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} · {shortId(node.id)}</small><strong>{title}</strong></button>{node.missing && <small>{t('knowledge.record_unavailable')}</small>}{concept && node.kind === 'concept' && <button className="text-link" disabled={busy} aria-label={t('knowledge.remove_connection_to', { title, id: shortId(node.id) })} onClick={() => void run(() => removeConceptPair(concept.id, node.id))}>{t('knowledge.remove')}</button>}</li>; })}</ul>}
        </>}
      </section>
    </div>
  </div>;
}

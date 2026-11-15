import type { Note } from '../services/notes';
import type { Concept, KnowledgeData } from '../services/knowledge';

export type NodeRef = { kind: 'note' | 'concept'; id: string };
export type NodeView = NodeRef & { title: string; detail: string; missing: boolean };
export function nodeView(ref: NodeRef, notes: Note[], concepts: Concept[]): NodeView {
  if (ref.kind === 'note') {
    const note = notes.find(item => item.id === ref.id);
    return { ...ref, title: note?.title ?? 'Note unavailable', detail: note?.content ?? ref.id, missing: !note };
  }
  const concept = concepts.find(item => item.id === ref.id);
  return { ...ref, title: concept?.name ?? 'Concept unavailable', detail: concept?.description ?? ref.id, missing: !concept };
}
export function neighbors(ref: NodeRef, data: KnowledgeData, notes: Note[]): NodeView[] {
  const refs: NodeRef[] = ref.kind === 'note'
    ? [
      ...data.noteLinks.filter(link => link.noteAId === ref.id || link.noteBId === ref.id).map(link => ({ kind: 'note' as const, id: link.noteAId === ref.id ? link.noteBId : link.noteAId })),
      ...data.conceptLinks.filter(link => link.noteId === ref.id).map(link => ({ kind: 'concept' as const, id: link.conceptId })),
    ]
    : data.conceptLinks.filter(link => link.conceptId === ref.id).map(link => ({ kind: 'note' as const, id: link.noteId }));
  return refs.map(item => nodeView(item, notes, data.concepts)).sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export function searchNodes(notes: Note[], concepts: Concept[], query: string): NodeView[] {
  const q = query.trim().toLowerCase();
  return [...notes.map(note => nodeView({ kind: 'note', id: note.id }, notes, concepts)), ...concepts.map(concept => nodeView({ kind: 'concept', id: concept.id }, notes, concepts))]
    .filter(node => !q || node.title.toLowerCase().includes(q) || node.detail.toLowerCase().includes(q))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export const shortId = (id: string) => id.length > 12 ? id.slice(0, 8) : id;

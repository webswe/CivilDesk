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
    : [
      ...data.conceptLinks.filter(link => link.conceptId === ref.id).map(link => ({ kind: 'note' as const, id: link.noteId })),
      ...data.conceptPairs.filter(link => link.conceptAId === ref.id || link.conceptBId === ref.id).map(link => ({ kind: 'concept' as const, id: link.conceptAId === ref.id ? link.conceptBId : link.conceptAId })),
    ];
  return refs.map(item => nodeView(item, notes, data.concepts)).sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export function searchNodes(notes: Note[], concepts: Concept[], query: string): NodeView[] {
  const q = query.trim().toLowerCase();
  return [
    ...notes.map(note => ({ kind: 'note' as const, id: note.id, title: note.title, detail: note.content, missing: false })),
    ...concepts.map(concept => ({ kind: 'concept' as const, id: concept.id, title: concept.name, detail: concept.description, missing: false })),
  ]
    .filter(node => !q || node.title.toLowerCase().includes(q) || node.detail.toLowerCase().includes(q))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export const shortId = (id: string) => id.length > 12 ? id.slice(0, 8) : id;

export const nodeKey = (ref: NodeRef) => `${ref.kind}:${ref.id}`;
export interface MapNode extends NodeView { x: number; y: number }
export interface MapEdge { a: string; b: string }
export interface MapLayout { nodes: MapNode[]; edges: MapEdge[]; groups: { y: number; height: number }[]; total: number; width: number; height: number }
/** Stable component-first grid. Positions are view-only and never stored. */
export function visualLayout(notes: Note[], data: KnowledgeData, query: string, showNotes: boolean, showConcepts: boolean, limit = 120): MapLayout {
  const all = searchNodes(notes, data.concepts, query).filter(node => node.kind === 'note' ? showNotes : showConcepts);
  const candidates = new Map(all.map(node => [nodeKey(node), node]));
  const links: MapEdge[] = [
    ...data.noteLinks.map(link => ({ a: `note:${link.noteAId}`, b: `note:${link.noteBId}` })),
    ...data.conceptLinks.map(link => ({ a: `note:${link.noteId}`, b: `concept:${link.conceptId}` })),
    ...data.conceptPairs.map(link => ({ a: `concept:${link.conceptAId}`, b: `concept:${link.conceptBId}` })),
  ].filter(edge => candidates.has(edge.a) && candidates.has(edge.b));
  const adjacent = new Map([...candidates.keys()].map(key => [key, [] as string[]]));
  for (const edge of links) { adjacent.get(edge.a)!.push(edge.b); adjacent.get(edge.b)!.push(edge.a); }
  const visited = new Set<string>();
  const groups: string[][] = [];
  for (const key of [...candidates.keys()].sort()) {
    if (visited.has(key)) continue;
    const group: string[] = []; const queue = [key]; visited.add(key);
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i]!; group.push(item);
      for (const next of adjacent.get(item)!.sort()) if (!visited.has(next)) { visited.add(next); queue.push(next); }
    }
    groups.push(group);
  }
  const nodes: MapNode[] = []; const areas: MapLayout['groups'] = [];
  let y = 16;
  for (const group of groups) {
    if (nodes.length >= limit) break;
    const visible = group.slice(0, limit - nodes.length);
    const rows = Math.ceil(visible.length / 4);
    const height = rows * 104 + 16;
    areas.push({ y, height });
    visible.forEach((key, index) => nodes.push({ ...candidates.get(key)!, x: 20 + (index % 4) * 180, y: y + 16 + Math.floor(index / 4) * 104 }));
    y += height + 16;
  }
  const shown = new Set(nodes.map(nodeKey));
  return { nodes, edges: links.filter(edge => shown.has(edge.a) && shown.has(edge.b)), groups: areas, total: all.length, width: 720, height: Math.max(160, y) };
}

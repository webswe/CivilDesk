import { describe, expect, it } from 'vitest';
import { neighbors, nodeView, searchNodes } from './knowledge';
import type { Note } from '../services/notes';
import type { KnowledgeData } from '../services/knowledge';
const notes: Note[] = [
  { id: 'a', title: 'Same title', content: 'Drainage notes', tags: [], createdAtMs: 1, updatedAtMs: 1 },
  { id: 'b', title: 'Same title', content: 'Survey notes', tags: [], createdAtMs: 1, updatedAtMs: 1 },
];
const data: KnowledgeData = { concepts: [{ id: 'c', name: 'Same concept', description: 'Site grading', createdAtMs: 1, updatedAtMs: 1 }], noteLinks: [{ noteAId: 'a', noteBId: 'b' }, { noteAId: 'a', noteBId: 'missing' }], conceptLinks: [{ noteId: 'a', conceptId: 'c' }] };
describe('knowledge explorer', () => {
  it('searches names and content while keeping duplicate identities distinct', () => {
    expect(searchNodes(notes, data.concepts, 'same').map(item => item.id)).toEqual(['c', 'a', 'b']);
    expect(searchNodes(notes, data.concepts, 'drainage').map(item => item.id)).toEqual(['a']);
    expect(searchNodes(notes, data.concepts, 'grading').map(item => item.id)).toEqual(['c']);
  });
  it('shows immediate connections and missing endpoints explicitly', () => {
    expect(neighbors({ kind: 'note', id: 'a' }, data, notes).map(item => [item.id, item.missing])).toEqual([['c', false], ['missing', true], ['b', false]]);
    expect(nodeView({ kind: 'concept', id: 'gone' }, notes, data.concepts)).toMatchObject({ title: 'Concept unavailable', missing: true });
  });
});

import { describe, expect, it } from 'vitest';
import { neighbors, nodeView, searchNodes, visualLayout } from './knowledge';
import type { Note } from '../services/notes';
import type { KnowledgeData } from '../services/knowledge';
const notes: Note[] = [
  { id: 'a', title: 'Same title', content: 'Drainage notes', tags: [], createdAtMs: 1, updatedAtMs: 1 },
  { id: 'b', title: 'Same title', content: 'Survey notes', tags: [], createdAtMs: 1, updatedAtMs: 1 },
];
const data: KnowledgeData = { concepts: [{ id: 'c', name: 'Same concept', description: 'Site grading', createdAtMs: 1, updatedAtMs: 1 }], noteLinks: [{ noteAId: 'a', noteBId: 'b' }, { noteAId: 'a', noteBId: 'missing' }], conceptLinks: [{ noteId: 'a', conceptId: 'c' }], conceptPairs: [] };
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
  it('lays out only saved links, handles disconnected groups and gives an explicit visual limit', () => {
    const extended: KnowledgeData = { ...data, concepts: [...data.concepts, { id: 'd', name: 'Same concept', description: '', createdAtMs: 1, updatedAtMs: 1 }, { id: 'e', name: 'Isolated', description: '', createdAtMs: 1, updatedAtMs: 1 }], conceptPairs: [{ conceptAId: 'c', conceptBId: 'd' }] };
    const map = visualLayout(notes, extended, '', true, true);
    expect(map.nodes).toHaveLength(5);
    expect(map.edges).toHaveLength(3); // the link to the missing note has no visual endpoint
    expect(map.groups).toHaveLength(2);
    expect(visualLayout(notes, extended, '', false, true).edges).toEqual([{ a: 'concept:c', b: 'concept:d' }]);
    expect(visualLayout(notes, extended, 'grading', true, true).nodes.map(node => node.id)).toEqual(['c']);
    const limited = visualLayout(notes, extended, '', true, true, 2);
    expect(limited.total).toBe(5);
    expect(limited.nodes).toHaveLength(2);
    expect(map.nodes.map(node => [node.id, node.x, node.y])).toEqual(visualLayout([...notes].reverse(), { ...extended, concepts: [...extended.concepts].reverse() }, '', true, true).nodes.map(node => [node.id, node.x, node.y]));
  });
});

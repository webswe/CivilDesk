import { beforeEach, describe, expect, it } from 'vitest';
import { createNote, deleteNote, loadNotes, resetNotesPreview } from './notes';
import { addConceptLink, addConceptPair, addNoteLink, createConcept, deleteConcept, loadKnowledge, removeConceptLink, removeConceptPair, removeNoteLink, resetKnowledgePreview, updateConcept } from './knowledge';
import { neighbors } from '../domain/knowledge';

const note = (id: string) => createNote({ id, title: 'Same title', content: 'Private ' + id, tags: ['School'] });
const concept = (id: string) => createConcept({ id, name: 'Same concept', description: 'Practice area' });
describe('explicit knowledge records', () => {
  beforeEach(() => { resetNotesPreview(); resetKnowledgePreview(); });
  it('creates, edits and deletes distinct concepts with duplicate names', async () => {
    await concept('c1'); await concept('c2');
    expect((await loadKnowledge()).concepts.map(item => item.id)).toEqual(['c1', 'c2']);
    await updateConcept({ id: 'c1', name: 'Renamed', description: 'Updated' });
    expect((await loadKnowledge()).concepts.find(item => item.id === 'c1')).toMatchObject({ name: 'Renamed', description: 'Updated' });
    await deleteConcept('c1');
    expect((await loadKnowledge()).concepts.map(item => item.id)).toEqual(['c2']);
    await expect(updateConcept({ id: 'missing', name: 'Missing', description: '' })).rejects.toThrow('no longer exists');
  });
  it('stores canonical note pairs and retrieves them symmetrically across reloads', async () => {
    await note('a'); await note('b'); await concept('c');
    await expect(addNoteLink('a', 'a')).rejects.toThrow('different');
    await addNoteLink('b', 'a');
    await expect(addNoteLink('a', 'b')).rejects.toThrow('already connected');
    await addConceptLink('a', 'c');
    await expect(addConceptLink('a', 'c')).rejects.toThrow('already connected');
    const data = await loadKnowledge(); const notes = await loadNotes();
    expect(data.noteLinks).toEqual([{ noteAId: 'a', noteBId: 'b' }]);
    expect(neighbors({ kind: 'note', id: 'a' }, data, notes).map(item => item.id)).toEqual(['c', 'b']);
    expect(neighbors({ kind: 'note', id: 'b' }, data, notes).map(item => item.id)).toEqual(['a']);
    expect(neighbors({ kind: 'concept', id: 'c' }, data, notes).map(item => item.id)).toEqual(['a']);
    expect((await loadKnowledge()).conceptLinks).toEqual([{ noteId: 'a', conceptId: 'c' }]);
    expect((await loadNotes()).find(item => item.id === 'a')?.content).toBe('Private a');
  });
  it('removes links without deleting records and cascades only links on node deletion', async () => {
    await note('a'); await note('b'); await concept('c'); await concept('d');
    await addNoteLink('a', 'b'); await addConceptLink('a', 'c'); await addConceptLink('b', 'd');
    await removeNoteLink('b', 'a'); await removeConceptLink('a', 'c');
    expect(await loadNotes()).toHaveLength(2);
    expect((await loadKnowledge()).concepts).toHaveLength(2);
    await addNoteLink('a', 'b'); await addConceptLink('a', 'c');
    await deleteNote('a');
    expect((await loadKnowledge()).noteLinks).toEqual([]);
    expect((await loadKnowledge()).conceptLinks).toEqual([{ noteId: 'b', conceptId: 'd' }]);
    await deleteConcept('d');
    expect((await loadKnowledge()).conceptLinks).toEqual([]);
    expect((await loadNotes()).find(item => item.id === 'b')?.content).toBe('Private b');
    await expect(addConceptLink('missing', 'c')).rejects.toThrow('Note no longer exists');
    await expect(addConceptLink('b', 'missing')).rejects.toThrow('Concept no longer exists');
  });
  it('keeps duplicate named concepts distinct across canonical pair creation, removal and deletion', async () => {
    await concept('a'); await concept('b'); await concept('c'); await note('n');
    await expect(addConceptPair('a', 'a')).rejects.toThrow('different concepts');
    await expect(addConceptPair('a', 'missing')).rejects.toThrow('Concept no longer exists');
    await addConceptPair('b', 'a'); await addConceptPair('b', 'c');
    await expect(addConceptPair('a', 'b')).rejects.toThrow('already connected');
    const saved = await loadKnowledge();
    expect(saved.conceptPairs).toEqual([{ conceptAId: 'a', conceptBId: 'b' }, { conceptAId: 'b', conceptBId: 'c' }]);
    expect(neighbors({ kind: 'concept', id: 'a' }, saved, await loadNotes()).map(item => item.id)).toEqual(['b']);
    expect(neighbors({ kind: 'concept', id: 'b' }, saved, await loadNotes()).map(item => item.id)).toEqual(['a', 'c']);
    await removeConceptPair('a', 'b');
    expect((await loadKnowledge()).concepts).toHaveLength(3);
    await expect(removeConceptPair('b', 'a')).rejects.toThrow('no longer exists');
    await deleteConcept('b');
    expect((await loadKnowledge()).conceptPairs).toEqual([]);
    expect((await loadKnowledge()).concepts.map(item => item.id)).toEqual(['a', 'c']);
    expect((await loadNotes())[0]?.content).toBe('Private n');
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { createNote, deleteNote, loadNotes, resetNotesPreview, updateNote } from './notes';
import { loadProjects } from './projects';
import { loadAcademic } from './academic';
const input = (id: string) => ({ id, title: 'Same title', content: 'Original content', tags: ['School', 'school', 'Civil 3D'] });
describe('notes preview persistence', () => {
  beforeEach(resetNotesPreview);
  it('creates, edits and reloads duplicate titles with stable IDs and tags', async () => {
    await createNote(input('a')); await createNote(input('b'));
    const first = await loadNotes();
    expect(first.map(item => item.id).sort()).toEqual(['a', 'b']);
    expect(first.find(item => item.id === 'a')?.tags).toEqual(['School', 'Civil 3D']);
    await updateNote({ ...input('a'), tags: ['Personal'] });
    const second = await loadNotes();
    expect(second.find(item => item.id === 'a')).toMatchObject({ content: 'Original content', tags: ['Personal'], createdAtMs: first.find(item => item.id === 'a')?.createdAtMs });
    expect(second.find(item => item.id === 'a')!.updatedAtMs).toBeGreaterThan(first.find(item => item.id === 'a')!.updatedAtMs);
    expect(second.find(item => item.id === 'b')?.title).toBe('Same title');
  });
  it('rejects missing edits and deletes without touching other modules', async () => {
    const projects = await loadProjects(); const academic = await loadAcademic();
    await expect(updateNote(input('missing'))).rejects.toThrow('no longer exists');
    await createNote(input('a'));
    await deleteNote('a');
    await expect(deleteNote('a')).rejects.toThrow('no longer exists');
    expect(await loadNotes()).toEqual([]);
    expect(await loadProjects()).toEqual(projects);
    expect(await loadAcademic()).toEqual(academic);
  });
});

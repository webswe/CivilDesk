import { describe, expect, it } from 'vitest';
import { findNotes, noteTags } from './notes';
import type { Note } from '../services/notes';
const note = (id: string, title: string, content: string, tags: string[], updatedAtMs: number): Note => ({ id, title, content, tags, createdAtMs: 1, updatedAtMs });
describe('note filtering', () => {
  const notes = [note('b', 'Same', 'Drainage calculation', ['Engineering', 'School'], 3), note('a', 'Same', 'Personal reflection', ['personal'], 3), note('c', 'Other', 'Site work', ['engineering'], 2)];
  it('finds title and content independently, including duplicate titles', () => {
    expect(findNotes(notes, 'same', '').map(item => item.id)).toEqual(['a', 'b']);
    expect(findNotes(notes, ' DRAINAGE ', '').map(item => item.id)).toEqual(['b']);
    expect(findNotes(notes, 'missing', '')).toEqual([]);
  });
  it('filters tags case insensitively and sorts recent edits with ID ties', () => {
    expect(findNotes(notes, '', 'ENGINEERING').map(item => item.id)).toEqual(['b', 'c']);
    expect(noteTags(notes)).toEqual(['Engineering', 'personal', 'School']);
  });
});

import type { Note } from '../services/notes';

export function noteTags(notes: Note[]): string[] {
  const tags = new Map<string, string>();
  for (const note of notes) for (const tag of note.tags) if (!tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  return [...tags.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || a.localeCompare(b));
}

export function findNotes(notes: Note[], query: string, tag: string): Note[] {
  const q = query.trim().toLowerCase();
  const selected = tag.toLowerCase();
  return notes.filter(note => (!selected || note.tags.some(value => value.toLowerCase() === selected))
    && (!q || note.title.toLowerCase().includes(q) || note.content.toLowerCase().includes(q)))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.id.localeCompare(b.id));
}

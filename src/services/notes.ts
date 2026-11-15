import { invoke } from '@tauri-apps/api/core';

export interface Note { id: string; title: string; content: string; tags: string[]; createdAtMs: number; updatedAtMs: number }
export type NoteInput = Pick<Note, 'id' | 'title' | 'content' | 'tags'>;
const native = () => '__TAURI_INTERNALS__' in window;
let preview: Note[] = [];
/** Browser-preview cascade; production uses SQLite foreign keys. */
export const notePreviewEvents: { deleted?: (id: string) => void } = {};
export function resetNotesPreview() { preview = []; }
function normalize(input: NoteInput): NoteInput {
  const title = input.title.trim();
  if (!input.id.trim() || input.id.length > 100 || !title || title.length > 200 || input.content.length > 100_000 || input.tags.length > 20) throw new Error('Note title, content or tags exceed their limits');
  const tags: string[] = [];
  for (const raw of input.tags) {
    const tag = raw.trim();
    if (!tag || tag.length > 40) throw new Error('Tags must be 1–40 characters');
    if (!tags.some(existing => existing.toLowerCase() === tag.toLowerCase())) tags.push(tag);
  }
  return { ...input, title, tags };
}
export const loadNotes = async (): Promise<Note[]> => native() ? invoke('load_notes') : structuredClone(preview).sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.id.localeCompare(b.id));
export async function createNote(input: NoteInput): Promise<void> {
  const note = normalize(input);
  if (native()) return invoke('create_note', { note });
  if (preview.some(item => item.id === note.id)) throw new Error('Note ID already exists');
  const now = Date.now();
  preview = [{ ...note, createdAtMs: now, updatedAtMs: now }, ...preview];
}
export async function updateNote(input: NoteInput): Promise<void> {
  const note = normalize(input);
  if (native()) return invoke('update_note', { note });
  const old = preview.find(item => item.id === note.id);
  if (!old) throw new Error('Note no longer exists');
  preview = preview.map(item => item.id === note.id ? { ...note, createdAtMs: old.createdAtMs, updatedAtMs: Math.max(Date.now(), old.updatedAtMs + 1) } : item);
}
export async function deleteNote(id: string): Promise<void> {
  if (native()) return invoke('delete_note', { id });
  if (!preview.some(item => item.id === id)) throw new Error('Note no longer exists');
  preview = preview.filter(item => item.id !== id);
  notePreviewEvents.deleted?.(id);
}

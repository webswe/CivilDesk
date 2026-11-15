import { invoke } from '@tauri-apps/api/core';
import { loadNotes, notePreviewEvents } from './notes';

export interface Concept { id: string; name: string; description: string; createdAtMs: number; updatedAtMs: number }
export type ConceptInput = Pick<Concept, 'id' | 'name' | 'description'>;
export interface NoteLink { noteAId: string; noteBId: string }
export interface ConceptLink { noteId: string; conceptId: string }
export interface ConceptPair { conceptAId: string; conceptBId: string }
export interface KnowledgeData { concepts: Concept[]; noteLinks: NoteLink[]; conceptLinks: ConceptLink[]; conceptPairs: ConceptPair[] }
const native = () => '__TAURI_INTERNALS__' in window;
let preview: KnowledgeData = { concepts: [], noteLinks: [], conceptLinks: [], conceptPairs: [] };
export function resetKnowledgePreview() { preview = { concepts: [], noteLinks: [], conceptLinks: [], conceptPairs: [] }; }
notePreviewEvents.deleted = id => { preview.noteLinks = preview.noteLinks.filter(link => link.noteAId !== id && link.noteBId !== id); preview.conceptLinks = preview.conceptLinks.filter(link => link.noteId !== id); };
const pair = (a: string, b: string): [string, string] => {
  if (!a || !b || a === b) throw new Error('Choose two different notes');
  return a < b ? [a, b] : [b, a];
};
const valid = (input: ConceptInput) => Boolean(input.id.trim() && input.id.length <= 100 && input.name.trim() && input.name.length <= 200 && input.description.length <= 20_000);
export const loadKnowledge = async (): Promise<KnowledgeData> => native() ? invoke('load_knowledge') : structuredClone(preview);
export async function createConcept(concept: ConceptInput): Promise<void> {
  if (!valid(concept)) throw new Error('Concept name or description exceeds its limit');
  if (native()) return invoke('create_concept', { concept });
  if (preview.concepts.some(item => item.id === concept.id)) throw new Error('Concept ID already exists');
  const now = Date.now(); preview.concepts.push({ ...concept, name: concept.name.trim(), createdAtMs: now, updatedAtMs: now });
}
export async function updateConcept(concept: ConceptInput): Promise<void> {
  if (!valid(concept)) throw new Error('Concept name or description exceeds its limit');
  if (native()) return invoke('update_concept', { concept });
  const old = preview.concepts.find(item => item.id === concept.id);
  if (!old) throw new Error('Concept no longer exists');
  preview.concepts = preview.concepts.map(item => item.id === concept.id ? { ...concept, name: concept.name.trim(), createdAtMs: old.createdAtMs, updatedAtMs: Math.max(Date.now(), old.updatedAtMs + 1) } : item);
}
export async function deleteConcept(id: string): Promise<void> {
  if (native()) return invoke('delete_concept', { id });
  if (!preview.concepts.some(item => item.id === id)) throw new Error('Concept no longer exists');
  preview.concepts = preview.concepts.filter(item => item.id !== id);
  preview.conceptLinks = preview.conceptLinks.filter(link => link.conceptId !== id);
  preview.conceptPairs = preview.conceptPairs.filter(link => link.conceptAId !== id && link.conceptBId !== id);
}
export async function addNoteLink(a: string, b: string): Promise<void> {
  const [noteAId, noteBId] = pair(a, b);
  if (native()) return invoke('add_note_link', { a, b });
  const notes = await loadNotes();
  if (!notes.some(note => note.id === a) || !notes.some(note => note.id === b)) throw new Error('Note no longer exists');
  if (preview.noteLinks.some(link => link.noteAId === noteAId && link.noteBId === noteBId)) throw new Error('Notes are already connected');
  preview.noteLinks.push({ noteAId, noteBId });
}
export async function removeNoteLink(a: string, b: string): Promise<void> {
  const [noteAId, noteBId] = pair(a, b);
  if (native()) return invoke('remove_note_link', { a, b });
  if (!preview.noteLinks.some(link => link.noteAId === noteAId && link.noteBId === noteBId)) throw new Error('Connection no longer exists');
  preview.noteLinks = preview.noteLinks.filter(link => link.noteAId !== noteAId || link.noteBId !== noteBId);
}
export async function addConceptLink(noteId: string, conceptId: string): Promise<void> {
  if (native()) return invoke('add_concept_link', { noteId, conceptId });
  if (!(await loadNotes()).some(note => note.id === noteId)) throw new Error('Note no longer exists');
  if (!preview.concepts.some(item => item.id === conceptId)) throw new Error('Concept no longer exists');
  if (preview.conceptLinks.some(link => link.noteId === noteId && link.conceptId === conceptId)) throw new Error('Note and concept are already connected');
  preview.conceptLinks.push({ noteId, conceptId });
}
export async function removeConceptLink(noteId: string, conceptId: string): Promise<void> {
  if (native()) return invoke('remove_concept_link', { noteId, conceptId });
  if (!preview.conceptLinks.some(link => link.noteId === noteId && link.conceptId === conceptId)) throw new Error('Connection no longer exists');
  preview.conceptLinks = preview.conceptLinks.filter(link => link.noteId !== noteId || link.conceptId !== conceptId);
}
export async function addConceptPair(a: string, b: string): Promise<void> {
  if (!a || !b || a === b) throw new Error('Choose two different concepts');
  const [conceptAId, conceptBId] = a < b ? [a, b] : [b, a];
  if (native()) return invoke('add_concept_pair', { a, b });
  if (!preview.concepts.some(item => item.id === a) || !preview.concepts.some(item => item.id === b)) throw new Error('Concept no longer exists');
  if (preview.conceptPairs.some(link => link.conceptAId === conceptAId && link.conceptBId === conceptBId)) throw new Error('Concepts are already connected');
  preview.conceptPairs.push({ conceptAId, conceptBId });
}
export async function removeConceptPair(a: string, b: string): Promise<void> {
  if (!a || !b || a === b) throw new Error('Choose two different concepts');
  const [conceptAId, conceptBId] = a < b ? [a, b] : [b, a];
  if (native()) return invoke('remove_concept_pair', { a, b });
  if (!preview.conceptPairs.some(link => link.conceptAId === conceptAId && link.conceptBId === conceptBId)) throw new Error('Connection no longer exists');
  preview.conceptPairs = preview.conceptPairs.filter(link => link.conceptAId !== conceptAId || link.conceptBId !== conceptBId);
}

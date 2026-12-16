import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KnowledgeMapPage } from './KnowledgeMapPage';
import { NotesPage } from './NotesPage';
import { addConceptLink, addNoteLink, createConcept, deleteConcept, loadKnowledge, resetKnowledgePreview } from './services/knowledge';
import { createNote, deleteNote, loadNotes, resetNotesPreview } from './services/notes';

const seed = async () => {
  await createNote({ id: 'n1', title: 'Shared title', content: 'Drainage detail', tags: [] });
  await createNote({ id: 'n2', title: 'Shared title', content: 'Survey detail', tags: [] });
  await createConcept({ id: 'c1', name: 'Same concept', description: 'Site grading' });
  await createConcept({ id: 'c2', name: 'Same concept', description: 'BIM practice' });
};
describe('Knowledge Map and Notes connections', () => {
  beforeEach(() => { resetNotesPreview(); resetKnowledgePreview(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('links exact notes and concepts from Notes without changing content', async () => {
    await seed(); const openConcept = vi.fn();
    render(<NotesPage initialNoteId="n1" openConcept={openConcept}/>);
    expect(await screen.findByText('No connections yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Manage connections'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Link another note' }), { target: { value: 'n2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link note' }));
    await waitFor(() => expect((screen.getByRole('region', { name: 'Connections' })).textContent).toContain('n2'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Link a concept' }), { target: { value: 'c1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link concept' }));
    await waitFor(() => expect((screen.getByRole('region', { name: 'Connections' })).textContent).toContain('c1'));
    expect((await loadNotes()).find(note => note.id === 'n1')?.content).toBe('Drainage detail');
    fireEvent.click(screen.getByRole('button', { name: 'Remove connection to Shared title n2' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove connection to Shared title n2' })).not.toBeInTheDocument());
    expect(await loadNotes()).toHaveLength(2);
    const connection = within(screen.getByRole('region', { name: 'Connections' }));
    fireEvent.click(connection.getByRole('button', { name: 'Open' }));
    expect(openConcept).toHaveBeenCalledWith('c1');
  });

  it('explores immediate connections, search, history and exact note navigation', async () => {
    await seed(); await addNoteLink('n1', 'n2'); await addConceptLink('n1', 'c1');
    const openNote = vi.fn(); render(<KnowledgeMapPage openNote={openNote}/>);
    expect(await screen.findByRole('heading', { name: 'Knowledge Map' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes and concepts' }), { target: { value: 'grading' } });
    const browse = within(screen.getByRole('region', { name: 'Browse knowledge' }));
    expect(within(browse.getByRole('list')).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(browse.getByRole('button', { name: /c1.*Same concept/ }));
    const detail = within(screen.getByRole('region', { name: 'Selected knowledge' }));
    expect(detail.getByRole('heading', { name: 'Same concept' })).toBeInTheDocument();
    fireEvent.click(detail.getByRole('button', { name: /Shared title/ }));
    expect(detail.getByText('Drainage detail')).toBeInTheDocument();
    fireEvent.click(detail.getByRole('button', { name: 'Open note for editing' }));
    expect(openNote).toHaveBeenCalledWith('n1');
    fireEvent.click(detail.getByRole('button', { name: /Back/ }));
    expect(detail.getByRole('heading', { name: 'Same concept' })).toBeInTheDocument();
    expect(detail.getByRole('button', { name: /Back/ })).toBeDisabled();
  });

  it('creates, edits and confirms concept deletion, while showing missing and empty states', async () => {
    const openNote = vi.fn(); render(<KnowledgeMapPage initialNode={{ kind: 'concept', id: 'missing' }} openNote={openNote}/>);
    expect(await screen.findByText(/record is unavailable/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Create a concept'));
    fireEvent.change(screen.getByRole('textbox', { name: 'New concept name' }), { target: { value: 'Drainage Design' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create concept' }));
    expect(await screen.findByRole('heading', { name: 'Drainage Design' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Edit concept'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Concept description' }), { target: { value: 'Manual topic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save concept' }));
    await waitFor(() => expect((loadKnowledge())).resolves.toMatchObject({ concepts: [expect.objectContaining({ description: 'Manual topic' })] }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete concept' }));
    expect((await loadKnowledge()).concepts).toHaveLength(1);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete concept' }));
    await waitFor(async () => expect((await loadKnowledge()).concepts).toHaveLength(0));
    expect(await screen.findByText(/Select a note or concept/)).toBeInTheDocument();
  });
  it('reports a failed link operation without showing a connection', async () => {
    await seed(); render(<NotesPage initialNoteId="n1"/>);
    expect(await screen.findByText('No connections yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Manage connections'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Link another note' }), { target: { value: 'n2' } });
    await deleteNote('n2');
    fireEvent.click(screen.getByRole('button', { name: 'Link note' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Note no longer exists');
    expect((await loadKnowledge()).noteLinks).toEqual([]);
  });
  it('shows exact saved concept links in visual and list views and keeps interaction read-only', async () => {
    await seed(); const originalNotes = await loadNotes();
    render(<KnowledgeMapPage openNote={vi.fn()}/>);
    const browse = within(await screen.findByRole('region', { name: 'Browse knowledge' }));
    fireEvent.click(browse.getByRole('button', { name: /c1.*Same concept/ }));
    fireEvent.click(screen.getByText('Manage concept connections'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Link another concept' }), { target: { value: 'c2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link concept' }));
    await waitFor(async () => expect((await loadKnowledge()).conceptPairs).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Visual Map' }));
    const visual = within(screen.getByRole('region', { name: 'Visual Map' }));
    expect(visual.getByRole('button', { name: 'Concept Same concept c1' })).toHaveAttribute('aria-pressed', 'true');
    expect(visual.getByRole('button', { name: 'Concept Same concept c2' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Visual Map' }).querySelectorAll('line')).toHaveLength(1);
    fireEvent.click(visual.getByRole('button', { name: 'Concept Same concept c2' }));
    expect(screen.getByRole('region', { name: 'Selected knowledge' })).toHaveTextContent('c1');
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(visual.getByRole('button', { name: 'Concept Same concept c1' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Notes' }));
    expect(visual.queryByRole('button', { name: /Note Shared title/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'List Explorer' }));
    expect(within(within(screen.getByRole('region', { name: 'Browse knowledge' })).getByRole('list')).getAllByRole('button')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Remove connection to Same concept c2' }));
    await waitFor(async () => expect((await loadKnowledge()).conceptPairs).toEqual([]));
    expect(await loadNotes()).toEqual(originalNotes);
  });
  it('reports a failed concept link without displaying a saved relationship', async () => {
    await seed(); render(<KnowledgeMapPage openNote={vi.fn()}/>);
    const browse = within(await screen.findByRole('region', { name: 'Browse knowledge' }));
    fireEvent.click(browse.getByRole('button', { name: /c1.*Same concept/ }));
    fireEvent.click(screen.getByText('Manage concept connections'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Link another concept' }), { target: { value: 'c2' } });
    await deleteConcept('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Link concept' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Concept no longer exists');
    expect((await loadKnowledge()).conceptPairs).toEqual([]);
  });
});

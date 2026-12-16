import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NotesPage } from './NotesPage';
import { createNote, deleteNote, loadNotes, resetNotesPreview } from './services/notes';

const list = () => within(screen.getByRole('region', { name: 'Notes list' }));
const add = async (title: string, content: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'New note' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: title } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: content } });
  fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
  await screen.findByText('Note saved');
};

describe('Notes page', () => {
  beforeEach(resetNotesPreview);
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  it('creates, edits, reloads and searches notes with duplicate titles', async () => {
    const view = render(<NotesPage/>);
    expect(await screen.findByText(/No notes yet/)).toBeInTheDocument();
    await add('Shared title', 'Drainage detail');
    await add('Shared title', 'Personal reminder');
    expect((await loadNotes()).map(note => note.title)).toEqual(['Shared title', 'Shared title']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'drainage' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'shared' } });
    expect(list().getAllByRole('button')).toHaveLength(2);
    fireEvent.click(list().getAllByRole('button')[0]!);
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'Edited reminder' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await screen.findByText('Note saved');
    view.unmount(); render(<NotesPage/>);
    expect(await screen.findByText('Recently edited')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'Edited reminder' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    expect((await loadNotes()).some(note => note.content === 'Edited reminder')).toBe(true);
  });
  it('adds and removes multiple tags without changing content, then filters', async () => {
    render(<NotesPage/>); await screen.findByText(/No notes yet/);
    await add('Class field notes', 'Original body');
    for (const tag of ['School', 'Civil 3D']) {
      fireEvent.change(screen.getByRole('textbox', { name: 'New tag' }), { target: { value: tag } });
      fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await screen.findByText('Note saved');
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by tag' }), { target: { value: 'Civil 3D' } });
    expect(list().getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag School' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await screen.findByText('Note saved');
    expect((await loadNotes())[0]).toMatchObject({ content: 'Original body', tags: ['Civil 3D'] });
  });
  it('requires confirmation to delete and reports a missing note without losing the draft', async () => {
    render(<NotesPage/>); await screen.findByText(/No notes yet/);
    await add('Keep or delete', 'Private body');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(await loadNotes()).toHaveLength(1);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    await waitFor(async () => expect(await loadNotes()).toHaveLength(0));
    expect(await screen.findByText(/No notes yet/)).toBeInTheDocument();
    await createNote({ id: 'external', title: 'External note', content: 'Body', tags: [] });
    cleanup(); render(<NotesPage/>);
    const button = await list().findByRole('button', { name: /External note/ });
    fireEvent.click(button);
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'Unsaved edit' } });
    await deleteNote('external');
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Note no longer exists');
    expect(screen.getByRole('textbox', { name: 'Content' })).toHaveValue('Unsaved edit');
  });
});

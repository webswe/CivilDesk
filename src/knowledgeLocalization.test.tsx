import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LanguageProvider, useLanguage } from './i18n/LanguageProvider';
import { defaultLanguageSettings } from './domain/language';
import { saveLanguageSettings } from './services/language';
import { NotesPage } from './NotesPage';
import { KnowledgeMapPage } from './KnowledgeMapPage';
import { addConceptLink, createConcept, loadKnowledge, resetKnowledgePreview } from './services/knowledge';
import { createNote, loadNotes, resetNotesPreview } from './services/notes';

function SwitchLanguage() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR' })}>Test French</button><button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US' })}>Test English</button></>;
}

const renderFrench = async (page: React.ReactNode) => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  return render(<LanguageProvider><SwitchLanguage/>{page}</LanguageProvider>);
};

describe('French Notes and Knowledge Map', () => {
  beforeEach(() => { localStorage.clear(); resetNotesPreview(); resetKnowledgePreview(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

  it('keeps an unsaved note and tag draft through language changes without saving records', async () => {
    await renderFrench(<NotesPage/>);
    expect(await screen.findByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Liste des notes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle note' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Titre' }), { target: { value: 'Drainage notes' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenu' }), { target: { value: 'Keep this verbatim' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nouvelle étiquette' }), { target: { value: 'Civil 3D' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByRole('button', { name: 'Save note' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Content' })).toHaveValue('Keep this verbatim');
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await screen.findByRole('button', { name: 'Enregistrer la note' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nouvelle étiquette' })).toHaveValue('Civil 3D');
    expect(await loadNotes()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter l’étiquette' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la note' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Note enregistrée');
    expect((await loadNotes())[0]).toMatchObject({ title: 'Drainage notes', content: 'Keep this verbatim', tags: ['Civil 3D'] });
  });

  it('presents manual connections in French while preserving exact endpoints and content', async () => {
    await createNote({ id: 'n1', title: 'Same title', content: 'Original text', tags: [] });
    await createNote({ id: 'n2', title: 'Same title', content: 'Second text', tags: [] });
    await createConcept({ id: 'c1', name: 'Original concept', description: 'Source description' });
    await renderFrench(<NotesPage initialNoteId="n1"/>);
    const connections = within(await screen.findByRole('region', { name: 'Relations' }));
    fireEvent.click(await connections.findByText('Gérer les relations'));
    fireEvent.change(connections.getByRole('combobox', { name: 'Relier une autre note' }), { target: { value: 'n2' } });
    fireEvent.click(connections.getByRole('button', { name: 'Relier la note' }));
    await waitFor(async () => expect((await loadKnowledge()).noteLinks).toHaveLength(1));
    fireEvent.change(connections.getByRole('combobox', { name: 'Relier un concept' }), { target: { value: 'c1' } });
    fireEvent.click(connections.getByRole('button', { name: 'Relier le concept' }));
    await waitFor(async () => expect((await loadKnowledge()).conceptLinks).toHaveLength(1));
    expect(connections.getByRole('button', { name: 'Supprimer la relation avec Same title n2' })).toBeInTheDocument();
    expect((await loadNotes()).map(note => note.content).sort()).toEqual(['Original text', 'Second text']);
  });

  it('preserves search, selected concept, visual mode, and saved links when switching', async () => {
    await createNote({ id: 'n1', title: 'Shared title', content: 'Body', tags: [] });
    await createConcept({ id: 'c1', name: 'Shared concept', description: 'Original' });
    await addConceptLink('n1', 'c1');
    await renderFrench(<KnowledgeMapPage openNote={vi.fn()}/>);
    const search = await screen.findByRole('searchbox', { name: 'Rechercher des notes et des concepts' });
    fireEvent.change(search, { target: { value: 'Shared' } });
    const browse = within(screen.getByRole('region', { name: 'Parcourir les connaissances' }));
    fireEvent.click(browse.getByRole('button', { name: /c1.*Shared concept/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Carte visuelle' }));
    expect(screen.getByRole('region', { name: 'Carte visuelle' })).toHaveTextContent('relation enregistrée');
    const original = await loadKnowledge();
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByRole('region', { name: 'Visual Map' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search notes and concepts' })).toHaveValue('Shared');
    expect(screen.getByRole('region', { name: 'Selected knowledge' })).toHaveTextContent('Shared concept');
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await screen.findByRole('region', { name: 'Carte visuelle' })).toBeInTheDocument();
    expect(await loadKnowledge()).toEqual(original);
  });

  it('discloses the visual limit and keeps the full keyboard-accessible list', async () => {
    for (let index = 0; index < 121; index++) await createConcept({ id: `concept-${index}`, name: `Concept ${index}`, description: '' });
    await renderFrench(<KnowledgeMapPage openNote={vi.fn()}/>);
    expect(await screen.findByRole('region', { name: 'Parcourir les connaissances' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Carte visuelle' }));
    expect(screen.getByRole('status')).toHaveTextContent('120 premiers éléments');
    expect(screen.getByRole('region', { name: 'Carte visuelle' }).querySelectorAll('button')).toHaveLength(120);
    expect(screen.getByRole('region', { name: 'Carte visuelle' }).querySelector('[tabindex="0"]')).toHaveAttribute('aria-label', 'Carte visuelle défilante');
    fireEvent.click(screen.getByRole('button', { name: 'Explorateur en liste' }));
    expect(within(within(screen.getByRole('region', { name: 'Parcourir les connaissances' })).getByRole('list')).getAllByRole('button')).toHaveLength(121);
  });

  it('formats timestamps in the active locale and keeps an unsaved concept edit', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 10, 15, 14, 30).getTime());
    await createNote({ id: 'n-date', title: 'Date title', content: 'Unchanged', tags: [] });
    await createConcept({ id: 'c-date', name: 'Concept original', description: 'Original description' });
    await renderFrench(<><NotesPage initialNoteId="n-date"/><KnowledgeMapPage initialNode={{ kind: 'concept', id: 'c-date' }} openNote={vi.fn()}/></>);
    expect((await screen.findAllByText(/15 nov\. 2026/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Modifier le concept'));
    const detail = within(screen.getByRole('region', { name: 'Élément sélectionné' }));
    fireEvent.change(detail.getByRole('textbox', { name: 'Description du concept' }), { target: { value: 'Unpublished edit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await within(await screen.findByRole('region', { name: 'Selected knowledge' })).findByRole('textbox', { name: 'Concept description' })).toHaveValue('Unpublished edit');
    expect((await loadKnowledge()).concepts[0]?.description).toBe('Original description');
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await within(await screen.findByRole('region', { name: 'Élément sélectionné' })).findByRole('textbox', { name: 'Description du concept' })).toHaveValue('Unpublished edit');
  });

  it('labels an unavailable selected record in French without exposing an English placeholder', async () => {
    await renderFrench(<KnowledgeMapPage initialNode={{ kind: 'note', id: 'missing-note' }} openNote={vi.fn()}/>);
    expect(await screen.findByRole('heading', { name: 'Note indisponible' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Élément sélectionné' })).toHaveTextContent('Cet élément est indisponible');
  });
});

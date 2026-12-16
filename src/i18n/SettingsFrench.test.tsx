import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import * as notion from '../services/notion';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { LanguageSettingsPanel } from './LanguageSettings';
import { NotionSettings } from '../NotionSettings';
import { NotionWorkspace } from '../notion/Workspace';
import { BrightspaceSettings } from '../BrightspaceSettings';
import { formatNotionInstant, propertyKindLabel } from '../notion/format';
import { notionErrorText } from '../notion/errorText';
import { NotionError } from '../services/notion';
import { fr } from './catalog';
import App from '../App';

function SwitchLanguage() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR', englishOverrideDate: null })}>Test French</button>
    <button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US', englishOverrideDate: null })}>Test English</button></>;
}

beforeEach(async () => {
  localStorage.clear();
  notion.resetNotionPreview();
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Settings and Notion in French', () => {
  it('explains deterministic French days and keeps the English escape accessible', async () => {
    await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR', surpriseEnabled: true, frequency: 2, seed: 'synthetic-fixed-seed' });
    render(<LanguageProvider><LanguageSettingsPanel/></LanguageProvider>);
    expect(await screen.findByText(/CivilDesk choisit un ou deux jours/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /anglais aujourd’hui/i })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement.lang).toBe('fr-FR'));
  });

  it('translates the disconnected Notion form without contacting Notion on a language change', async () => {
    const connect = vi.spyOn(notion, 'notionConnect');
    const check = vi.spyOn(notion, 'notionCheck');
    render(<LanguageProvider><SwitchLanguage/><NotionSettings/></LanguageProvider>);
    const token = await screen.findByLabelText('Jeton de connexion') as HTMLInputElement;
    fireEvent.change(token, { target: { value: 'synthetic-unsaved-token' } });
    expect(screen.getByText(/Consultation uniquement/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByLabelText('Connection token')).toHaveValue('synthetic-unsaved-token');
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await screen.findByLabelText('Jeton de connexion')).toHaveValue('synthetic-unsaved-token');
    expect(connect).not.toHaveBeenCalled();
    expect(check).not.toHaveBeenCalled();
  });

  it('translates Brightspace controls without changing its saved fields', async () => {
    render(<LanguageProvider><SwitchLanguage/><BrightspaceSettings/></LanguageProvider>);
    expect(await screen.findByLabelText('Adresse du portail Brightspace')).toBeInTheDocument();
    expect(await screen.findByText(/Aucun paquet D2L-CLI n’est approuvé/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vérifier les fonctions' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Adresse du portail Brightspace'), { target: { value: 'https://synthetic.example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByLabelText('Brightspace portal origin')).toHaveValue('https://synthetic.example.test');
    expect(screen.getByText(/Capability inspection requires an independently approved/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inspect capabilities' })).toBeDisabled();
  });

  it('keeps the selected Notion page and external content during in-place switching', async () => {
    await notion.notionConnect('ntn_frontend_test_token_123456');
    const search = vi.spyOn(notion, 'notionSearch');
    render(<LanguageProvider><SwitchLanguage/><NotionWorkspace onBack={() => {}}/></LanguageProvider>);
    const nav = await screen.findByRole('complementary', { name: 'Navigation Notion' });
    fireEvent.click(await within(nav).findByRole('button', { name: 'Study notes (sample)' }));
    expect(await screen.findByRole('heading', { name: 'Study notes (sample)', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Fil d’Ariane Notion' })).toBeInTheDocument();
    const calls = search.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Notion breadcrumb' })).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Study notes (sample)', level: 1 })).toBeInTheDocument();
    expect(search).toHaveBeenCalledTimes(calls);
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    await screen.findByRole('navigation', { name: 'Fil d’Ariane Notion' });
    expect(search).toHaveBeenCalledTimes(calls);
    expect(screen.getByText(/Sample text from a Notion page/)).toBeInTheDocument();
  });

  it('formats Notion dates and app-owned property kinds without altering raw values', () => {
    const raw = '2026-11-15';
    expect(formatNotionInstant(raw, 'fr-FR')).toMatch(/15 nov/);
    expect(formatNotionInstant(raw, 'en-US')).toMatch(/Nov 15/);
    expect(raw).toBe('2026-11-15');
    expect(propertyKindLabel('last_edited_time', 'fr-FR')).toBe('Dernière modification');
  });

  it('uses stable error kinds and preserves unknown service details', () => {
    const translate = (key: keyof typeof fr) => fr[key];
    expect(notionErrorText(new NotionError('auth_failed', 'External English detail'), 'fr-FR', translate)).toMatch(/jeton/);
    expect(notionErrorText(new NotionError('invalid_response', 'External English detail'), 'fr-FR', translate)).toBe('External English detail');
  });

  it('shows the existing onboarding and About page in French', async () => {
    render(<LanguageProvider><App/></LanguageProvider>);
    fireEvent.change(await screen.findByLabelText('Comment vous appeler ?'), { target: { value: 'Camille' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrer dans CivilDesk' }));
    await screen.findByRole('heading', { name: /Camille/ });
    fireEvent.click(screen.getByRole('button', { name: 'À propos' }));
    expect(await screen.findByRole('heading', { name: 'À propos de CivilDesk' })).toBeInTheDocument();
    expect(screen.getByText(/Vos données restent sur cet ordinateur/)).toBeInTheDocument();
  });
});

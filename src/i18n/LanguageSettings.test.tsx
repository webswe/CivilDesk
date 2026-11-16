import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider } from './LanguageProvider';
import { LanguageSettingsPanel } from './LanguageSettings';
import { defaultLanguageSettings } from '../domain/language';
import { loadLanguageSettings, saveLanguageSettings } from '../services/language';

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

it('switches to French, keeps user data untouched, and offers an English escape', async () => {
  localStorage.setItem('unrelated-note', 'My original note');
  render(<LanguageProvider><LanguageSettingsPanel/></LanguageProvider>);
  fireEvent.change(screen.getByLabelText('Interface language'), { target: { value: 'fr-FR' } });
  await screen.findByRole('heading', { name: 'Langue' });
  expect(document.documentElement.lang).toBe('fr-FR');
  expect(localStorage.getItem('unrelated-note')).toBe('My original note');
  fireEvent.click(screen.getByRole('button', { name: 'Passer à l’anglais aujourd’hui' }));
  await screen.findByRole('heading', { name: 'Language' });
  expect((await loadLanguageSettings()).manualLocale).toBe('fr-FR');
  expect((await loadLanguageSettings()).englishOverrideDate).not.toBeNull();
});

it('persists a private seed when surprise days are enabled', async () => {
  await saveLanguageSettings(defaultLanguageSettings);
  render(<LanguageProvider><LanguageSettingsPanel/></LanguageProvider>);
  const toggle = await screen.findByRole('checkbox', { name: 'Enable surprise French days' });
  fireEvent.click(toggle);
  await waitFor(async () => expect((await loadLanguageSettings()).surpriseEnabled).toBe(true));
  expect((await loadLanguageSettings()).seed).toBeTruthy();
  expect((await loadLanguageSettings()).manualLocale).toBeNull();
});

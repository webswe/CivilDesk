import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { fr } from './catalog';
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
  fireEvent.click(screen.getByRole('button', { name: 'Return to French now' }));
  await screen.findByRole('heading', { name: 'Langue' });
  expect(document.documentElement.lang).toBe('fr-FR');
  expect((await loadLanguageSettings()).englishOverrideDate).toBeNull();
  expect(localStorage.getItem('unrelated-note')).toBe('My original note');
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

it('falls back to English instead of displaying an internal key when a French entry is missing', async () => {
  const original = fr['goal.new'];
  fr['goal.new'] = '';
  try {
    await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
    function Probe() { const { locale, t } = useLanguage(); return <><span data-testid="active-locale">{locale}</span><span>{t('goal.new')}</span></>; }
    render(<LanguageProvider><Probe/></LanguageProvider>);
    await waitFor(() => expect(screen.getByTestId('active-locale')).toHaveTextContent('fr-FR'));
    expect(screen.getByText('New goal')).toBeInTheDocument();
    expect(screen.queryByText('goal.new')).not.toBeInTheDocument();
  } finally {
    fr['goal.new'] = original;
  }
});

import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { LanguageProvider } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { loadLanguageSettings, saveLanguageSettings } from '../services/language';

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

it('renders French onboarding and navigation without translating the entered name', async () => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  render(<LanguageProvider><App/></LanguageProvider>);
  fireEvent.change(await screen.findByLabelText('Comment vous appeler ?'), { target: { value: 'Riley Original' } });
  fireEvent.click(screen.getByRole('button', { name: /Entrer dans CivilDesk/ }));
  const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
  expect(within(nav).getByRole('button', { name: 'Ma journée' })).toBeInTheDocument();
  expect(screen.getByText('Riley Original')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
  expect(await screen.findByRole('heading', { name: 'Langue' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'English for today' }));
  expect(await screen.findByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  expect((await loadLanguageSettings()).manualLocale).toBe('fr-FR');
});

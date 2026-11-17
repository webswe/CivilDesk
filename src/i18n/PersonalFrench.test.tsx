import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { loadPersonal, resetPersonalPreview, saveGoal, saveHabit, saveRoutine } from '../services/personal';
import { previewWorkspace } from '../services/workspace';
import { resetAcademicPreview } from '../services/academic';
import { localDate } from '../domain/scheduling';
import { personalCount } from '../personal/format';
import { en, fr } from './catalog';

function LanguageSwitch() {
  const { settings, setSettings } = useLanguage();
  return <div><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR', englishOverrideDate: null })}>Test French</button>
    <button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US', englishOverrideDate: null })}>Test English</button></div>;
}

beforeEach(() => {
  localStorage.clear(); resetPersonalPreview(); resetAcademicPreview();
  const workspace = previewWorkspace(); workspace.tasks = []; workspace.sessions = []; workspace.events = [];
});
afterEach(() => cleanup());

it('uses natural French singular and plural forms for personal counts', () => {
  const translate = (key: keyof typeof fr, values?: Record<string, string | number>) => fr[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? ''));
  expect(personalCount(0, 'fr-FR', translate, 'week.runOne', 'week.runMany')).toBe('0 exécutions');
  expect(personalCount(1, 'fr-FR', translate, 'week.runOne', 'week.runMany')).toBe('1 exécution');
  expect(personalCount(2, 'fr-FR', translate, 'week.runOne', 'week.runMany')).toBe('2 exécutions');
});

it('keeps a real goal-service rejection visible and retranslates it in the open progress dialog', async () => {
  const today = localDate();
  const input = { id: 'synthetic-goal', title: 'Synthetic goal', description: '', kind: 'numeric' as const, target: 5, unit: '', period: null, startDate: today, targetDate: null };
  await saveGoal(input, today);
  await enter('en-US', true); personal('Goals', 'en-US');
  fireEvent.click(screen.getByRole('button', { name: 'Show details for Synthetic goal' }));
  fireEvent.click(screen.getByRole('button', { name: 'Log progress for Synthetic goal' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /Amount/ }), { target: { value: '1' } });
  resetPersonalPreview(); // Simulate a record removed after the view was loaded.
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save progress' }));
  expect(await within(dialog).findByText(en['error.goal.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(dialog).findByText(fr['error.goal.notFound'])).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await within(dialog).findByText(en['error.goal.notFound'])).toBeInTheDocument();
  expect((await loadPersonal()).goalEntries).toHaveLength(0);
  expect(within(dialog).getByRole('spinbutton', { name: /Amount/ })).toHaveValue(1);
  await saveGoal(input, today);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save progress' }));
  await waitFor(async () => expect((await loadPersonal()).goalEntries).toHaveLength(1));
});

async function enter(locale: 'en-US' | 'fr-FR', switcher = false) {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: locale });
  render(<LanguageProvider>{switcher && <LanguageSwitch/>}<App/></LanguageProvider>);
  fireEvent.change(await screen.findByLabelText(locale === 'fr-FR' ? 'Comment vous appeler ?' : 'What should we call you?'), { target: { value: 'Riley' } });
  fireEvent.click(screen.getByRole('button', { name: locale === 'fr-FR' ? /Entrer dans CivilDesk/ : /Enter CivilDesk/ }));
  await screen.findByRole('heading', { name: /Riley/ });
}
function personal(tab: string, locale: 'en-US' | 'fr-FR' = 'fr-FR') {
  fireEvent.click(within(screen.getByRole('navigation', { name: locale === 'fr-FR' ? 'Navigation principale' : 'Main navigation' })).getByRole('button', { name: locale === 'fr-FR' ? 'Personnel' : 'Personal' }));
  fireEvent.click(within(screen.getByRole('group', { name: locale === 'fr-FR' ? 'Vue personnelle' : 'Personal view' })).getByRole('button', { name: tab }));
}

it('uses French goal forms, history and accessible actions while keeping duplicate titles unchanged', async () => {
  const today = localDate();
  for (const id of ['goal-one', 'goal-two']) await saveGoal({ id, title: 'Read original notes', description: '', kind: 'numeric', target: 3, unit: 'books', period: null, startDate: today, targetDate: null }, today);
  await enter('fr-FR'); personal('Objectifs');
  expect(screen.getAllByRole('button', { name: 'Afficher les détails de Read original notes' })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Nouvel objectif' }));
  expect(within(screen.getByRole('dialog')).getByLabelText('Type')).toHaveTextContent('Total mesuré');
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Afficher les détails de Read original notes' })[0]!);
  expect(screen.getByRole('heading', { name: 'Historique de progression' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Enregistrer une progression pour Read original notes' })[0]!);
  expect(within(screen.getByRole('dialog')).getByLabelText('Quantité (books)')).toBeInTheDocument();
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Quantité (books)'), { target: { value: '1' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer la progression' }));
  const remove = await screen.findByRole('button', { name: /Retirer l’entrée de 1 books du/ });
  fireEvent.click(remove);
  await waitFor(async () => expect((await loadPersonal()).goalEntries[0]?.voidedAtMs).not.toBeNull());
  expect(screen.getByText(/conservée dans l’historique/)).toBeInTheDocument();
  expect((await loadPersonal()).goals.map(goal => goal.title)).toEqual(['Read original notes', 'Read original notes']);
});

it('shows French habit schedules, weekday labels, and check-in undo without changing records on language switch', async () => {
  const today = localDate();
  await saveHabit({ id: 'habit-one', name: 'Read original notes', description: '', frequency: 'weekly', targetCount: 2, preferredDays: [0, 2], startDate: today }, today);
  await enter('fr-FR', true); personal('Habitudes');
  expect(screen.getByText(/fois par semaine/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Modifier Read original notes' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole('group', { name: 'Jours préférés (facultatif)' })).toHaveTextContent('lun.');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Valider Read original notes' }));
  await screen.findByRole('checkbox', { name: 'Annuler la validation du jour pour Read original notes' });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Annuler la validation du jour pour Read original notes' }));
  await waitFor(async () => expect((await loadPersonal()).habitCheckins).toHaveLength(0));
  const before = JSON.stringify(await loadPersonal());
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  await screen.findByRole('checkbox', { name: 'Check in Read original notes' });
  expect(JSON.stringify(await loadPersonal())).toBe(before);
});

it('preserves unsaved goal, habit and routine drafts during in-place language changes', async () => {
  await enter('en-US', true); personal('Goals', 'en-US');
  fireEvent.click(screen.getByRole('button', { name: 'New goal' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Title'), { target: { value: 'My original goal' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(screen.getByRole('dialog')).findByLabelText('Titre')).toHaveValue('My original goal');
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await within(screen.getByRole('dialog')).findByLabelText('Title')).toHaveValue('My original goal');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  personal('Habits', 'en-US');
  fireEvent.click(screen.getByRole('button', { name: 'New habit' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Name'), { target: { value: 'My original habit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(screen.getByRole('dialog')).findByLabelText('Nom')).toHaveValue('My original habit');
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  await within(screen.getByRole('dialog')).findByLabelText('Name');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  personal('Routines', 'en-US');
  fireEvent.click(screen.getByRole('button', { name: 'New routine' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Name'), { target: { value: 'My original routine' } });
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Step 1'), { target: { value: 'My original step' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  expect(await within(screen.getByRole('dialog')).findByLabelText('Nom')).toHaveValue('My original routine');
  expect(within(screen.getByRole('dialog')).getByLabelText('Étape 1')).toHaveValue('My original step');
  expect((await loadPersonal()).routines).toHaveLength(0);
});

it('keeps routine execution snapshots and selected review week when switching languages', async () => {
  await saveRoutine({ id: 'routine-one', name: 'My original routine', description: '', scheduleDays: [], scheduleTime: null, steps: [{ id: 'step-one', title: 'My original step' }] });
  await enter('fr-FR', true); personal('Routines');
  fireEvent.click(screen.getByRole('button', { name: 'Commencer My original routine' }));
  expect(await screen.findByRole('group', { name: 'Liste d’étapes pour My original routine' })).toHaveTextContent('My original step');
  fireEvent.click(screen.getByRole('checkbox', { name: 'My original step' }));
  await waitFor(async () => expect((await loadPersonal()).executions[0]?.steps[0]?.doneAtMs).not.toBeNull());
  fireEvent.click(screen.getByRole('checkbox', { name: 'My original step' }));
  await waitFor(async () => expect((await loadPersonal()).executions[0]?.steps[0]?.doneAtMs).toBeNull());
  fireEvent.click(screen.getByRole('checkbox', { name: 'My original step' }));
  await waitFor(async () => expect((await loadPersonal()).executions[0]?.steps[0]?.doneAtMs).not.toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Terminer la routine' }));
  await waitFor(async () => expect((await loadPersonal()).executions[0]?.completedAtMs).not.toBeNull());
  const before = JSON.stringify((await loadPersonal()).executions);
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByText(/Completed today at/)).toBeInTheDocument();
  expect(JSON.stringify((await loadPersonal()).executions)).toBe(before);
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  fireEvent.click(within(await screen.findByRole('group', { name: 'Vue personnelle' })).getByRole('button', { name: 'Semaine' }));
  expect(screen.getByText('1 exécution terminée.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Semaine précédente' }));
  expect(screen.getByText('Semaine du', { exact: false })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByText('Week of', { exact: false })).toBeInTheDocument();
  expect(JSON.stringify((await loadPersonal()).executions)).toBe(before);
});

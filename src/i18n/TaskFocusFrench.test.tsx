import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { previewWorkspace, saveTask, type TaskInput } from '../services/workspace';
import { generateRecurring, loadPersonal, resetPersonalPreview } from '../services/personal';
import { resetAcademicPreview } from '../services/academic';
import { localDate } from '../domain/scheduling';

function Switcher() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US', englishOverrideDate: null })}>Test English</button>
    <button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR', englishOverrideDate: null })}>Test French</button></>;
}
const task = (over: Partial<TaskInput>): TaskInput => ({ id: crypto.randomUUID(), title: 'Original task', description: '', category: 'Personal', priority: 'normal', dueDate: null, dueTime: null, subtasks: [], reminderOffsetMinutes: null, ...over });
beforeEach(() => {
  localStorage.clear(); resetPersonalPreview(); resetAcademicPreview();
  const workspace = previewWorkspace(); workspace.tasks = []; workspace.sessions = []; workspace.events = []; workspace.progression.xp = 0; workspace.progression.history = [];
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function enter() {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  render(<LanguageProvider><Switcher/><App/></LanguageProvider>);
  fireEvent.change(await screen.findByLabelText('Comment vous appeler ?'), { target: { value: 'Riley' } });
  fireEvent.click(screen.getByRole('button', { name: /Entrer dans CivilDesk/ }));
  await screen.findByRole('heading', { name: /Riley/ });
}
function nav(name: string, language: 'fr' | 'en' = 'fr') {
  fireEvent.click(within(screen.getByRole('navigation', { name: language === 'fr' ? 'Navigation principale' : 'Main navigation' })).getByRole('button', { name }));
}
function personal() { nav('Personnel'); }

it('creates, edits, completes, reopens, and deletes a task through French controls', async () => {
  await enter(); personal();
  fireEvent.click(screen.getByRole('button', { name: 'Nouvelle tâche' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Read original notes' } });
  expect(within(dialog).getByRole('option', { name: 'Personnel' })).toHaveValue('Personal');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la tâche' }));
  expect(await screen.findByText('Read original notes')).toBeInTheDocument();
  const id = previewWorkspace().tasks[0]!.id;
  fireEvent.click(screen.getByRole('button', { name: 'Terminer Read original notes' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer les tâches' }), { target: { value: 'done' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Rouvrir Read original notes' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer les tâches' }), { target: { value: 'open' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Modifier Read original notes' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Read original draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await within(screen.getByRole('dialog')).findByRole('textbox', { name: 'Title' })).toHaveValue('Read original draft');
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  await within(screen.getByRole('dialog')).findByRole('textbox', { name: 'Titre' });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer la tâche' }));
  expect(await screen.findByText('Read original draft')).toBeInTheDocument();
  expect(previewWorkspace().tasks[0]!.id).toBe(id);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByRole('button', { name: 'Supprimer Read original draft' }));
  expect(confirm).toHaveBeenCalledWith('Supprimer « Read original draft » ? Les récompenses acquises seront conservées.');
  expect(previewWorkspace().tasks).toHaveLength(1);
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Supprimer Read original draft' }));
  await waitFor(() => expect(previewWorkspace().tasks).toHaveLength(0));
});

it('keeps task search and filter state during language switching without mutating records', async () => {
  await saveTask(task({ id: 'unchanged', title: 'Original task', dueDate: localDate(), dueTime: '14:30', category: 'My custom category' }));
  await enter(); personal();
  const before = JSON.stringify(previewWorkspace().tasks);
  fireEvent.change(screen.getByRole('textbox', { name: 'Rechercher des tâches' }), { target: { value: 'Original' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer les tâches' }), { target: { value: 'all' } });
  expect(screen.getByText(/14:30/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByRole('textbox', { name: 'Search tasks' })).toHaveValue('Original');
  expect(screen.getByRole('combobox', { name: 'Filter tasks' })).toHaveValue('all');
  expect(screen.getByText('My custom category')).toBeInTheDocument();
  expect(JSON.stringify(previewWorkspace().tasks)).toBe(before);
});

it('keeps a running Focus session and task association through language changes', async () => {
  await saveTask(task({ id: 'focus-task', title: 'Original focus task' }));
  await enter(); nav('Concentration');
  expect(screen.getByRole('heading', { name: 'Votre séance' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Travail en cours' }), { target: { value: 'focus-task' } });
  fireEvent.click(screen.getByRole('button', { name: 'Commencer la concentration' }));
  await waitFor(() => expect(previewWorkspace().sessions).toHaveLength(1));
  const before = JSON.stringify(previewWorkspace().sessions);
  const rewardBefore = previewWorkspace().progression.xp;
  const timerBefore = screen.getByRole('timer').textContent!;
  expect(screen.getByRole('status')).toHaveTextContent('Séance en cours');
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByText('Focus is on. Pip stays quiet.')).toBeInTheDocument();
  const timerAfter = screen.getByRole('timer').textContent!;
  const seconds = (value: string) => { const [minutes, remainder] = value.split(':').map(Number); return minutes! * 60 + remainder!; };
  expect(seconds(timerAfter)).toBeLessThanOrEqual(seconds(timerBefore));
  expect(JSON.stringify(previewWorkspace().sessions)).toBe(before);
  expect(previewWorkspace().sessions[0]!.taskId).toBe('focus-task');
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  await screen.findByText('Séance en cours. Pip reste discret.');
  expect(previewWorkspace().sessions).toHaveLength(1);
  expect(previewWorkspace().progression.xp).toBe(rewardBefore);
  fireEvent.click(screen.getByRole('button', { name: 'Mettre en pause' }));
  await waitFor(() => expect(previewWorkspace().sessions[0]!.status).toBe('paused'));
  expect(screen.getByRole('status')).toHaveTextContent('En pause');
  fireEvent.click(screen.getByRole('button', { name: 'Reprendre' }));
  await waitFor(() => expect(previewWorkspace().sessions[0]!.status).toBe('running'));
});

it('formats completed Focus history in French with singular duration and local date', async () => {
  await saveTask(task({ id: 'history-task', title: 'Original history title' }));
  const now = Date.now();
  previewWorkspace().sessions.push({ id: 'focus-history', taskId: 'history-task', status: 'completed', durationMinutes: 1, breakMinutes: 5, startedAtMs: now - 60_000, runStartedAtMs: null, elapsedMs: 60_000, finishedAtMs: now, courseId: null, studyBlockId: null });
  await enter(); nav('Concentration');
  expect(screen.getByText('1 séance terminée · 1 minute de concentration prévue')).toBeInTheDocument();
  expect(screen.getByText(/1 minute · Original history title/)).toBeInTheDocument();
  expect(screen.getByText(new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(now)))).toBeInTheDocument();
});

it('creates a French recurrence, skips and restores one occurrence without duplicates', async () => {
  await enter(); personal();
  fireEvent.click(screen.getByText(/Responsabilités récurrentes \(0\)/));
  fireEvent.click(screen.getByRole('button', { name: 'Nouvelle tâche récurrente' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Original rent reminder' } });
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Fréquence' }), { target: { value: 'daily' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer la tâche récurrente' }));
  await screen.findByRole('button', { name: 'Ignorer la prochaine occurrence de Original rent reminder' });
  expect((await loadPersonal()).rules[0]!.title).toBe('Original rent reminder');
  const before = (await loadPersonal()).occurrences.length;
  fireEvent.click(screen.getByRole('button', { name: 'Ignorer la prochaine occurrence de Original rent reminder' }));
  const restore = await screen.findByRole('button', { name: /Restaurer Original rent reminder le/ });
  expect((await loadPersonal()).occurrences.length).toBe(before);
  fireEvent.click(restore);
  await waitFor(async () => expect((await loadPersonal()).occurrences.filter(item => item.status === 'skipped')).toHaveLength(0));
  const occurrences = (await loadPersonal()).occurrences;
  expect(new Set(occurrences.map(item => `${item.ruleId}:${item.occurrenceDate}`)).size).toBe(occurrences.length);
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  await screen.findByText(/Recurring responsibilities/);
  expect((await loadPersonal()).rules[0]!.title).toBe('Original rent reminder');
});

it('validates a weekly recurrence in French and describes weekly and monthly schedules', async () => {
  await enter(); personal();
  fireEvent.click(screen.getByText(/Responsabilités récurrentes \(0\)/));
  fireEvent.click(screen.getByRole('button', { name: 'Nouvelle tâche récurrente' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Original weekly title' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la tâche récurrente' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Choisissez au moins un jour de la semaine.');
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'lun.' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la tâche récurrente' }));
  expect(await screen.findByText(/Chaque semaine : lundi/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Nouvelle tâche récurrente' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Original monthly title' } });
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Fréquence' }), { target: { value: 'monthly' } });
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('spinbutton', { name: 'Jour du mois' }), { target: { value: '31' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer la tâche récurrente' }));
  expect(await screen.findByText(/Le 31 de chaque mois/)).toBeInTheDocument();
  const before = (await loadPersonal()).occurrences;
  await generateRecurring(localDate()); await generateRecurring(localDate());
  expect((await loadPersonal()).occurrences).toEqual(before);
  expect((await loadPersonal()).rules.map(rule => rule.title)).toEqual(['Original weekly title', 'Original monthly title']);
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { AchievementsPage, CustomizationPage } from './ProductivityPages';
import { NotificationsPage } from './NotificationsPage';
import { LanguageProvider, useLanguage } from './i18n/LanguageProvider';
import { defaultLanguageSettings } from './domain/language';
import { saveLanguageSettings } from './services/language';
import { defaultWorkspaceForTests } from './test/fixtures';
import { claimReminder } from './services/calendar';
import { loadWorkspace, previewWorkspace, saveTask } from './services/workspace';

function SwitchLanguage() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR' })}>Test French</button><button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US' })}>Test English</button></>;
}
async function renderFrench(page: React.ReactNode) {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  return render(<LanguageProvider><SwitchLanguage/>{page}</LanguageProvider>);
}

describe('French Pip, achievements and reminders', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

  it('localizes cosmetic states and preserves the unsaved preview across language changes', async () => {
    const equip = vi.fn(async () => undefined);
    const data = defaultWorkspaceForTests();
    data.progression.unlocked = ['scarf']; data.progression.earned = ['first_task'];
    await renderFrench(<CustomizationPage data={data} goTo={vi.fn()} state="awake" reducedMotion={true} equip={equip}/>);
    const dusk = await screen.findByText('Pip crépuscule');
    expect(within(dusk.closest('article')!).getByRole('button', { name: 'Verrouillé' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu de Pip sauge' }));
    expect(screen.getByText('Aperçu : Pip sauge')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByText('Previewing Sage Pip')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await screen.findByText('Aperçu : Pip sauge')).toBeInTheDocument();
    expect(equip).not.toHaveBeenCalled();
    expect(data.progression.styleId).toBe('classic');
    expect(screen.getByRole('img', { name: /Pip est éveillé/ })).toHaveClass('still');
  });

  it('renders stable achievement IDs with French titles, requirements, progress and history', async () => {
    const data = defaultWorkspaceForTests();
    data.progression.xp = 1250; data.progression.level = 4;
    data.progression.earned = ['first_task'];
    data.progression.history = [{ id: 'reward-1', kind: 'task_completed', sourceId: 'task-1', occurredAtMs: new Date(2026, 10, 15, 14, 30).getTime(), xp: 25 }];
    const before = structuredClone(data.progression);
    await renderFrench(<AchievementsPage data={data} goTo={vi.fn()}/>);
    expect(await screen.findByRole('heading', { name: 'Premier pas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sur votre lancée' })).toBeInTheDocument();
    expect(screen.getByText('Progression : 1 sur 5')).toBeInTheDocument();
    expect(screen.getByText('Récompense : Style Pip baie')).toBeInTheDocument();
    expect(screen.getByText(/Tâche terminée · \+25 XP/)).toBeInTheDocument();
    expect(screen.getByText(/15 nov\. 2026/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByRole('heading', { name: 'First step' })).toBeInTheDocument();
    expect(data.progression).toEqual(before);
  });

  it('keeps a quiet-hours draft and user task title while updating reminder labels and dates', async () => {
    const data = defaultWorkspaceForTests();
    data.tasks.push({ id: 'task-reminder', title: 'Drainage dossier', description: '', category: '', priority: 'normal', dueDate: '2026-11-16', dueTime: '15:00', subtasks: [], reminderOffsetMinutes: 30, createdAtMs: 1, updatedAtMs: 1, completedAtMs: null, firstCompletedAtMs: null, projectId: null });
    const save = vi.fn(async () => undefined);
    await renderFrench(<NotificationsPage data={data} save={save}/>);
    expect(await screen.findByRole('heading', { name: 'Rappels' })).toBeInTheDocument();
    expect(screen.getByText('Drainage dossier')).toBeInTheDocument();
    expect(screen.getByText(/Heures de silence : 22:00–8:00/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Début des heures de silence'), { target: { value: '21:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
    expect(await screen.findByLabelText('Quiet hours start')).toHaveValue('21:00');
    fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
    expect(await screen.findByLabelText('Début des heures de silence')).toHaveValue('21:00');
    expect(save).not.toHaveBeenCalled();
    expect(data.reminderPreferences.quietStart).toBe('22:00');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les préférences de rappel' }));
    expect(save).toHaveBeenCalledWith({ enabled: true, quietStart: '21:00', quietEnd: '08:00' });
  });

  it('localizes a claimed in-app reminder without claiming it again on English override', async () => {
    const prior = new Date(); prior.setDate(prior.getDate() - 1);
    const dueDate = `${prior.getFullYear()}-${String(prior.getMonth() + 1).padStart(2, '0')}-${String(prior.getDate()).padStart(2, '0')}`;
    const id = `reminder-${crypto.randomUUID()}`;
    await saveTask({ id, title: 'Original inspection title', description: '', category: 'Personal', priority: 'normal', dueDate, dueTime: '23:00', subtasks: [], reminderOffsetMinutes: 30 });
    // Keep this reminder-flow test independent of the host's current quiet hours.
    previewWorkspace().reminderPreferences.quietStart = '00:00';
    previewWorkspace().reminderPreferences.quietEnd = '00:00';
    previewWorkspace().progression.xp = 1250;
    previewWorkspace().progression.level = 4;
    previewWorkspace().progression.earned = ['first_task'];
    previewWorkspace().progression.history = [{ id: 'existing-reward', kind: 'task_completed', sourceId: 'earlier-task', occurredAtMs: Date.now() - 86400000, xp: 25 }];
    await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
    render(<LanguageProvider><App/></LanguageProvider>);
    fireEvent.change(await screen.findByLabelText('Comment vous appeler ?'), { target: { value: 'Camille' } });
    fireEvent.click(screen.getByRole('button', { name: /Entrer dans CivilDesk/ }));
    expect(await screen.findByText('Rappel : Original inspection title')).toBeInTheDocument();
    expect(screen.getByText(/Niveau 4 · 1\s250 XP/)).toBeInTheDocument();
    const before = await loadWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'English for today' }));
    expect(await screen.findByText('Reminder: Original inspection title')).toBeInTheDocument();
    expect(await loadWorkspace()).toEqual(before);
    const scheduledAtMs = new Date(`${dueDate}T22:30:00`).getTime();
    expect(await claimReminder('task', id, scheduledAtMs)).toBe(false);
    expect(previewWorkspace().progression.history).toEqual(before.progression.history);
  });
});

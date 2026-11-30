import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { loadLanguageSettings, saveLanguageSettings } from '../services/language';
import { loadAcademic, resetAcademicPreview } from '../services/academic';
import { loadStudy, resetStudyPreview } from '../services/study';
import { previewWorkspace } from '../services/workspace';
import { localDate } from '../domain/scheduling';
import { addDays } from '../domain/agenda';
import { displayDate, displayNumber, displayTime } from './format';
import { studyDuration } from './studyFormat';
import { en, fr } from './catalog';
import { ClassInformation } from '../ClassInformation';
import type { BrightspaceGradeItem, ClassSnapshot } from '../services/brightspace';

function Switcher() {
  const { settings, setSettings } = useLanguage();
  return <><button onClick={() => void setSettings({ ...settings, manualLocale: 'en-US', englishOverrideDate: null })}>Test English</button>
    <button onClick={() => void setSettings({ ...settings, manualLocale: 'fr-FR', englishOverrideDate: null })}>Test French</button></>;
}
const dialog = () => screen.getByRole('dialog');
const tomorrow = () => localDate(addDays(new Date(), 1));

beforeEach(() => {
  localStorage.clear(); resetAcademicPreview(); resetStudyPreview();
  const workspace = previewWorkspace(); workspace.tasks = []; workspace.sessions = []; workspace.events = []; workspace.progression.xp = 0; workspace.progression.history = [];
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function enterFrench() {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  render(<LanguageProvider><Switcher/><App/></LanguageProvider>);
  fireEvent.change(await screen.findByLabelText('Comment vous appeler ?'), { target: { value: 'Riley' } });
  fireEvent.click(screen.getByRole('button', { name: /Entrer dans CivilDesk/ }));
  await screen.findByRole('heading', { name: /Riley/ });
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Navigation principale' })).getByRole('button', { name: 'Études' }));
}

async function createCourse(code = 'CIV 201', name = 'Structures and Design') {
  fireEvent.click(screen.getByRole('button', { name: 'Créer votre premier semestre' }));
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Nom' }), { target: { value: 'Fall 2026' } });
  fireEvent.change(within(dialog()).getByLabelText('Date de début'), { target: { value: '2026-01-01' } });
  fireEvent.change(within(dialog()).getByLabelText('Date de fin'), { target: { value: '2027-12-31' } });
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Enregistrer le semestre' }));
  await screen.findByText('Semestre actif');
  fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter un cours' })[0]!);
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Code du cours' }), { target: { value: code } });
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Nom du cours' }), { target: { value: name } });
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Enregistrer le cours' }));
  await screen.findByRole('button', { name: new RegExp(code) });
}

it('creates coursework in French, keeps duplicate titles and preserves the selected course and filter across a language switch', async () => {
  await enterFrench();
  expect(screen.getByRole('heading', { name: 'Aucun semestre' })).toBeInTheDocument();
  await createCourse();
  for (let i = 0; i < 2; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un travail' }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Titre' }), { target: { value: 'Bridge analysis' } });
    fireEvent.change(within(dialog()).getByLabelText('Échéance'), { target: { value: tomorrow() } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Enregistrer le travail' }));
    await waitFor(() => expect(previewWorkspace().tasks).toHaveLength(i + 1));
  }
  const before = JSON.stringify({ academic: await loadAcademic(), tasks: previewWorkspace().tasks });
  expect(new Set(previewWorkspace().tasks.map(task => task.id)).size).toBe(2);
  fireEvent.click(screen.getByRole('button', { name: /CIV 201/ }));
  fireEvent.click(screen.getByRole('button', { name: /Devoirs/ }));
  expect(screen.getByRole('list', { name: 'Travaux de cours' })).toHaveTextContent('Demain');
  expect(screen.getAllByRole('button', { name: 'Terminer Bridge analysis' })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByRole('button', { name: /Assignments/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: 'CIV 201' })).toBeInTheDocument();
  expect(JSON.stringify({ academic: await loadAcademic(), tasks: previewWorkspace().tasks })).toBe(before);
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  await screen.findByRole('button', { name: /Devoirs/ });
  fireEvent.click(screen.getAllByRole('button', { name: 'Terminer Bridge analysis' })[0]!);
  await waitFor(() => expect(previewWorkspace().tasks.filter(task => task.completedAtMs)).toHaveLength(1));
  fireEvent.click(screen.getByRole('button', { name: /Terminés/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Rouvrir Bridge analysis' }));
  await waitFor(() => expect(previewWorkspace().tasks.every(task => !task.completedAtMs)).toBe(true));
});

it('keeps a study-block draft and saved schedule unchanged when switching languages, then cancels and restores it in French', async () => {
  await enterFrench(); await createCourse();
  fireEvent.click(screen.getByRole('button', { name: 'Étude' }));
  expect(screen.getByText('Aucune séance prévue. Réservez du temps pour un cours ou un examen à venir.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Planifier une séance' }));
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Objectif (facultatif)' }), { target: { value: 'Read original source' } });
  fireEvent.change(within(dialog()).getByLabelText('Date'), { target: { value: tomorrow() } });
  fireEvent.change(within(dialog()).getByLabelText('Heure de début'), { target: { value: '18:30' } });
  const before = JSON.stringify({ academic: await loadAcademic(), study: await loadStudy() });
  const sameDialog = dialog();
  const courseId = (await loadAcademic()).courses[0]!.id;
  fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Langue du dialogue' }), { target: { value: 'en-US' } });
  expect(await within(dialog()).findByRole('textbox', { name: 'Objective (optional)' })).toHaveValue('Read original source');
  expect(dialog()).toBe(sameDialog);
  expect(within(dialog()).getByRole('combobox', { name: 'Course' })).toHaveValue(courseId);
  expect(within(dialog()).getByLabelText('Start time')).toHaveValue('18:30');
  expect((await loadLanguageSettings()).englishOverrideDate).toBe(localDate());
  expect(JSON.stringify({ academic: await loadAcademic(), study: await loadStudy() })).toBe(before);
  fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Dialog language' }), { target: { value: 'fr-FR' } });
  await within(dialog()).findByRole('textbox', { name: 'Objectif (facultatif)' });
  expect(dialog()).toBe(sameDialog);
  expect((await loadLanguageSettings()).englishOverrideDate).toBeNull();
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Enregistrer la séance prévue' }));
  await waitFor(async () => expect((await loadStudy()).blocks).toHaveLength(1));
  const saved = (await loadStudy()).blocks[0]!;
  expect(saved).toMatchObject({ title: 'Read original source', startDate: tomorrow(), startTime: '18:30', courseId: (await loadAcademic()).courses[0]!.id });
  const savedRecords = JSON.stringify(await loadStudy());
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  await screen.findByRole('button', { name: 'Edit study block Read original source' });
  expect(JSON.stringify(await loadStudy())).toBe(savedRecords);
  fireEvent.click(screen.getByRole('button', { name: 'Test French' }));
  await screen.findByRole('button', { name: 'Modifier la séance prévue Read original source' });
  fireEvent.click(screen.getByRole('button', { name: 'Annuler la séance prévue Read original source' }));
  await waitFor(async () => expect((await loadStudy()).blocks[0]!.status).toBe('cancelled'));
  fireEvent.click(screen.getByText('Manquées et annulées (1)'));
  fireEvent.click(screen.getByRole('button', { name: 'Rétablir la séance prévue Read original source' }));
  await waitFor(async () => expect((await loadStudy()).blocks[0]!.status).toBe('planned'));
  expect((await loadStudy()).blocks[0]!.id).toBe(saved.id);
});

it('shows French Classes and assignment views while retaining synthetic content and locale-aware formatting', async () => {
  await enterFrench();
  fireEvent.click(screen.getByRole('button', { name: 'Cours' }));
  expect(screen.getByRole('heading', { name: 'Cours Brightspace' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Rechercher des cours' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Calendrier des devoirs' }));
  expect(screen.getByRole('heading', { name: 'Calendrier des devoirs' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Période scolaire suivante' })).toBeInTheDocument();
  expect(displayDate('2026-11-15', 'fr-FR')).toBe('15 novembre 2026');
  expect(displayTime('18:30', 'fr-FR')).toMatch(/18/);
  expect(displayNumber(1234.5, 'fr-FR')).toMatch(/1.234,5/u);
  expect(studyDuration(125, 'fr-FR', (key, values) => (fr[key] || en[key]).replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? '')))).toBe('2 h 5 min');
});

it('translates synthetic grade presentation while leaving duplicate external labels and raw grades unchanged', async () => {
  await saveLanguageSettings({ ...defaultLanguageSettings, manualLocale: 'fr-FR' });
  const course = { id: '610101', code: 'CIV 201', name: 'Original external course', semester_name: 'Source term', is_active: true, can_access: true, is_new_enrollment: false, start_date: null, end_date: null };
  const items: BrightspaceGradeItem[] = [
    { course_id: course.id, label: 'Duplicate source label', displayed_points: '0', displayed_grade: null, displayed_weight: null, feedback_availability: 'unknown' },
    { course_id: course.id, label: 'Duplicate source label', displayed_points: null, displayed_grade: null, displayed_weight: null, feedback_availability: 'unknown' },
  ];
  const snapshot: ClassSnapshot<BrightspaceGradeItem> = { portalOrigin: 'https://synthetic.example.test', mode: 'synthetic_cli', retrievedAtMs: 1, courses: [course], results: [{ courseId: course.id, retrievedAtMs: 1, completeness: 'unknown', error: null, items }], limitedCourseCount: false };
  render(<LanguageProvider><Switcher/><ClassInformation course={course} portal="https://synthetic.example.test" mode="synthetic_cli" offline={false} onBack={() => {}} grades={{ snapshot, busy: false, error: '', refresh: async () => {} }} announcements={{ snapshot: null, busy: false, error: '', refresh: async () => {} }}/></LanguageProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Notes' }));
  expect(screen.getAllByText('Duplicate source label')).toHaveLength(2);
  expect(screen.getByText('0')).toBeInTheDocument();
  expect(screen.getAllByText('Points affichés')).toHaveLength(2);
  expect(screen.getByText('Non affiché par la source ; ce n’est pas zéro')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Test English' }));
  expect(await screen.findByRole('button', { name: 'Grades' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getAllByText('Duplicate source label')).toHaveLength(2);
  expect(screen.getByText('0')).toBeInTheDocument();
});

import fs from 'node:fs';
import path from 'node:path';
import { $, $$, browser, expect } from '@wdio/globals';
import { eventFixture, invoke, localDate, setField } from '../lib/app.mjs';

const locale = () => browser.execute(() => document.documentElement.lang);
const settings = () => $('#language-choice');
const openSettings = async label => { await $("//button[@title='" + label + "']").click(); await settings().waitForDisplayed(); };
const goFrench = async label => { const item = $(`//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="${label}"]`); await item.waitForClickable(); await item.click(); };

// Independent civil-date expectation for the persisted surprise schedule. No system clock changes.
function selectedDays(seed, date, frequency) {
  const monday = new Date(`${date}T12:00:00`);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const week = [monday.getFullYear(), String(monday.getMonth() + 1).padStart(2, '0'), String(monday.getDate()).padStart(2, '0')].join('-');
  return Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(monday); day.setDate(day.getDate() + offset);
    const civil = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
    let score = 2166136261;
    for (const character of `${seed}|${week}|${offset}`) { score ^= character.charCodeAt(0); score = Math.imul(score, 16777619); }
    return { date: civil, score: score >>> 0 };
  }).sort((a, b) => a.score - b.score || a.date.localeCompare(b.date)).slice(0, frequency).map(item => item.date).sort();
}

function seedFor(date, frequency, selected) {
  for (let n = 0; n < 1000; n++) {
    const seed = `desktop-phase2-${n}`;
    if (selectedDays(seed, date, frequency).includes(date) === selected) return seed;
  }
  throw new Error('Could not find deterministic synthetic surprise seed.');
}

describe('isolated desktop French acceptance', () => {
  it('opens only the synthetic profile and renders the expected records', async () => {
    await $('//nav').waitForExist({ timeout: 30000 });
    const previous = await invoke('load_language_settings', {});
    await invoke('save_language_settings', { settings: { ...previous, manualLocale: 'en-US', surpriseEnabled: false, englishOverrideDate: null } });
    await browser.refresh();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect(await locale()).toBe('en-US');
    expect(await $('#display-name').isExisting()).toBe(false);
    const personal = await invoke('load_personal', {});
    expect(personal.goals.map(item => item.id)).toContain('desktop-goal');
    expect(personal.habits.map(item => item.id)).toContain('desktop-habit');
    expect(personal.routines.map(item => item.id)).toContain('desktop-routine');
    const academic = await invoke('load_academic', {});
    expect(academic.courses.map(item => item.id)).toContain('desktop-course');
    expect((await invoke('load_notes', {})).map(item => item.id)).toContain('desktop-note');
    expect((await invoke('load_knowledge', {})).concepts.map(item => item.id)).toContain('desktop-concept-a');
  });

  it('switches to French in the WebView and persists it across a desktop restart', async () => {
    await openSettings('Settings');
    await settings().selectByAttribute('value', 'fr-FR');
    await browser.waitUntil(async () => await locale() === 'fr-FR');
    await expect($('//h2[normalize-space(.)="Langue"]')).toBeDisplayed();
    expect((await invoke('load_language_settings', {})).manualLocale).toBe('fr-FR');
    await browser.reloadSession();
    await browser.waitUntil(async () => await locale() === 'fr-FR', { timeout: 30000 });
    expect((await invoke('load_language_settings', {})).manualLocale).toBe('fr-FR');
    await expect($("//button[@title='Paramètres']")).toBeDisplayed();
  });

  it('uses English for today, then restores manual French without changing records', async () => {
    const before = await invoke('load_personal', {});
    await $('button=English for today').click();
    await browser.waitUntil(async () => await locale() === 'en-US');
    await openSettings('Settings');
    await $('button=Return to French now').click();
    await browser.waitUntil(async () => await locale() === 'fr-FR');
    expect(await invoke('load_personal', {})).toEqual(before);
  });

  it('shows synthetic Personal, Calendar, School, Notes and Knowledge records in French', async () => {
    await goFrench('Personnel');
    await $('//button[contains(normalize-space(.),"Objectifs")]').click();
    await expect($('//*[normalize-space(text())="Synthetic daily reading"]')).toBeDisplayed();
    await goFrench('Calendrier');
    await expect($('//*[contains(normalize-space(.),"Synthetic calendar event")]')).toBeDisplayed();
    await goFrench('Études');
    await expect($('//*[contains(normalize-space(.),"Synthetic course")]')).toBeDisplayed();
    await goFrench('Connaissances');
    await goFrench('Notes');
    await expect($('//*[normalize-space(text())="Synthetic note"]')).toBeDisplayed();
    await goFrench('Carte des connaissances');
    await expect($('//*[normalize-space(text())="Synthetic concept A"]')).toBeDisplayed();
    expect(await locale()).toBe('fr-FR');
  });

  it('saves, cancels, restores, and restarts the selected synthetic Study block', async () => {
    const title = 'Synthetic phase 2 study';
    const study = () => invoke('load_study', {});
    await goFrench('Études');
    await $('//button[contains(@class,"course-card") and .//strong[normalize-space(.)="SYN101"]]').click();
    await expect($('//section[@aria-label="SYN101 Synthetic course"]')).toBeDisplayed();
    const prior = (await study()).blocks.find(item => item.title === title && item.courseId === 'desktop-course');
    if (!prior) await $('//div[contains(@class,"course-study")]//button[contains(normalize-space(.),"Planifier une séance")]').click();
    else {
      await $('//div[contains(@class,"school-views")]//button[normalize-space(.)="Étude"]').click();
      if (prior.status === 'cancelled') {
        await $('//details[.//summary[contains(normalize-space(.),"Manquées et annulées")]]/summary').click();
        await $(`//button[contains(@aria-label,"Rétablir la séance prévue ${title}")]`).click();
        await browser.waitUntil(async () => (await study()).blocks.find(item => item.id === prior.id)?.status === 'planned');
      }
      await $(`//button[contains(@aria-label,"Modifier la séance prévue ${title}")]`).click();
    }
    const dialog = $('//dialog[@open]');
    await dialog.waitForDisplayed();
    expect(await $('//dialog[@open]//label[starts-with(normalize-space(.),"Cours")]//select').getValue()).toBe('desktop-course');
    await $('//dialog[@open]//label[starts-with(normalize-space(.),"Objectif")]//input').setValue(title);
    await setField(await $('//dialog[@open]//label[starts-with(normalize-space(.),"Date")]//input'), localDate(1));
    await $('//dialog[@open]//label[starts-with(normalize-space(.),"Minutes")]//input').setValue('45');
    expect(await $('//dialog[@open]//label[starts-with(normalize-space(.),"Objectif")]//input').getValue()).toBe(title);
    expect(await $('//dialog[@open]//label[starts-with(normalize-space(.),"Cours")]//select').getValue()).toBe('desktop-course');
    await $('//dialog[@open]//button[contains(normalize-space(.),"Enregistrer la séance prévue")]').click();
    await browser.waitUntil(async () => (await study()).blocks.some(item => item.title === title && item.courseId === 'desktop-course' && item.durationMinutes === 45));
    const block = (await study()).blocks.find(item => item.title === title && item.courseId === 'desktop-course');
    await $('//div[contains(@class,"school-views")]//button[normalize-space(.)="Étude"]').click();
    await $(`//button[contains(@aria-label,"Annuler la séance prévue ${title}")]`).click();
    await browser.waitUntil(async () => (await study()).blocks.find(item => item.id === block.id)?.status === 'cancelled');
    await $('//details[.//summary[contains(normalize-space(.),"Manquées et annulées")]]/summary').click();
    await $(`//button[contains(@aria-label,"Rétablir la séance prévue ${title}")]`).click();
    await browser.waitUntil(async () => (await study()).blocks.find(item => item.id === block.id)?.status === 'planned');
    const saved = (await study()).blocks.find(item => item.id === block.id);
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect((await study()).blocks.find(item => item.id === block.id)).toEqual(saved);
  });

  it('switches Calendar views and opens a synthetic Engineering milestone and Portfolio workspace', async () => {
    await goFrench('Calendrier');
    for (const label of ['Semaine', 'Jour', 'Mois']) {
      const view = $(`//div[contains(@class,"calendar-toolbar")]//button[normalize-space(.)="${label}"]`);
      await view.click();
      expect(await view.getAttribute('aria-pressed')).toBe('true');
    }
    if (!(await $('//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="Projets"]').isDisplayed())) await goFrench('Ingénierie');
    await goFrench('Projets');
    await $('//button[@class="project-title" and normalize-space(.)="Synthetic footbridge"]').click();
    await expect($('//h1[normalize-space(.)="Synthetic footbridge"]')).toBeDisplayed();
    const tabs = await $$('//div[@role="tablist"]//button[@role="tab"]');
    await tabs[2].click();
    await expect($('//*[normalize-space(text())="Synthetic review"]')).toBeDisplayed();
    await tabs[5].click();
    expect(await tabs[5].getAttribute('aria-selected')).toBe('true');
    await goFrench('Défis');
    expect(await locale()).toBe('fr-FR');
  });

  it('preserves one bundled challenge checklist, mode, and synthetic project link across navigation and restart', async () => {
    const data = () => invoke('load_challenges', {});
    const challenge = (await data()).challenges[0];
    expect(challenge).toBeDefined();
    if (!(await $('//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="Défis"]').isDisplayed())) await goFrench('Ingénierie');
    await goFrench('Défis');
    await $('//div[contains(@class,"challenge-tabs")]//button[normalize-space(.)="Bibliothèque"]').click();
    await $(`//button[contains(@class,"challenge-card") and .//strong[normalize-space(.)="${challenge.title}"]]`).click();
    await expect($(`//h1[@id="challenge-heading" and normalize-space(.)="${challenge.title}"]`)).toBeDisplayed();
    if (!(await data()).progress.some(item => item.challengeId === challenge.id)) await $('button=Commencer en mode guidé').click();
    await browser.waitUntil(async () => (await data()).progress.some(item => item.challengeId === challenge.id));
    const mode = $('//select[@aria-label="Mode d’apprentissage"]');
    await mode.selectByAttribute('value', 'brief');
    await browser.waitUntil(async () => (await data()).progress.find(item => item.challengeId === challenge.id)?.mode === 'brief');
    await expect($('//*[normalize-space(text())="' + challenge.brief + '"]')).toBeDisplayed();
    await mode.selectByAttribute('value', 'guided');
    await browser.waitUntil(async () => (await data()).progress.find(item => item.challengeId === challenge.id)?.mode === 'guided');
    const first = $('//section[.//h2[normalize-space(.)="Liste de vérification"]]//input[@type="checkbox"][1]');
    if (!(await first.isSelected())) await first.click();
    await browser.waitUntil(async () => (await data()).progress.find(item => item.challengeId === challenge.id)?.checks.includes(0));
    if (!(await data()).projects.some(item => item.challengeId === challenge.id && item.projectId === 'desktop-project')) {
      await $('//select[@aria-label="Lier un projet d’ingénierie existant"]').selectByAttribute('value', 'desktop-project');
      await $('button=Lier le projet').click();
      await browser.waitUntil(async () => (await data()).projects.some(item => item.challengeId === challenge.id && item.projectId === 'desktop-project'));
    }
    const saved = (await data()).progress.find(item => item.challengeId === challenge.id);
    expect(saved.contentVersion).toBe(challenge.version);
    await $('button=Ouvrir l’espace de travail').click();
    await expect($('//h1[normalize-space(.)="Synthetic footbridge"]')).toBeDisplayed();
    await goFrench('Défis');
    await $('//div[contains(@class,"challenge-tabs")]//button[normalize-space(.)="Bibliothèque"]').click();
    await $(`//button[contains(@class,"challenge-card") and .//strong[normalize-space(.)="${challenge.title}"]]`).click();
    await $('button=English for today').click();
    await browser.waitUntil(async () => await locale() === 'en-US');
    await expect($(`//h1[@id="challenge-heading" and normalize-space(.)="${challenge.title}"]`)).toBeDisplayed();
    await openSettings('Settings');
    await $('button=Return to French now').click();
    await browser.waitUntil(async () => await locale() === 'fr-FR');
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect((await data()).progress.find(item => item.challengeId === challenge.id)).toEqual(saved);
    expect((await data()).projects.some(item => item.challengeId === challenge.id && item.projectId === 'desktop-project')).toBe(true);
  });

  it('checks in and undoes the synthetic habit without a duplicate or unrelated mutation', async () => {
    const before = await invoke('load_personal', {});
    await goFrench('Personnel');
    await $('//div[contains(@class,"personal-views")]//button[normalize-space(.)="Habitudes"]').click();
    const check = $('//button[@role="checkbox" and contains(@aria-label,"Synthetic daily walk")]');
    if ((await check.getAttribute('aria-checked')) === 'true') await check.click();
    const baseline = await invoke('load_personal', {});
    await check.click();
    await browser.waitUntil(async () => (await invoke('load_personal', {})).habitCheckins.filter(c => c.habitId === 'desktop-habit' && c.occurrenceDate === localDate()).length === 1);
    await check.click();
    await browser.waitUntil(async () => (await invoke('load_personal', {})).habitCheckins.filter(c => c.habitId === 'desktop-habit' && c.occurrenceDate === localDate()).length === 0);
    expect((await invoke('load_personal', {})).habitCheckins).toEqual(baseline.habitCheckins);
    expect((await invoke('load_personal', {})).goals).toEqual(before.goals);
  });

  it('completes and reopens the synthetic task without duplicate XP', async () => {
    await goFrench('Ma journée');
    const task = () => invoke('load_workspace', {}).then(data => data.tasks.find(t => t.id === 'desktop-task'));
    if (!(await task()).completedAtMs) await $('//button[contains(@aria-label,"Synthetic task") and contains(@class,"task-check")]').click();
    await browser.waitUntil(async () => Boolean((await task()).completedAtMs));
    const rewarded = await invoke('load_workspace', {});
    expect(rewarded.progression.history.filter(e => e.kind === 'task_completed' && e.sourceId === 'desktop-task')).toHaveLength(1);
    await $('//button[contains(normalize-space(.),"Toutes les tâches")]').click();
    await $('//div[contains(@class,"toolbar")]//select[1]').selectByAttribute('value', 'done');
    await $('//article[@id="task-desktop-task"]//button[contains(@class,"task-check")]').click();
    await browser.waitUntil(async () => !(await task()).completedAtMs);
    const reopened = await invoke('load_workspace', {});
    expect(reopened.progression.xp).toBe(rewarded.progression.xp);
    expect(reopened.progression.history.filter(e => e.kind === 'task_completed' && e.sourceId === 'desktop-task')).toHaveLength(1);
  });

  it('creates a goal, links existing task and habit, and preserves authoritative progress after undo and restart', async () => {
    const title = 'Synthetic Phase 2 linked goal';
    const personal = () => invoke('load_personal', {});
    await goFrench('Personnel');
    await $('//div[contains(@class,"personal-views")]//button[normalize-space(.)="Objectifs"]').click();
    let goal = (await personal()).goals.find(item => item.title === title);
    if (!goal) {
      await $('//button[contains(normalize-space(.),"Nouvel objectif")]').click();
      await $('//dialog[@open]//label[starts-with(normalize-space(.),"Titre")]//input').setValue(title);
      await $('//dialog[@open]//label[starts-with(normalize-space(.),"Cible")]//input').setValue('3');
      await $('//dialog[@open]//button[contains(normalize-space(.),"Enregistrer l’objectif")]').click();
      await browser.waitUntil(async () => Boolean((await personal()).goals.find(item => item.title === title)));
      goal = (await personal()).goals.find(item => item.title === title);
    }
    const before = await personal();
    const taskCount = (await invoke('load_workspace', {})).tasks.filter(item => item.id === 'desktop-task').length;
    const habitCount = before.habits.filter(item => item.id === 'desktop-habit').length;
    await $(`//button[contains(@class,"goal-title") and normalize-space(.)="${title}"]`).click();
    const section = $(`//section[@aria-label="Objectifs liés à ${title}"]`);
    for (const [targetId, value] of [['desktop-task', 'task:desktop-task'], ['desktop-habit', 'habit:desktop-habit']]) {
      if (!(await personal()).objectives.some(item => item.goalId === goal.id && (item.taskId === targetId || item.habitId === targetId))) {
        await section.$('select').selectByAttribute('value', value);
        await section.$('button=Associer l’objectif').click();
        await browser.waitUntil(async () => (await personal()).objectives.some(item => item.goalId === goal.id && (item.taskId === targetId || item.habitId === targetId)));
      }
    }
    const links = (await personal()).objectives.filter(item => item.goalId === goal.id);
    expect(links.filter(item => item.taskId === 'desktop-task')).toHaveLength(1);
    expect(links.filter(item => item.habitId === 'desktop-habit')).toHaveLength(1);
    await goFrench('Ma journée');
    await expect($('//section[contains(@class,"personal-objectives")]//*[normalize-space(text())="Synthetic daily walk"]')).toBeDisplayed();
    const linkedHabit = $(`//section[contains(@class,"personal-objectives")]//button[@role="checkbox" and contains(@aria-label,"Synthetic daily walk")]`);
    if ((await linkedHabit.getAttribute('aria-checked')) === 'true') await linkedHabit.click();
    const beforeEntries = (await personal()).goalEntries;
    const task = async () => (await invoke('load_workspace', {})).tasks.find(item => item.id === 'desktop-task');
    if (!(await task()).completedAtMs) await $('//button[contains(@aria-label,"Synthetic task") and contains(@class,"task-check")]').click();
    await browser.waitUntil(async () => Boolean((await task()).completedAtMs));
    await linkedHabit.click();
    await browser.waitUntil(async () => (await personal()).habitCheckins.some(item => item.habitId === 'desktop-habit' && item.occurrenceDate === localDate()));
    await goFrench('Personnel');
    await $('//div[contains(@class,"personal-views")]//button[normalize-space(.)="Objectifs"]').click();
    await $(`//button[contains(@class,"goal-title") and normalize-space(.)="${title}"]`).click();
    await expect($(`//section[@aria-label="Objectifs liés à ${title}"]//*[normalize-space(text())="Synthetic daily walk"]`)).toBeDisplayed();
    expect((await personal()).goalEntries).toEqual(beforeEntries);
    await goFrench('Ma journée');
    await linkedHabit.click();
    await browser.waitUntil(async () => !(await personal()).habitCheckins.some(item => item.habitId === 'desktop-habit' && item.occurrenceDate === localDate()));
    await $('//button[contains(normalize-space(.),"Toutes les tâches")]').click();
    await $('//div[contains(@class,"toolbar")]//select[1]').selectByAttribute('value', 'done');
    await $('//article[@id="task-desktop-task"]//button[contains(@class,"task-check")]').click();
    await browser.waitUntil(async () => !(await task()).completedAtMs);
    const saved = { links: (await personal()).objectives.filter(item => item.goalId === goal.id), entries: (await personal()).goalEntries, goal: (await personal()).goals.find(item => item.id === goal.id) };
    expect(saved.entries).toEqual(beforeEntries);
    expect((await invoke('load_workspace', {})).tasks.filter(item => item.id === 'desktop-task')).toHaveLength(taskCount);
    expect((await personal()).habits.filter(item => item.id === 'desktop-habit')).toHaveLength(habitCount);
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    const restarted = await personal();
    expect(restarted.objectives.filter(item => item.goalId === goal.id)).toEqual(saved.links);
    expect(restarted.goals.find(item => item.id === goal.id)).toEqual(saved.goal);
    expect(restarted.goalEntries).toEqual(saved.entries);
  });

  it('completes the synthetic routine once and preserves its run across restart', async () => {
    await goFrench('Personnel');
    await $('//div[contains(@class,"personal-views")]//button[normalize-space(.)="Routines"]').click();
    const runs = () => invoke('load_personal', {}).then(data => data.executions.filter(e => e.routineId === 'desktop-routine' && e.occurrenceDate === localDate()));
    if ((await runs()).length === 0) await $('//button[contains(@aria-label,"Synthetic desk reset") and contains(@aria-label,"Commencer")]').click();
    if (!(await runs())[0].completedAtMs) {
      const step = $('//div[contains(@class,"routine-run")]//input[@type="checkbox"]');
      if (!(await step.isSelected())) await step.click();
      await $('//div[contains(@class,"routine-run")]//button[contains(normalize-space(.),"Terminer")]').click();
    }
    await browser.waitUntil(async () => (await runs()).length === 1 && Boolean((await runs())[0].completedAtMs));
    const completed = (await runs())[0];
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect(await runs()).toEqual([completed]);
  });

  it('rejects missing-goal progress with a structured native error and no saved entry', async () => {
    const before = (await invoke('load_personal', {})).goalEntries;
    const rejection = await browser.executeAsync((today, done) => {
      window.__TAURI_INTERNALS__.invoke('add_goal_entry', {
        entry: { id: 'desktop-rejected-progress', goalId: 'desktop-missing-goal', entryDate: today, amount: 1, note: '' }, today,
      }).then(() => done({ unexpectedSuccess: true }), error => done(error));
    }, localDate());
    expect(rejection).toEqual({ code: 'goal.not_found' });
    expect((await invoke('load_personal', {})).goalEntries).toEqual(before);
  });

  it('creates and edits a disposable Calendar event in French and persists it through restart', async () => {
    const original = 'Synthetic desktop editable event';
    const edited = 'Synthetic desktop edited event';
    const events = () => invoke('load_workspace', {}).then(data => data.events.filter(e => e.title === original || e.title === edited));
    for (const leftover of await events()) await invoke('delete_event', { id: leftover.id });
    await goFrench('Calendrier');
    await $('//button[contains(normalize-space(.),"Nouvel événement")]').click();
    await $('//dialog[@open]//label[starts-with(normalize-space(.),"Titre")]//input').setValue(original);
    await $('//dialog[@open]//button[contains(normalize-space(.),"Enregistrer")]').click();
    await browser.waitUntil(async () => (await events()).length === 1);
    await $('//div[contains(@class,"calendar-toolbar")]//button[normalize-space(.)="Jour"]').click();
    await $(`//button[normalize-space(.)="${original}"]`).click();
    await $('//div[contains(@class,"event-details")]//button[contains(normalize-space(.),"Modifier")]').click();
    await $('//dialog[@open]//label[starts-with(normalize-space(.),"Titre")]//input').setValue(edited);
    await $('//dialog[@open]//button[contains(normalize-space(.),"Enregistrer")]').click();
    await browser.waitUntil(async () => (await events())[0]?.title === edited);
    const saved = (await events())[0];
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect(await events()).toEqual([saved]);
    await invoke('delete_event', { id: saved.id });
    expect(await events()).toEqual([]);
  });

  it('navigates the synthetic manual Knowledge connection without changing its IDs', async () => {
    const before = await invoke('load_knowledge', {});
    await goFrench('Connaissances');
    await goFrench('Carte des connaissances');
    await $('//button[.//strong[normalize-space(.)="Synthetic concept A"]]').click();
    await $('//ul[contains(@class,"knowledge-neighbors")]//button[.//strong[normalize-space(.)="Synthetic concept B"]]').click();
    await expect($('//section[contains(@class,"knowledge-detail")]//h2[normalize-space(.)="Synthetic concept B"]')).toBeDisplayed();
    expect(await invoke('load_knowledge', {})).toEqual(before);
  });

  it('persists a two-day surprise schedule and its seed across a desktop restart', async () => {
    await openSettings('Paramètres');
    const surprise = $('//label[contains(.,"Activer les journées surprise")]//input[@type="checkbox"]');
    await surprise.click();
    await $('#french-frequency').selectByAttribute('value', '2');
    await browser.waitUntil(async () => {
      const saved = await invoke('load_language_settings', {});
      return saved.surpriseEnabled && saved.frequency === 2 && Boolean(saved.seed);
    });
    const saved = await invoke('load_language_settings', {});
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    const restarted = await invoke('load_language_settings', {});
    expect(restarted.frequency).toBe(2);
    expect(restarted.seed).toBe(saved.seed);
    expect(restarted.surpriseEnabled).toBe(true);
    const french = await locale() === 'fr-FR';
    await openSettings(french ? 'Paramètres' : 'Settings');
    await $(`//label[contains(.,"${french ? 'Activer les journées surprise' : 'Enable surprise French days'}")]//input[@type="checkbox"]`).click();
    await settings().selectByAttribute('value', 'fr-FR');
    await browser.waitUntil(async () => await locale() === 'fr-FR');
  });

  it('activates selected surprise French days in the real desktop WebView and preserves the choice across restart', async () => {
    const previous = await invoke('load_language_settings', {});
    const today = localDate();
    const apply = async changes => {
      await invoke('save_language_settings', { settings: { ...previous, manualLocale: null, surpriseEnabled: true, frequency: 1, englishOverrideDate: null, ...changes } });
      await browser.refresh();
      await $('//nav').waitForExist({ timeout: 30000 });
    };
    try {
      const oneDaySeed = seedFor(today, 1, true);
      await apply({ surpriseEnabled: false, seed: oneDaySeed });
      expect(await locale()).toBe('en-US');
      await apply({ seed: oneDaySeed });
      expect(await locale()).toBe('fr-FR');
      expect(selectedDays(oneDaySeed, today, 1)).toEqual([today]);
      const twoDaySeed = seedFor(today, 2, true);
      await apply({ seed: twoDaySeed, frequency: 2 });
      expect(await locale()).toBe('fr-FR');
      expect(selectedDays(twoDaySeed, today, 2)).toHaveLength(2);
      await browser.reloadSession();
      await $('//nav').waitForExist({ timeout: 30000 });
      expect(await locale()).toBe('fr-FR');
      expect((await invoke('load_language_settings', {})).seed).toBe(twoDaySeed);
      await apply({ seed: twoDaySeed, frequency: 2, englishOverrideDate: today });
      expect(await locale()).toBe('en-US');
      await apply({ seed: twoDaySeed, frequency: 2 });
      expect(await locale()).toBe('fr-FR');
      await apply({ seed: seedFor(today, 2, false), frequency: 2 });
      expect(await locale()).toBe('en-US');
    } finally {
      await invoke('save_language_settings', { settings: previous });
      await browser.refresh();
      await $('//nav').waitForExist({ timeout: 30000 });
    }
  });

  it('keeps an unsaved Portfolio draft through an in-place language switch without exporting', async () => {
    const before = await invoke('load_portfolio', {});
    const projects = $('//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="Projets"]');
    if (!(await projects.isExisting())) await goFrench('Ingénierie');
    await projects.click();
    await $('//button[@class="project-title" and normalize-space(.)="Synthetic footbridge"]').click();
    const tabs = await $$('//div[@role="tablist"]//button[@role="tab"]');
    await tabs[5].click();
    const draft = $('//section[contains(@class,"portfolio-studio")]//form[contains(@class,"portfolio-form")]//textarea');
    await draft.setValue('Synthetic unsaved portfolio text');
    await $('button=English for today').click();
    await browser.waitUntil(async () => await locale() === 'en-US');
    expect(await draft.getValue()).toBe('Synthetic unsaved portfolio text');
    expect(await invoke('load_portfolio', {})).toEqual(before);
    await $('//div[contains(@class,"portfolio-views")]//button[contains(normalize-space(.),"Preview")]').click();
    expect(await invoke('load_portfolio', {})).toEqual(before);
    await openSettings('Settings');
    await $('button=Return to French now').click();
    await browser.waitUntil(async () => await locale() === 'fr-FR');
  });

  it('exports only an explicitly selected synthetic case study and relative offline image from the French desktop UI', async () => {
    const profile = path.win32.join(process.env.APPDATA, 'com.webswe.civildesk.desktoptest');
    expect(fs.readFileSync(path.join(profile, 'desktop-test-profile.txt'), 'utf8')).toBe('CivilDesk disposable desktop test profile v1\n');
    const exportRoot = path.join(profile, 'exports');
    fs.mkdirSync(exportRoot, { recursive: true });
    const destination = fs.mkdtempSync(path.join(exportRoot, 'phase2-'));
    const imagePath = path.join(exportRoot, 'synthetic-image.png');
    fs.writeFileSync(imagePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64'));
    const projectId = 'desktop-project';
    await invoke('save_case_study', { input: {
      projectId, teamKind: 'individual', background: 'Synthetic <bridge> & "field"', scope: 'Synthetic export scope',
      constraints: '', approach: 'Synthetic design method', methodology: '', challenges: '', solutions: '',
      deliverables: 'Synthetic public drawing', outcomes: 'Synthetic result', portfolioSummary: 'Synthetic portfolio summary',
      objectives: '', contributions: '', decisions: '', lessons: '',
    } });
    if (!(await invoke('load_portfolio', {})).gallery.some(item => item.projectId === projectId && item.displayName === 'synthetic-image.png')) {
      await invoke('add_gallery_image', { projectId, path: imagePath });
    }
    const gallery = (await invoke('load_portfolio', {})).gallery.find(item => item.projectId === projectId && item.displayName === 'synthetic-image.png');
    await invoke('save_gallery_item', { id: gallery.id, caption: 'Synthetic site image', altText: 'One pixel synthetic drawing' });
    await browser.refresh();
    await $('//nav').waitForExist({ timeout: 30000 });
    if (!(await $('//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="Projets"]').isDisplayed())) await goFrench('Ingénierie');
    await goFrench('Projets');
    await $('//button[@class="project-title" and normalize-space(.)="Synthetic footbridge"]').click();
    const tabs = await $$('//div[@role="tablist"]//button[@role="tab"]');
    await tabs[5].click();
    await $('//div[contains(@class,"portfolio-views")]//button[normalize-space(.)="Aperçu et exportation"]').click();
    await expect($('//iframe[contains(@class,"preview-frame")]')).toBeDisplayed();
    expect(fs.readdirSync(destination)).toHaveLength(0);
    await $('#export-folder').setValue(destination);
    await $('button=Exporter l’étude de cas').click();
    await browser.waitUntil(async () => fs.readdirSync(destination).length === 1);
    const folders = fs.readdirSync(destination);
    expect(folders).toHaveLength(1);
    const output = path.join(destination, folders[0]);
    const html = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
    expect(html).toContain('lang="en"');
    expect(html).toContain('Synthetic &lt;bridge&gt; &amp; &quot;field&quot;');
    expect(html).toContain('assets/image-01.png');
    expect(html).not.toContain('Disposable test content');
    expect(html).not.toContain('Synthetic daily reading');
    expect(html).not.toContain('C:\\Users\\');
    expect(fs.readFileSync(path.join(output, 'assets', 'image-01.png'))).toEqual(fs.readFileSync(imagePath));
    const saved = (await invoke('load_portfolio', {})).studies.find(item => item.projectId === projectId);
    await browser.reloadSession();
    await $('//nav').waitForExist({ timeout: 30000 });
    expect((await invoke('load_portfolio', {})).studies.find(item => item.projectId === projectId)).toEqual(saved);
  });

  it('retranslates a visible native Calendar error in both directions', async () => {
    const id = 'desktop-missing-calendar-event';
    await invoke('save_event', { event: eventFixture({ id, title: 'Synthetic missing calendar event' }) });
    await browser.refresh();
    await $('//nav').waitForExist({ timeout: 30000 });
    await goFrench('Calendrier');
    await $(`#calendar-day-${localDate()}`).click();
    await $('//button[normalize-space(.)="Synthetic missing calendar event"]').click();
    await invoke('delete_event', { id });
    await browser.execute(() => { window.confirm = () => true; });
    await $('//div[contains(@class,"event-details")]//button[contains(normalize-space(.),"Supprimer")]').click();
    const banner = $('//div[contains(@class,"error-banner")]');
    await expect(banner).toHaveText('Cet événement du calendrier n’existe plus.');
    await $('button=English for today').click();
    await expect(banner).toHaveText('This calendar event no longer exists.');
    await openSettings('Settings');
    await $('button=Return to French now').click();
    await expect(banner).toHaveText('Cet événement du calendrier n’existe plus.');
    expect((await invoke('load_workspace', {})).events.some(event => event.id === id)).toBe(false);
  });

  it('keeps French Calendar controls visible at normal and narrow desktop widths', async () => {
    await goFrench('Calendrier');
    const previous = await browser.getWindowSize();
    try {
      await browser.setWindowSize(1280, 820);
      await browser.saveScreenshot('./results/desktop-test/calendar-french-normal.png');
      await browser.setWindowSize(820, 740);
      for (const label of ['Mois', 'Semaine', 'Jour']) {
        await expect($(`//div[contains(@class,"calendar-toolbar")]//button[normalize-space(.)="${label}"]`)).toBeDisplayed();
      }
      await browser.saveScreenshot('./results/desktop-test/calendar-french-narrow.png');
    } finally { await browser.setWindowSize(previous.width, previous.height); }
  });

  it('keeps keyboard focus inside the French Calendar dialog and restores it on Escape', async () => {
    await goFrench('Calendrier');
    const previous = await browser.getWindowSize();
    try {
      for (const [width, height] of [[1280, 820], [820, 740]]) {
        await browser.setWindowSize(width, height);
        const trigger = $('//button[contains(normalize-space(.),"Nouvel événement")]');
        await trigger.click();
        const dialog = $('//dialog[@open]');
        await dialog.waitForDisplayed();
        expect(await dialog.getAttribute('aria-labelledby')).toBe('calendar-dialog-title');
        expect(await browser.execute(() => document.querySelector('dialog[open]')?.contains(document.activeElement))).toBe(true);
        await browser.keys(['Tab']);
        expect(await browser.execute(() => document.querySelector('dialog[open]')?.contains(document.activeElement))).toBe(true);
        await browser.keys(['Shift', 'Tab']);
        expect(await browser.execute(() => document.querySelector('dialog[open]')?.contains(document.activeElement))).toBe(true);
        await browser.keys(['Escape']);
        await dialog.waitForDisplayed({ reverse: true });
        expect(await browser.execute(() => document.activeElement?.textContent?.includes('Nouvel événement'))).toBe(true);
      }
    } finally { await browser.setWindowSize(previous.width, previous.height); }
  });
});

import { $, $$, browser, expect } from '@wdio/globals';
import { eventFixture, invoke, localDate } from '../lib/app.mjs';

const locale = () => browser.execute(() => document.documentElement.lang);
const settings = () => $('#language-choice');
const openSettings = async label => { await $("//button[@title='" + label + "']").click(); await settings().waitForDisplayed(); };
const goFrench = async label => { const item = $(`//nav[@aria-label="Navigation principale"]//button[normalize-space(.)="${label}"]`); await item.waitForClickable(); await item.click(); };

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

  it('switches Calendar views and opens a synthetic Engineering milestone and Portfolio workspace', async () => {
    await goFrench('Calendrier');
    for (const label of ['Semaine', 'Jour', 'Mois']) {
      const view = $(`//div[contains(@class,"calendar-toolbar")]//button[normalize-space(.)="${label}"]`);
      await view.click();
      expect(await view.getAttribute('aria-pressed')).toBe('true');
    }
    await goFrench('Ingénierie');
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
    await openSettings('Settings');
    await $('//label[contains(.,"Enable surprise French days")]//input[@type="checkbox"]').click();
    await settings().selectByAttribute('value', 'fr-FR');
    await browser.waitUntil(async () => await locale() === 'fr-FR');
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
});

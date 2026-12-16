// Native navigation and persistence against the disposable E2E identity.
import { $, browser, expect } from '@wdio/globals';
import { button, go, invoke, onboard, reloadView, restartApp } from '../lib/app.mjs';

const firstId = crypto.randomUUID();
const secondId = crypto.randomUUID();
const conceptId = crypto.randomUUID();
const secondConceptId = crypto.randomUUID();
const firstTitle = 'Navigation drainage note';
const secondTitle = 'Navigation grading note';
const conceptName = 'Navigation design concept';
const secondConceptName = 'Navigation construction concept';
const firstContent = 'Synthetic drainage reference, kept private.';
const openKnowledge = async () => {
  const toggle = $('//nav[@aria-label="Main navigation"]//button[normalize-space(.)="Knowledge"]');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
};

describe('Knowledge navigation (isolated native application)', () => {
  before(async () => {
    await onboard();
    await invoke('create_note', { note: { id: firstId, title: firstTitle, content: firstContent, tags: ['Engineering'] } });
    await invoke('create_note', { note: { id: secondId, title: secondTitle, content: 'Synthetic grading reference.', tags: [] } });
    await invoke('create_concept', { concept: { id: conceptId, name: conceptName, description: 'Synthetic concept.' } });
    await invoke('create_concept', { concept: { id: secondConceptId, name: secondConceptName, description: 'Another synthetic concept.' } });
    await reloadView();
  });

  it('links records through Notes and follows the exact concept and note in Knowledge Map', async () => {
    await go('My Day');
    await openKnowledge();
    await go('Notes');
    await $('//section[@aria-label="Notes list"]//button[.//strong[normalize-space(.)="' + firstTitle + '"]]').click();
    await $('section[aria-label="Connections"]').waitForDisplayed();
    await $('//summary[normalize-space(.)="Manage connections"]').click();
    await $('//label[starts-with(normalize-space(.),"Link another note")]//select').selectByAttribute('value', secondId);
    await button('Link note').click();
    await $('//label[starts-with(normalize-space(.),"Link a concept")]//select').selectByAttribute('value', conceptId);
    await button('Link concept').click();
    await browser.waitUntil(async () => { const data = await invoke('load_knowledge', {}); return data.noteLinks.length === 1 && data.conceptLinks.length === 1; });
    const originalNotes = await invoke('load_notes', {});
    expect(originalNotes.find(note => note.id === firstId)?.content).toBe(firstContent);
    await go('Knowledge Map');
    await $('//section[@aria-label="Browse knowledge"]//button[.//strong[normalize-space(.)="' + firstTitle + '"]]').click();
    await $('//section[@aria-label="Selected knowledge"]//h2[normalize-space(.)="' + firstTitle + '"]').waitForDisplayed();
    await $('//ul[contains(@class,"knowledge-neighbors")]//button[.//strong[normalize-space(.)="' + conceptName + '"]]').click();
    await $('//section[@aria-label="Selected knowledge"]//h2[normalize-space(.)="' + conceptName + '"]').waitForDisplayed();
    await $('//summary[normalize-space(.)="Manage concept connections"]').click();
    await $('//label[starts-with(normalize-space(.),"Link another concept")]//select').selectByAttribute('value', secondConceptId);
    await button('Link concept').click();
    await browser.waitUntil(async () => (await invoke('load_knowledge', {})).conceptPairs.length === 1);
    await button('Visual Map').click();
    await $('//section[@aria-label="Visual Map"]//button[contains(@aria-label,"' + secondConceptName + '")]').waitForDisplayed();
    await $('//section[@aria-label="Visual Map"]//button[contains(@aria-label,"' + secondConceptName + '")]').click();
    await $('//section[@aria-label="Selected knowledge"]//h2[normalize-space(.)="' + secondConceptName + '"]').waitForDisplayed();
    await button('List Explorer').click();
    await $('//section[@aria-label="Browse knowledge"]//button[.//strong[normalize-space(.)="' + secondConceptName + '"]]').waitForDisplayed();
    await button('← Back').click();
    await button('← Back').click();
    await button('Open note for editing').click();
    await $('//section[@aria-label="Note editor"]//input[@value="' + firstTitle + '"]').waitForDisplayed();
    expect((await invoke('load_notes', {}))).toEqual(originalNotes);
  });

  it('keeps links and note content after restart without creating records through navigation', async () => {
    const notes = await invoke('load_notes', {});
    const knowledge = await invoke('load_knowledge', {});
    await restartApp();
    await openKnowledge();
    await go('Knowledge Map');
    expect(await invoke('load_notes', {})).toEqual(notes);
    expect(await invoke('load_knowledge', {})).toEqual(knowledge);
    expect(knowledge.noteLinks).toHaveLength(1);
    expect(knowledge.conceptLinks).toHaveLength(1);
    expect(knowledge.conceptPairs).toHaveLength(1);
  });
});

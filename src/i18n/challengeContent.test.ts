import { describe, expect, it } from 'vitest';
import library from '../../src-tauri/src/challenge_library.json';
import french from './challengeContent.fr.json';
import { auditChallengeTranslations, presentChallenge, presentPathway } from './challengeContent';
import type { Challenge, Pathway } from '../services/challenges';

const originals: Challenge[] = structuredClone(library);
const ids = ['acad-drafting', 'acad-site-plan', 'acad-layout', 'c3d-survey', 'c3d-alignment', 'c3d-roadway', 'revit-bim', 'revit-foundation', 'revit-docs'];
const pathways: Pathway[] = [
  { id: 'cad-foundations', title: 'AutoCAD drawing practice', description: 'Optional sequence of educational exercises', track: 'AutoCAD', challengeIds: ids.slice(0, 3) },
  { id: 'roadway-concepts', title: 'Civil 3D roadway concepts', description: 'Optional sequence of educational exercises', track: 'Civil 3D', challengeIds: ids.slice(3, 6) },
  { id: 'bim-documentation', title: 'Revit model to documents', description: 'Optional sequence of educational exercises', track: 'Revit', challengeIds: ids.slice(6, 9) },
];

describe('version-matched French challenge content', () => {
  it('covers every exact bundled ID and version with every educational field aligned', () => {
    expect(originals.map(item => item.id)).toEqual(ids);
    expect(originals.map(item => item.version)).toEqual(Array(9).fill(1));
    expect(Object.keys(french)).toEqual(ids.map(id => id + '@1'));
    expect(auditChallengeTranslations(originals)).toEqual([]);
    for (const source of originals) {
      const shown = presentChallenge(source, 'fr-FR');
      expect(shown.translated).toBe(true);
      expect(shown.missing).toEqual([]);
      expect(shown.content).toMatchObject({ id: source.id, version: source.version, track: source.track, difficulty: source.difficulty, minutes: source.minutes, prerequisites: source.prerequisites, skills: source.skills });
      for (const field of ['objectives', 'guided', 'mistakes', 'deliverables', 'checklist', 'starter', 'references'] as const) expect(shown.content[field]).toHaveLength(source[field].length);
      expect(shown.content.title).not.toBe(source.title);
      expect(shown.content.description).not.toBe(source.description);
      expect(shown.content.brief).not.toBe(source.brief);
    }
  });

  it('keeps English and authoritative source objects unchanged through language switching', () => {
    const source = structuredClone(originals[0]!);
    const before = structuredClone(source);
    expect(presentChallenge(source, 'en-US').content).toBe(source);
    expect(presentChallenge(source, 'fr-FR').content.title).toBe('Dessiner un petit local technique');
    expect(presentChallenge(source, 'en-US').content.title).toBe(before.title);
    expect(source).toEqual(before);
    expect(library).toEqual(originals);
  });

  it('falls back to the entire historical English version and audits its ID/version', () => {
    const older = { ...structuredClone(originals[0]!), version: 0, title: 'Earlier enclosure exercise', guided: ['Earlier instructions'] };
    const shown = presentChallenge(older, 'fr-FR');
    expect(shown).toEqual({ content: older, translated: false, missing: ['acad-drafting@0:version'] });
    expect(auditChallengeTranslations([older])).toEqual(['acad-drafting@0:version']);
  });

  it('discloses a missing field or changed source instead of mixing French and English instructions', () => {
    const source = originals[0]!;
    const incomplete = { ...french, [source.id + '@' + source.version]: { ...french['acad-drafting@1'], checklist: ['Seul un critère'] } };
    const shown = presentChallenge(source, 'fr-FR', incomplete);
    expect(shown.content).toBe(source);
    expect(shown.missing).toEqual(['acad-drafting@1:checklist']);
    const changed = { ...source, guided: ['Changed source instructions', ...source.guided.slice(1)] };
    expect(presentChallenge(changed, 'fr-FR').missing).toEqual(['acad-drafting@1:guided:source']);
    expect(presentChallenge(changed, 'fr-FR').content).toBe(changed);
  });

  it('never substitutes another challenge when titles are duplicate or IDs mismatch', () => {
    const first = originals[0]!;
    const second = { ...originals[1]!, title: first.title };
    expect(presentChallenge(first, 'fr-FR').content.title).toBe('Dessiner un petit local technique');
    expect(presentChallenge(second, 'fr-FR').content).toBe(second);
    expect(presentChallenge(second, 'fr-FR').missing).toContain('acad-site-plan@1:title:source');
    const unknown = { ...first, id: 'unknown-challenge' };
    expect(presentChallenge(unknown, 'fr-FR').content).toBe(unknown);
    expect(presentChallenge(unknown, 'fr-FR').missing).toEqual(['unknown-challenge@1:version']);
  });

  it('translates the three exact pathways without changing order or progression identifiers', () => {
    for (const pathway of pathways) {
      const before = structuredClone(pathway);
      const shown = presentPathway(pathway, 'fr-FR');
      expect(shown.translated).toBe(true);
      expect(shown.content.title).not.toBe(pathway.title);
      expect(shown.content.description).not.toBe(pathway.description);
      expect(shown.content.challengeIds).toEqual(pathway.challengeIds);
      expect(pathway).toEqual(before);
    }
    const changed = { ...pathways[0]!, challengeIds: [...pathways[0]!.challengeIds].reverse() };
    expect(presentPathway(changed, 'fr-FR')).toEqual({ content: changed, translated: false });
  });
});

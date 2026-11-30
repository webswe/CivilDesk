import bundled from '../../src-tauri/src/challenge_library.json';
import french from './challengeContent.fr.json';
import type { Challenge, Pathway } from '../services/challenges';
import type { Locale } from '../domain/language';

type TextField = 'title' | 'discipline' | 'description' | 'brief';
type ListField = 'objectives' | 'guided' | 'mistakes' | 'deliverables' | 'checklist' | 'starter' | 'references';
const textFields: TextField[] = ['title', 'discipline', 'description', 'brief'];
const listFields: ListField[] = ['objectives', 'guided', 'mistakes', 'deliverables', 'checklist', 'starter', 'references'];
type Translation = Pick<Challenge, TextField | ListField> & { version: number };
const translations: Record<string, Translation> = french;
const originals: Challenge[] = bundled;

export interface ChallengePresentation {
  content: Challenge;
  translated: boolean;
  missing: string[];
}

/** The source version is authoritative. A mismatch discloses and shows the entire English source. */
export function presentChallenge(source: Challenge, locale: Locale, catalog: Record<string, Translation> = translations): ChallengePresentation {
  if (locale !== 'fr-FR') return { content: source, translated: false, missing: [] };
  const key = source.id + '@' + source.version;
  const original = originals.find(item => item.id === source.id && item.version === source.version);
  const translated = catalog[key];
  const missing: string[] = [];
  if (!original || !translated || translated.version !== source.version) return { content: source, translated: false, missing: [key + ':version'] };
  for (const field of ['track', 'difficulty', 'minutes', 'prerequisites', 'skills'] as const) {
    if (JSON.stringify(source[field]) !== JSON.stringify(original[field])) missing.push(key + ':' + field + ':source');
  }
  for (const field of textFields) {
    if (source[field] !== original[field]) missing.push(key + ':' + field + ':source');
    if (typeof translated[field] !== 'string' || !translated[field].trim()) missing.push(key + ':' + field);
  }
  for (const field of listFields) {
    if (JSON.stringify(source[field]) !== JSON.stringify(original[field])) missing.push(key + ':' + field + ':source');
    if (!Array.isArray(translated[field]) || translated[field].length !== source[field].length || translated[field].some(item => typeof item !== 'string' || !item.trim())) missing.push(key + ':' + field);
  }
  if (missing.length) return { content: source, translated: false, missing };
  return { content: { ...source, ...Object.fromEntries([...textFields, ...listFields].map(field => [field, translated[field]])) } as Challenge, translated: true, missing: [] };
}

const pathwayTranslations: Record<string, { title: string; description: string; sourceTitle: string; sourceDescription: string; track: string; challengeIds: string[] }> = {
  'cad-foundations': { title: 'Pratique du dessin AutoCAD', description: 'Suite facultative d’exercices pédagogiques', sourceTitle: 'AutoCAD drawing practice', sourceDescription: 'Optional sequence of educational exercises', track: 'AutoCAD', challengeIds: ['acad-drafting', 'acad-site-plan', 'acad-layout'] },
  'roadway-concepts': { title: 'Concepts routiers avec Civil 3D', description: 'Suite facultative d’exercices pédagogiques', sourceTitle: 'Civil 3D roadway concepts', sourceDescription: 'Optional sequence of educational exercises', track: 'Civil 3D', challengeIds: ['c3d-survey', 'c3d-alignment', 'c3d-roadway'] },
  'bim-documentation': { title: 'Du modèle Revit aux documents', description: 'Suite facultative d’exercices pédagogiques', sourceTitle: 'Revit model to documents', sourceDescription: 'Optional sequence of educational exercises', track: 'Revit', challengeIds: ['revit-bim', 'revit-foundation', 'revit-docs'] },
};

export function presentPathway(source: Pathway, locale: Locale): { content: Pathway; translated: boolean } {
  if (locale !== 'fr-FR') return { content: source, translated: false };
  const translation = pathwayTranslations[source.id];
  if (!translation || source.title !== translation.sourceTitle || source.description !== translation.sourceDescription || source.track !== translation.track || JSON.stringify(source.challengeIds) !== JSON.stringify(translation.challengeIds)) return { content: source, translated: false };
  return { content: { ...source, title: translation.title, description: translation.description }, translated: true };
}

/** Reports exact ID/version/field coverage for the bundled source and any loaded historical versions. */
export function auditChallengeTranslations(versions: Challenge[]): string[] {
  return versions.flatMap(source => presentChallenge(source, 'fr-FR').missing);
}

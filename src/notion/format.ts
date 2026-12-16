/** Readable presentation of Notion values. Nothing here changes the value Notion returned; it only formats it for display. */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_FMT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
const DATETIME_FMT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

/** One date or date-time. A date with no time is never shifted by the time zone: 2026-03-05 is always 5 March. */
export function formatNotionInstant(raw: string, locale?: string): string {
  const only = DATE_ONLY.exec(raw);
  if (only) {
    const d = new Date(Number(only[1]), Number(only[2]) - 1, Number(only[3]));
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString(locale, DATE_FMT);
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleString(locale, DATETIME_FMT);
}

/** A Notion date property value: `start`, or `start → end`. Unparseable parts are kept as Notion sent them. */
export function formatNotionDate(text: string, locale?: string): string {
  const parts = text.split(' → ');
  return parts.map(p => formatNotionInstant(p.trim(), locale)).join(' → ');
}

const frenchPropertyKinds: Record<string, string> = {
  title: 'Titre', rich_text: 'Texte enrichi', number: 'Nombre', select: 'Sélection',
  multi_select: 'Sélection multiple', status: 'Statut', date: 'Date', people: 'Personnes',
  files: 'Fichiers', checkbox: 'Case à cocher', url: 'Adresse web', email: 'Adresse courriel',
  phone_number: 'Numéro de téléphone', formula: 'Formule', relation: 'Relation', rollup: 'Agrégation',
  created_time: 'Date de création', created_by: 'Créé par', last_edited_time: 'Dernière modification',
  last_edited_by: 'Modifié par', unique_id: 'Identifiant unique', button: 'Bouton',
};
export const propertyKindLabel = (kind: string, locale: string = 'en-US') =>
  locale === 'fr-FR' && frenchPropertyKinds[kind] ? frenchPropertyKinds[kind] : kind.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
export const DATE_KINDS = new Set(['date', 'created_time', 'last_edited_time']);
export const isHttps = (s: string) => /^https:\/\/[^\s/]+/i.test(s);
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
export const mergeById = <T extends { id: string }>(a: T[], b: T[]) => { const seen = new Set(a.map(x => x.id)); return [...a, ...b.filter(x => !seen.has(x.id))]; };

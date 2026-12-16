import type { NotionError, NotionErrorKind } from '../services/notion';
import type { TranslationKey } from '../i18n/catalog';
import type { Locale } from '../domain/language';

const safeKeys: Partial<Record<NotionErrorKind, TranslationKey>> = {
  not_connected: 'notion.errorDisconnected',
  auth_failed: 'notion.errorAuthentication',
  restricted: 'notion.errorRestricted',
  not_found: 'notion.errorNotFound',
  offline: 'notion.errorOffline',
  timeout: 'notion.errorOffline',
  tls: 'notion.errorOffline',
  rate_limited: 'notion.errorRateLimited',
  unavailable: 'notion.genericError',
};

/** Only stable Notion error kinds receive a localized generic presentation. Unknown details stay intact. */
export function notionErrorText(error: NotionError, locale: Locale, t: (key: TranslationKey) => string): string {
  const key = safeKeys[error.kind];
  return locale === 'fr-FR' && key ? t(key) : error.message;
}

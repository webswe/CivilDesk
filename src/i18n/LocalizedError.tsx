import { useLanguage } from './LanguageProvider';
import { appErrorText } from './appError';

/** Keeps the failure value in state while translation follows the active locale. */
export function LocalizedError({ error }: { error: unknown }) {
  const { t } = useLanguage();
  return <>{appErrorText(error, t)}</>;
}

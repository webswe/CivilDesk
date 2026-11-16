import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { localDate } from '../domain/scheduling';
import { defaultLanguageSettings, effectiveLocale, type LanguageSettings, type Locale } from '../domain/language';
import { loadLanguageSettings, saveLanguageSettings } from '../services/language';
import { en, fr, type TranslationKey } from './catalog';

interface LanguageContextValue {
  locale: Locale;
  settings: LanguageSettings;
  error: string;
  setSettings: (next: LanguageSettings) => Promise<boolean>;
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
}
const initial: LanguageContextValue = {
  locale: 'en-US', settings: defaultLanguageSettings, error: '', setSettings: async () => false,
  t: (key, values) => en[key].replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (placeholder, name: string) => values?.[name] === undefined ? placeholder : String(values[name])),
};
const LanguageContext = createContext(initial);
// eslint-disable-next-line react-refresh/only-export-components -- the hook must share this provider context
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [settings, setStored] = useState<LanguageSettings>(defaultLanguageSettings);
  const [day, setDay] = useState(localDate);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; void loadLanguageSettings().then(value => { if (active) setStored(value); }).catch(e => { if (active) setError(String(e)); }); return () => { active = false; }; }, []);
  useEffect(() => { const timer = window.setInterval(() => setDay(localDate()), 60_000); return () => window.clearInterval(timer); }, []);
  const locale = effectiveLocale(settings, day);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const setSettings = async (next: LanguageSettings) => {
    try { await saveLanguageSettings(next); setStored(next); setError(''); return true; }
    catch (e) { setError(String(e)); return false; }
  };
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = (locale === 'fr-FR' ? fr[key] || en[key] : en[key]);
    return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (placeholder, name: string) => values?.[name] === undefined ? placeholder : String(values[name]));
  };
  return <LanguageContext.Provider value={{ locale, settings, error, setSettings, t }}>{children}</LanguageContext.Provider>;
}

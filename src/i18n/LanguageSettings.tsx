import { useLanguage } from './LanguageProvider';
import { localDate } from '../domain/scheduling';
import type { LanguageSettings } from '../domain/language';

export function LanguageSettingsPanel() {
  const { settings, setSettings, locale, error, t } = useLanguage();
  const update = (patch: Partial<LanguageSettings>) => void setSettings({ ...settings, ...patch });
  const setSurprise = (enabled: boolean) => update({ surpriseEnabled: enabled, manualLocale: enabled ? null : settings.manualLocale ?? 'en-US', seed: enabled && !settings.seed ? crypto.randomUUID() : settings.seed });
  const today = localDate();
  return <section className="setting-group" aria-labelledby="language-settings-heading">
    <h2 id="language-settings-heading">{t('settings.language')}</h2><p>{t('settings.languageHelp')}</p>
    <label htmlFor="language-choice">{t('settings.manual')}</label>
    <select id="language-choice" value={settings.manualLocale ?? 'surprise'} onChange={e => update({ manualLocale: e.target.value === 'surprise' ? null : e.target.value as 'en-US' | 'fr-FR', englishOverrideDate: null })}>
      <option value="en-US">{t('settings.english')}</option><option value="fr-FR">{t('settings.french')}</option>
      {settings.surpriseEnabled && <option value="surprise">{t('settings.automatic')}</option>}
    </select>
    <label className="setting-row"><span>{t('settings.surprise')}</span><input type="checkbox" checked={settings.surpriseEnabled} onChange={e => setSurprise(e.target.checked)}/></label>
    <p className="field-help">{t(settings.surpriseEnabled ? 'settings.surpriseHelp' : 'settings.surpriseOff')}</p>
    {settings.surpriseEnabled && <><label htmlFor="french-frequency">{t('settings.frequency')}</label><select id="french-frequency" value={settings.frequency} onChange={e => update({ frequency: Number(e.target.value) as 1 | 2 })}><option value="1">{t('settings.once')}</option><option value="2">{t('settings.twice')}</option></select></>}
    <p>{t('settings.today')}: {locale === 'fr-FR' ? t('settings.french') : t('settings.english')}</p>
    {locale === 'fr-FR' && <button className="soft-button" onClick={() => update({ englishOverrideDate: today })}>{t('settings.backToEnglish')}</button>}
    {settings.englishOverrideDate === today && <p className="field-help">{t(settings.surpriseEnabled ? 'settings.overrideStatus' : 'settings.overrideHelp')}</p>}
    {settings.englishOverrideDate === today && (settings.manualLocale === 'fr-FR' || settings.surpriseEnabled) &&
      <button className="soft-button" onClick={() => update({ englishOverrideDate: null })}>{t(settings.manualLocale === 'fr-FR' ? 'settings.returnToFrench' : 'settings.resumeSurprise')}</button>}
    {error && <p role="alert" className="field-error">{t('shell.languageError')}: {error}</p>}
  </section>;
}

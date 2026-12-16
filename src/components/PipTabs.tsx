import { useLanguage } from '../i18n/LanguageProvider';

const tabs = [{ id: 'Pip', key: 'pip.companion' }, { id: 'Customization', key: 'pip.wardrobe' }, { id: 'Achievements', key: 'pip.achievements' }] as const;
export function PipTabs({ current, goTo }: { current: string; goTo: (page: string) => void }) {
  const { t } = useLanguage();
  return <div className="segmented" role="group" aria-label={t('pip.sections')}>{tabs.map(tab => <button key={tab.id} className={current === tab.id ? 'active' : ''} aria-pressed={current === tab.id} onClick={() => goTo(tab.id)}>{t(tab.key)}</button>)}</div>;
}

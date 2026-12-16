import { useEffect, useState, type FormEvent } from 'react';
import { brightspaceCancel, brightspaceConfiguration, brightspaceExecutionPolicy, brightspaceInspectCapabilities, brightspaceSaveConfiguration, type BrightspaceExecutionPolicy, type BrightspaceInspection } from './services/brightspace';
import { useLanguage } from './i18n/LanguageProvider';
import type { TranslationKey } from './i18n/catalog';
import './brightspace.css';

const stateKeys: Record<string, TranslationKey> = {
  not_configured: 'brightspace.notConfigured', configuration_error: 'brightspace.configurationError',
  cli_unavailable: 'brightspace.cliUnavailable', cli_untrusted: 'brightspace.cliUntrusted',
  cli_incompatible: 'brightspace.cliIncompatible', cli_timeout: 'brightspace.cliTimeout',
  output_too_large: 'brightspace.outputTooLarge', process_error: 'brightspace.processError',
  cancelled: 'brightspace.cancelled', authentication_required: 'brightspace.authRequired',
  credential_present_unverified: 'brightspace.credentialUnverified', portal_mismatch: 'brightspace.portalMismatch',
  credential_error: 'brightspace.credentialError', verification_unavailable: 'brightspace.verificationUnavailable',
  capabilities_verified: 'brightspace.capabilitiesVerified',
};

export function BrightspaceSettings() {
  const { t } = useLanguage();
  const [portal, setPortal] = useState(''); const [executable, setExecutable] = useState('');
  const [inspection, setInspection] = useState<BrightspaceInspection | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  useEffect(() => { let active = true; void brightspaceConfiguration().then(config => { if (active) { setConfigured(config !== null); if (config) { setPortal(config.portalOrigin); setExecutable(config.executablePath); } } }).catch(() => { if (active) setProblem('brightspace.loadError'); }); return () => { active = false; }; }, []);
  const [policy, setPolicy] = useState<BrightspaceExecutionPolicy | null>(null);
  useEffect(() => { let active = true; void brightspaceExecutionPolicy().then(value => { if (active) setPolicy(value); }).catch(() => { if (active) setPolicy('frozen_unapproved'); }); return () => { active = false; }; }, []);
  const save = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setProblem(null); setInspection(null); try { const config = await brightspaceSaveConfiguration(portal, executable); setPortal(config.portalOrigin); setExecutable(config.executablePath); setConfigured(true); } catch (error) { setProblem(typeof error === 'string' ? error : error instanceof Error ? error.message : 'brightspace.saveError'); } finally { setBusy(false); } };
  const inspect = async () => { setBusy(true); setInspecting(true); setProblem(null); try { setInspection(await brightspaceInspectCapabilities()); } catch { setProblem('brightspace.inspectError'); } finally { setBusy(false); setInspecting(false); } };
  const label = inspection ? t(stateKeys[inspection.state] ?? 'brightspace.processError') : configured === false ? t('brightspace.notConfigured') : t('brightspace.notChecked');
  return <section className="setting-group brightspace-panel" aria-labelledby="brightspace-heading">
    <div className="brightspace-head"><h2 id="brightspace-heading">Brightspace</h2><span className="brightspace-badge" role="status">{label}</span></div>
    <p>{t('brightspace.intro')}</p>
    {policy === 'frozen_unapproved' && <p className="brightspace-caution">{t('brightspace.policyUnavailable')}</p>}
    <form onSubmit={e => void save(e)} autoComplete="off">
      <label htmlFor="brightspace-portal">{t('brightspace.portal')}</label>
      <input id="brightspace-portal" type="url" spellCheck={false} value={portal} onChange={e => setPortal(e.target.value)} placeholder="https://learn.example.edu" />
      <small>{t('brightspace.portalHelp')}</small>
      <label htmlFor="brightspace-executable">{t('brightspace.executable')}</label>
      <input id="brightspace-executable" type="text" spellCheck={false} value={executable} onChange={e => setExecutable(e.target.value)} placeholder="C:\\Tools\\d2l.exe" />
      <small>{t('brightspace.executableHelp')}</small>
      <div className="brightspace-actions"><button className="primary-button" type="submit" disabled={busy || policy !== 'frozen_approved' && policy !== 'synthetic_e2e' || !portal || !executable}>{t('brightspace.save')}</button><button className="soft-button" type="button" onClick={() => void inspect()} disabled={busy || policy !== 'frozen_approved' && policy !== 'synthetic_e2e'}>{t('brightspace.inspect')}</button>{inspecting && <button className="soft-button" type="button" onClick={() => void brightspaceCancel()}>{t('brightspace.cancelCheck')}</button>}</div>
    </form>
    {problem && <p role="alert" className="brightspace-problem">{problem === 'brightspace.loadError' || problem === 'brightspace.saveError' || problem === 'brightspace.inspectError' ? t(problem) : problem}</p>}
    {inspection && <div className="brightspace-result"><p>{inspection.state === 'capabilities_verified' ? t('brightspace.capabilitiesDetail') : inspection.message}</p><dl>
      <div><dt>{t('brightspace.cliAvailable')}</dt><dd>{t(inspection.cliAvailable ? 'brightspace.yes' : 'brightspace.no')}</dd></div>
      <div><dt>{t('brightspace.compatible')}</dt><dd>{t(inspection.cliCompatible ? 'brightspace.yes' : 'brightspace.no')}</dd></div>
      <div><dt>{t('brightspace.profile')}</dt><dd>{inspection.profileId}</dd></div>
      <div><dt>{t('brightspace.portalFact')}</dt><dd>{inspection.portalOrigin ?? t('brightspace.notSet')}</dd></div>
    </dl></div>}
    <p className="brightspace-caution">{t('brightspace.caution')}</p>
  </section>;
}

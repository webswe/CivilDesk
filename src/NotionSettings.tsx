import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { NotionError, notionCheck, notionConnect, notionDisconnect, notionSelectedSources, notionSetSourceSelected, notionStatus, type ConnectionStatus, type SelectedSource } from './services/notion';
import { useLanguage } from './i18n/LanguageProvider';
import type { TranslationKey } from './i18n/catalog';
import { notionErrorText } from './notion/errorText';
import './notion.css';

/** A transient condition that is not persisted: the last verified state stays visible underneath it. */
type Live = { kind: 'connecting' | 'checking' | 'offline' | 'rate_limited' | 'unavailable'; message: string } | null;

function stateLabel(status: ConnectionStatus | null, live: Live): { key: TranslationKey; tone: 'ok' | 'warn' | 'bad' | 'idle' } {
  if (live?.kind === 'connecting') return { key: 'notion.connecting', tone: 'idle' };
  if (live?.kind === 'checking') return { key: 'notion.checking', tone: 'idle' };
  if (live?.kind === 'offline') return { key: 'notion.offline', tone: 'warn' };
  if (live?.kind === 'rate_limited') return { key: 'notion.rateLimited', tone: 'warn' };
  if (live?.kind === 'unavailable') return { key: 'notion.unavailable', tone: 'warn' };
  switch (status?.state) {
    case 'connected': return { key: 'notion.connected', tone: 'ok' };
    case 'auth_failed': return { key: 'notion.authFailed', tone: 'bad' };
    case 'restricted': return { key: 'notion.restricted', tone: 'bad' };
    case 'unavailable': return { key: 'notion.unavailable', tone: 'warn' };
    default: return { key: 'notion.notConnected', tone: 'idle' };
  }
}
function liveFrom(e: NotionError): Live {
  if (e.kind === 'offline' || e.kind === 'timeout' || e.kind === 'tls') return { kind: 'offline', message: e.message };
  if (e.kind === 'rate_limited') return { kind: 'rate_limited', message: e.message };
  if (e.kind === 'unavailable' || e.kind === 'invalid_response' || e.kind === 'storage') return { kind: 'unavailable', message: e.message };
  return null;
}
export function NotionSettings({ onOpenWorkspace }: { onOpenWorkspace?: () => void } = {}) {
  const { t, locale } = useLanguage();
  const when = (ms: number | null) => ms ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(ms) : t('notion.never');
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [sources, setSources] = useState<SelectedSource[]>([]);
  const [live, setLive] = useState<Live>(null);
  const [problem, setProblem] = useState<string | NotionError | null>(null);
  const [token, setToken] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  // Local state only: opening Settings never contacts Notion.
  const refreshLocal = useCallback(async () => {
    try { setStatus(await notionStatus()); setSources(await notionSelectedSources()); } catch (e) { setProblem(e instanceof NotionError ? e : e instanceof Error ? e.message : 'notion.loadError'); }
  }, []);
  useEffect(() => { void refreshLocal(); }, [refreshLocal]);

  const connected = status?.state === 'connected';
  const hasCredential = !!status && status.state !== 'not_connected';
  const showForm = !hasCredential || replacing;

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true); setProblem(null); setLive({ kind: 'connecting', message: '' });
    try {
      const next = await notionConnect(token);
      setToken(''); setReplacing(false); setLive(null); setStatus(next); setSources(await notionSelectedSources());
    } catch (err) {
      const error = err instanceof NotionError ? err : new NotionError('unavailable', 'Notion couldn’t be reached. Your CivilDesk data is unaffected.');
      // The secret is dropped unless the failure is transient and the user is likely to retry the same value.
      if (!error.kind.match(/^(offline|timeout|tls|rate_limited|unavailable)$/)) setToken('');
      setLive(liveFrom(error)); setProblem(error);
    } finally { setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setProblem(null); setLive({ kind: 'checking', message: '' });
    try { setStatus(await notionCheck()); setLive(null); }
    catch (err) {
      const error = err instanceof NotionError ? err : new NotionError('unavailable', 'Notion couldn’t be reached. Your CivilDesk data is unaffected.');
      setLive(liveFrom(error)); setProblem(error); await refreshLocal();
    } finally { setBusy(false); }
  };
  const disconnect = async () => {
    setBusy(true); setProblem(null);
    try { setStatus(await notionDisconnect()); setSources([]); setConfirming(false); setLive(null); setReplacing(false); setToken(''); }
    catch (err) { setProblem(err instanceof NotionError ? err : err instanceof Error ? err.message : 'notion.disconnectError'); }
    finally { setBusy(false); }
  };
  const forget = async (s: SelectedSource) => {
    try { setSources(await notionSetSourceSelected(s.resourceId, s.resourceType, false)); setStatus(await notionStatus()); } catch (err) { setProblem(err instanceof NotionError ? err : err instanceof Error ? err.message : 'notion.removeError'); }
  };
  const badge = stateLabel(status, live);

  return <section className="setting-group notion-panel" aria-labelledby="notion-heading">
    <div className="notion-head"><h2 id="notion-heading">Notion</h2><span className={'notion-state notion-' + badge.tone} role="status">{t(badge.key)}</span></div>
    <p className="notion-note">{t('notion.readOnlyIntro')}</p>

    {problem && <p className="notion-problem" role="alert">{problem instanceof NotionError ? notionErrorText(problem, locale, t) : problem === 'notion.loadError' || problem === 'notion.disconnectError' || problem === 'notion.removeError' || problem === 'notion.genericError' ? t(problem) : problem}</p>}
    {live && live.message && !problem && <p className="notion-problem" role="alert">{live.message === 'notion.genericError' ? t('notion.genericError') : live.message}</p>}

    {hasCredential && <dl className="notion-facts">
      <div><dt>{t('notion.workspace')}</dt><dd>{status.workspaceName ?? t('notion.notProvided')}</dd></div>
      <div><dt>{t('notion.lastVerified')}</dt><dd>{when(status.lastVerifiedAtMs)}</dd></div>
      <div><dt>{t('notion.rememberedSources')}</dt><dd>{new Intl.NumberFormat(locale).format(status.selectedCount)}</dd></div>
      <div><dt>{t('notion.apiVersion')}</dt><dd>{status.apiVersion}</dd></div>
    </dl>}
    {status?.message && <p className="notion-note">{status.message}</p>}
    {status?.state === 'auth_failed' && <p className="notion-note">{t('notion.authHelp')}</p>}
    {status?.state === 'restricted' && <p className="notion-note">{t('notion.restrictedHelp')}</p>}

    {hasCredential && <div className="notion-actions">
      <button className="soft-button" onClick={() => void check()} disabled={busy}>{t('notion.checkConnection')}</button>
      <button className="primary-button" onClick={onOpenWorkspace} disabled={busy || !connected || !onOpenWorkspace}>{t('notion.openWorkspace')}</button>
      <button className="soft-button" onClick={() => setReplacing(r => !r)} aria-expanded={replacing}>{t('notion.replaceToken')}</button>
      <button className="soft-button danger-link" onClick={() => setConfirming(true)} disabled={busy}>{t('notion.disconnect')}</button>
    </div>}

    {confirming && <div className="notion-confirm" role="alertdialog" aria-labelledby="notion-confirm-title" aria-describedby="notion-confirm-body">
      <strong id="notion-confirm-title">{t('notion.disconnectTitle')}</strong>
      <p id="notion-confirm-body">{t('notion.disconnectHelp')}</p>
      <div className="notion-actions"><button className="soft-button danger-link" onClick={() => void disconnect()} disabled={busy}>{t('notion.disconnectConfirm')}</button><button className="soft-button" onClick={() => setConfirming(false)}>{t('notion.keepConnected')}</button></div>
    </div>}

    {showForm && <form className="notion-connect" onSubmit={e => void connect(e)} autoComplete="off">
      {!hasCredential && <ol className="notion-steps">
        <li>{t('notion.step1')}</li>
        <li>{t('notion.step2')}</li>
        <li>{t('notion.step3')}</li>
        <li>{t('notion.step4')}</li>
      </ol>}
      <label htmlFor="notion-token">{t(replacing ? 'notion.newToken' : 'notion.token')}</label>
      <input id="notion-token" type="password" autoComplete="off" spellCheck={false} value={token} onChange={e => setToken(e.target.value)} placeholder={t('notion.tokenPlaceholder')}/>
      <div className="notion-actions"><button className="primary-button" type="submit" disabled={busy || !token.trim()}>{t(replacing ? 'notion.replaceVerify' : 'notion.connect')}</button>{replacing && <button type="button" className="soft-button" onClick={() => { setReplacing(false); setToken(''); }}>{t('notion.cancel')}</button>}</div>
    </form>}

    {connected && <div className="notion-sources">
      <h3>{t('notion.rememberedSources')}</h3>
      {sources.length ? <ul className="simple-list">{sources.map(s => <li key={s.resourceId}><span>{s.displayName}<small>{t(s.resourceType === 'page' ? 'notion.page' : 'notion.dataSource')} {'·'} {t('notion.verifiedAt', { date: when(s.lastVerifiedAtMs) })}</small></span><button className="soft-button" onClick={() => void forget(s)} aria-label={t('notion.stopRemembering', { name: s.displayName })}>{t('notion.remove')}</button></li>)}</ul>
        : <p className="notion-note">{t('notion.noSources')}</p>}
    </div>}

  </section>;
}

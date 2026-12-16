import { useCallback, useEffect, useState } from 'react';
import { Database, FileText } from 'lucide-react';
import { NotionError, notionOpenDataSource, notionOpenDatabase, notionOpenPage, notionPreviewEntries, notionSetSourceSelected, type DataSourceView, type DatabaseView, type EntryRow, type PageView, type ResourceType } from '../services/notion';
import { BlockList } from './Blocks';
import { useWorkspace } from './ctx';
import { formatNotionInstant, mergeById, propertyKindLabel } from './format';
import { cached, session, type Resource } from './session';
import { ExternalButton, Problem, PropertyValue } from './Values';
import { useLanguage } from '../i18n/LanguageProvider';
import type { TranslationKey } from '../i18n/catalog';

// ------------------------------------------------------------------ breadcrumbs

interface Crumb { label: string; labelKey?: TranslationKey; icon?: string | null; resource?: Resource; noteKey?: TranslationKey; /** A database with exactly one data source opens straight to its table, so it is not a useful step back from that table. */ single?: boolean }
const getPage = (id: string) => cached(session.pages, id, () => notionOpenPage(id));
const getSource = (id: string) => cached(session.sources, id, () => notionOpenDataSource(id));
const getDatabase = (id: string) => cached(session.databases, id, () => notionOpenDatabase(id));

/**
 * Ancestors, followed only through the parent that Notion itself declares. A parent that can't be read is shown as
 * inaccessible; nothing is guessed, and the walk is bounded.
 */
async function resolveTrail(parentKind: string | null, parentId: string | null): Promise<Crumb[]> {
  const out: Crumb[] = [];
  let kind = parentKind; let id = parentId;
  for (let hops = 0; hops < 6; hops++) {
    if (kind === 'workspace') { out.unshift({ label: '', labelKey: 'notion.workspace' }); break; }
    if (kind === 'block_id') { out.unshift({ label: '', labelKey: 'notion.parentBlock', noteKey: 'notion.parentHidden' }); break; }
    if (!id || !kind) break;
    try {
      if (kind === 'page_id') { const p = await getPage(id); out.unshift({ label: p.title, icon: p.icon, resource: { kind: 'page', id, name: p.title, icon: p.icon } }); kind = p.parentKind; id = p.parentId; continue; }
      if (kind === 'data_source_id') {
        const d = await getSource(id); const trail: Crumb[] = [{ label: d.name, resource: { kind: 'ds', id, name: d.name } }];
        if (d.databaseId) { try { const db = await getDatabase(d.databaseId); if (db.dataSources.length > 1) trail.unshift({ label: db.name, resource: { kind: 'db', id: db.id, name: db.name } }); } catch { /* the data source is still a valid ancestor */ } }
        out.unshift(...trail); break;
      }
      if (kind === 'database_id') { const db = await getDatabase(id); out.unshift({ label: db.name, single: db.dataSources.length === 1, resource: { kind: 'db', id, name: db.name } }); break; }
    } catch { out.unshift({ label: '', labelKey: 'notion.inaccessibleParent', noteKey: 'notion.notShared' }); }
    break;
  }
  return out;
}

function Breadcrumbs({ trail, current, loading }: { trail: Crumb[]; current: string; loading: boolean }) {
  const { t } = useLanguage();
  const { open } = useWorkspace();
  return <nav className="nw-crumbs" aria-label={t('notion.breadcrumb')}><ol>
    {trail.map((c, i) => <li key={i}>{c.resource
      ? <button className="nw-crumb" onClick={() => open(c.resource!)}>{c.icon ? c.icon + ' ' : ''}{c.labelKey ? t(c.labelKey) : c.label}</button>
      : <span className="nw-crumb static" title={c.noteKey ? t(c.noteKey) : undefined}>{c.labelKey ? t(c.labelKey) : c.label}</span>}</li>)}
    {loading && <li className="nw-muted" aria-hidden="true">{'…'}</li>}
    <li><span className="nw-crumb current" aria-current="page">{current}</span></li>
  </ol></nav>;
}

function useTrail(parentKind: string | null, parentId: string | null, ready: boolean) {
  const { alive } = useWorkspace();
  const [trail, setTrail] = useState<Crumb[]>([]); const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true; setLoading(true);
    resolveTrail(parentKind, parentId).then(t => { if (live && alive.current) { setTrail(t); setLoading(false); } }, () => { if (live && alive.current) setLoading(false); });
    return () => { live = false; };
  }, [parentKind, parentId, ready, alive]);
  return { trail, loading };
}

// ------------------------------------------------------------------ shared pieces

function RememberButton({ id, type, name }: { id: string; type: ResourceType; name: string }) {
  const { t } = useLanguage();
  const { selectedIds, onSources, alive, fail } = useWorkspace();
  const selected = selectedIds.has(id);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<NotionError | null>(null);
  const toggle = async () => { setBusy(true); setError(null); try { const next = await notionSetSourceSelected(id, type, !selected); if (alive.current) onSources(next); } catch (e) { fail(e, setError); } finally { if (alive.current) setBusy(false); } };
  return <>
    <button className={selected ? 'soft-button' : 'primary-button'} aria-pressed={selected} disabled={busy} title={t('notion.rememberHelp')} onClick={() => void toggle()}>{t(selected ? 'notion.rememberedRemove' : 'notion.rememberSource')}</button>
    <Problem error={error}/><span className="sr-only">{t('notion.rememberDescription', { name })}</span>
  </>;
}
function IconTile({ icon, kind }: { icon?: string | null; kind: 'page' | 'ds' | 'db' }) {
  return <span className="nw-icon-tile" aria-hidden="true">{icon ?? (kind === 'page' ? <FileText size={26}/> : <Database size={26}/>)}</span>;
}

// ------------------------------------------------------------------ page

export function PageContent({ id }: { id: string }) {
  const { t, locale } = useLanguage();
  const { alive, fail } = useWorkspace();
  const [page, setPage] = useState<PageView | null>(null); const [error, setError] = useState<NotionError | null>(null);
  const load = useCallback(() => { setError(null); getPage(id).then(p => { if (alive.current) setPage(p); }, e => fail(e, setError)); }, [id, alive, fail]);
  useEffect(() => { load(); }, [load]);
  const { trail, loading } = useTrail(page?.parentKind ?? null, page?.parentId ?? null, !!page);
  if (error) return <Problem error={error} onRetry={load}/>;
  if (!page) return <p className="nw-muted" role="status">{t('notion.loadingPage')}</p>;
  const props = page.properties.filter(p => p.kind !== 'title');
  return <article className="nw-doc" aria-label={t('notion.pageNamed', { name: page.title })}>
    <Breadcrumbs trail={trail} current={page.title} loading={loading}/>
    <header className="nw-doc-head">
      <IconTile icon={page.icon} kind="page"/>
      <h1 className={page.untitled ? 'nw-untitled' : undefined}>{page.title}</h1>
      <p className="nw-meta">{page.lastEdited ? t('notion.editedAt', { date: formatNotionInstant(page.lastEdited, locale) }) : t('notion.page')}</p>
      <div className="nw-actions"><RememberButton id={page.id} type="page" name={page.title}/><ExternalButton itemId={page.id} label={t('notion.openInNotion')} className="soft-button">{t('notion.openInNotion')}</ExternalButton></div>
    </header>
    {props.length > 0 && <dl className="nw-props" aria-label={t('notion.pageProperties')}>{props.map(p => <div key={p.name} className="nw-prop"><dt title={propertyKindLabel(p.kind, locale)}>{p.name}</dt><dd><PropertyValue cell={p}/></dd></div>)}</dl>}
    <BlockList parentId={page.id} pageId={page.id} depth={0}/>
  </article>;
}

// ------------------------------------------------------------------ data source (table)

export function DataSourceContent({ id }: { id: string }) {
  const { t, locale } = useLanguage();
  const { alive, fail, open } = useWorkspace();
  const [ds, setDs] = useState<DataSourceView | null>(null); const [error, setError] = useState<NotionError | null>(null);
  const [rows, setRows] = useState<EntryRow[] | null>(null); const [cursor, setCursor] = useState<string | null>(null); const [more, setMore] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [rowsError, setRowsError] = useState<NotionError | null>(null); const [busy, setBusy] = useState(false);
  const loadRows = useCallback(async (after: string | null) => {
    setBusy(true); setRowsError(null);
    try { const p = await notionPreviewEntries(id, after); if (!alive.current) return; setRows(prev => mergeById(prev ?? [], p.rows)); setCursor(p.nextCursor); setMore(p.hasMore); setIncomplete(p.incomplete); }
    catch (e) { fail(e, setRowsError); } finally { if (alive.current) setBusy(false); }
  }, [id, alive, fail]);
  const load = useCallback(() => { setError(null); getSource(id).then(v => { if (!alive.current) return; setDs(v); void loadRows(null); }, e => fail(e, setError)); }, [id, alive, fail, loadRows]);
  useEffect(() => { load(); }, [load]);
  const { trail, loading } = useTrail(ds?.databaseId ? 'database_id' : null, ds?.databaseId ?? null, !!ds);
  if (error) return <Problem error={error} onRetry={load}/>;
  if (!ds) return <p className="nw-muted" role="status">{t('notion.loadingSource')}</p>;
  const columns = ds.properties.filter(p => p.kind !== 'title');
  const titleName = ds.properties.find(p => p.kind === 'title')?.name ?? t('notion.name');
  const crumbs = trail.filter(c => !c.single);
  return <section className="nw-doc nw-database" aria-label={t('notion.sourceNamed', { name: ds.name })}>
    <Breadcrumbs trail={crumbs} current={ds.name} loading={loading}/>
    <header className="nw-doc-head">
      <IconTile kind="ds"/>
      <h1 className={ds.untitled ? 'nw-untitled' : undefined}>{ds.name}</h1>
      <p className="nw-meta">{t('notion.database')}{rows ? ' · ' + t(rows.length === 1 ? 'notion.entryCount' : 'notion.entryCountPlural', { count: new Intl.NumberFormat(locale).format(rows.length) + (more ? '+' : '') }) : ''}</p>
      <div className="nw-actions"><RememberButton id={ds.id} type="data_source" name={ds.name}/>{ds.databaseId && <ExternalButton itemId={ds.databaseId} label={t('notion.openInNotion')} className="soft-button">{t('notion.openInNotion')}</ExternalButton>}</div>
    </header>
    <details className="nw-details"><summary>{t('notion.propertiesCount', { count: new Intl.NumberFormat(locale).format(ds.properties.length) })}</summary>
      <ul className="nw-schema">{ds.properties.map(p => <li key={p.name}><strong>{p.name}</strong><span>{propertyKindLabel(p.kind, locale)}{!p.supported && ' (' + t('notion.notShown') + ')'}</span>{p.options.length > 0 && <small>{p.options.slice(0, 8).join(', ')}{p.options.length > 8 ? '…' : ''}</small>}</li>)}</ul>
    </details>
    <Problem error={rowsError} onRetry={() => void loadRows(cursor)}/>
    {!rows && busy && <p className="nw-muted" role="status">{t('notion.loadingEntries')}</p>}
    {rows && !rows.length && !rowsError && <div className="nw-empty-state"><strong>{t('notion.noEntries')}</strong><p>{t('notion.noEntriesHelp')}</p></div>}
    {rows && rows.length > 0 && <div className="nw-table-wrap" tabIndex={0} aria-label={t('notion.entriesScrollable', { name: ds.name })}>
      <table className="nw-table"><caption className="sr-only">{t('notion.entriesCaption', { name: ds.name })}</caption>
        <thead><tr><th scope="col" className="nw-title-col">{titleName}</th>{columns.map(c => <th scope="col" key={c.name} title={propertyKindLabel(c.kind, locale)}>{c.name}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.id} className="nw-row" onClick={() => open({ kind: 'page', id: r.id, name: r.title })}>
          <th scope="row" className="nw-title-col"><button className="nw-row-open" onClick={e => { e.stopPropagation(); open({ kind: 'page', id: r.id, name: r.title }); }}>{r.title || t('notion.untitled')}</button></th>
          {columns.map(c => { const cell = r.cells.find(x => x.name === c.name); return <td key={c.name} className={c.kind === 'number' ? 'num' : undefined}>{cell ? <PropertyValue cell={cell}/> : <span className="nw-empty">{t('notion.empty')}</span>}</td>; })}
        </tr>)}</tbody></table>
    </div>}
    {incomplete && <p className="nw-muted">{t('notion.incompleteEntries')}</p>}
    {more && <button className="soft-button nw-more" disabled={busy} onClick={() => void loadRows(cursor)}>{t(busy ? 'notion.loading' : 'notion.loadMoreEntries')}</button>}
  </section>;
}

// ------------------------------------------------------------------ database container

export function DatabaseContent({ id }: { id: string }) {
  const { t } = useLanguage();
  const { alive, fail, open } = useWorkspace();
  const [db, setDb] = useState<DatabaseView | null>(null); const [error, setError] = useState<NotionError | null>(null);
  const load = useCallback(() => { setError(null); getDatabase(id).then(v => { if (!alive.current) return; setDb(v); if (v.dataSources.length === 1) { const d = v.dataSources[0]!; open({ kind: 'ds', id: d.id, name: d.name }, { replace: true }); } }, e => fail(e, setError)); }, [id, alive, fail, open]);
  useEffect(() => { load(); }, [load]);
  if (error) return <Problem error={error} onRetry={load}/>;
  if (!db) return <p className="nw-muted" role="status">{t('notion.loadingDatabase')}</p>;
  return <section className="nw-doc" aria-label={t('notion.databaseNamed', { name: db.name })}>
    <header className="nw-doc-head"><IconTile kind="db"/><h1>{db.name}</h1><p className="nw-meta">{t('notion.database')}</p></header>
    {db.dataSources.length > 1 && <p className="nw-muted">{t('notion.multipleSources')}</p>}
    {db.dataSources.length
      ? <ul className="nw-cards">{db.dataSources.map(d => <li key={d.id}><button className="nw-card" onClick={() => open({ kind: 'ds', id: d.id, name: d.name })}><Database size={16} aria-hidden="true"/><span>{d.name}</span></button></li>)}</ul>
      : <div className="nw-empty-state"><strong>{t('notion.noDataSources')}</strong><p>{t('notion.noDataSourcesHelp')}</p></div>}
  </section>;
}

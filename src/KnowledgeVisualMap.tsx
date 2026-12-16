import { useLanguage } from './i18n/LanguageProvider';
import { displayNumber } from './i18n/format';
import { useMemo } from 'react';
import { nodeKey, shortId, visualLayout, type NodeRef } from './domain/knowledge';
import type { Note } from './services/notes';
import type { KnowledgeData } from './services/knowledge';

export function KnowledgeVisualMap({ notes, data, query, showNotes, showConcepts, current, choose }: {
  notes: Note[]; data: KnowledgeData; query: string; showNotes: boolean; showConcepts: boolean;
  current: NodeRef | null; choose: (node: NodeRef) => void;
}) {
  const { t, locale } = useLanguage();
  const layout = useMemo(() => visualLayout(notes, data, query, showNotes, showConcepts), [notes, data, query, showNotes, showConcepts]);
  const byKey = new Map(layout.nodes.map(node => [nodeKey(node), node]));
  const selectedKey = current ? nodeKey(current) : '';
  const connected = new Set(layout.edges.filter(edge => edge.a === selectedKey || edge.b === selectedKey).flatMap(edge => [edge.a, edge.b]));
  return <section className="knowledge-visual" aria-label={t('knowledge.visual_map')}>
    <p className="quiet-note">{t(new Intl.PluralRules(locale).select(layout.edges.length) === 'one' ? 'knowledge.visual_count_one' : 'knowledge.visual_count_many', { shown: displayNumber(layout.nodes.length, locale), total: displayNumber(layout.total, locale), links: displayNumber(layout.edges.length, locale) })}</p>
    {layout.total > layout.nodes.length && <p role="status" className="quiet-note">{t('knowledge.visual_limit', { count: displayNumber(layout.nodes.length, locale) })}</p>}
    {current && !byKey.has(selectedKey) && <p className="quiet-note">{t('knowledge.the_selected_record_is_outside_this_visual_view_change_the_filters_or_use_list_explorer')}</p>}
    {!layout.nodes.length ? <div className="empty-state compact"><p>{t('knowledge.no_notes_or_concepts_match_these_filters')}</p></div> :
      <div className="knowledge-map-scroll" tabIndex={0} aria-label={t('knowledge.scrollable_visual_map')}>
        <div className="knowledge-map-surface" style={{ width: layout.width, height: layout.height }}>
          <svg className="knowledge-map-lines" width={layout.width} height={layout.height} aria-hidden="true">
            {layout.groups.map((group, index) => <rect key={index} x="4" y={group.y} width={layout.width - 8} height={group.height} rx="14" className="knowledge-map-group"/>)}
            {layout.edges.map(edge => {
              const a = byKey.get(edge.a)!; const b = byKey.get(edge.b)!;
              return <line key={`${edge.a}|${edge.b}`} x1={a.x + 76} y1={a.y + 32} x2={b.x + 76} y2={b.y + 32} className={selectedKey && (edge.a === selectedKey || edge.b === selectedKey) ? 'knowledge-map-line selected' : 'knowledge-map-line'}/>;
            })}
          </svg>
          {layout.nodes.map(node => {
            const key = nodeKey(node); const selected = key === selectedKey;
            return <button key={key} type="button" className={`knowledge-map-node ${node.kind}${selected ? ' selected' : ''}${selectedKey && connected.has(key) && !selected ? ' connected' : ''}`}
              style={{ left: node.x, top: node.y }} aria-label={`${node.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} ${node.title} ${shortId(node.id)}`}
              aria-pressed={selected} title={node.title} onClick={() => choose(node)}>
              <small>{node.kind === 'note' ? t('knowledge.note') : t('knowledge.concept')} · {shortId(node.id)}</small><strong>{node.title}</strong>
            </button>;
          })}
        </div>
      </div>}
  </section>;
}

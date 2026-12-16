import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import type { ChallengeData } from '../services/challenges';
import { presentChallenge } from '../i18n/challengeContent';
import { challengeTermKeys } from '../i18n/challengeCatalog';
import type { Project, ProjectsData } from '../services/projects';
import {
  addGalleryImage, browseFolder, browseImages, exportCaseStudy, galleryImageData, isNativePortfolio, loadPortfolio, previewCaseStudy, removeGalleryItem, reorderGallery,
  saveCaseStudy, saveGalleryItem, setPortfolioMilestones, setPortfolioTools,
  type CaseStudyInput, type ExportLanguage, type ExportResult, type GalleryItem, type PortfolioData, type PortfolioTool, type PreviewResult, type TeamKind, type ToolKind,
} from '../services/portfolio';
import { blankStudy, completedChallengeSources, readiness, suggestionsFor } from '../domain/portfolio';
import { useLanguage } from '../i18n/LanguageProvider';
import { displayDate, displayNumber } from '../i18n/format';
import { portfolioTextKeys } from '../i18n/portfolioCatalog';
import { projectTermKeys } from '../i18n/projectCatalog';

const localized = (value: string, t: ReturnType<typeof useLanguage>['t']) => { const key = portfolioTextKeys[value]; return key ? t(key) : value; };
const projectTerm = (value: string, t: ReturnType<typeof useLanguage>['t']) => { const key = projectTermKeys[value]; return key ? t(key) : value; };
type View = 'write' | 'tools' | 'gallery' | 'timeline' | 'preview';
const views: { id: View; label: string }[] = [
  { id: 'write', label: 'Write' }, { id: 'tools', label: 'Software & skills' }, { id: 'gallery', label: 'Gallery' }, { id: 'timeline', label: 'Timeline' }, { id: 'preview', label: 'Preview & export' },
];
const commonSoftware = ['AutoCAD', 'Civil 3D', 'Revit', 'Navisworks'];
const commonSkills = ['Alignment design', 'Corridor modeling', 'Grading', 'Site planning', 'BIM modeling', 'Construction documentation', 'Technical drafting'];

interface Props {
  project: Project; projects: ProjectsData; challenges: ChallengeData | null;
  /** Refreshes the app's project data after the case study edits fields that live on the project record. */
  onProjectChanged: () => Promise<void>;
  setCandidate: (value: boolean) => Promise<void>;
}

export function PortfolioStudio(props: Props) {
  const { t } = useLanguage();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loadError, setLoadError] = useState('');
  const reload = useCallback(async () => { try { setData(await loadPortfolio()); setLoadError(''); } catch (e) { setLoadError(String(e)); } }, []);
  useEffect(() => { void reload(); }, [reload]);
  if (loadError) return <p role="alert" className="form-error">{t('portfolio.load_error',{error:loadError})}</p>;
  if (!data) return <p className="quiet-note" role="status">{t('portfolio.opening_portfolio_studio')}</p>;
  return <Studio key={props.project.id} {...props} data={data} reload={reload}/>;
}

function Studio({ project, projects, challenges, data, reload, onProjectChanged, setCandidate }: Props & { data: PortfolioData; reload: () => Promise<void> }) {
  const { t, locale } = useLanguage();
  const [view, setView] = useState<View>('write');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const study = data.studies.find(s => s.projectId === project.id);
  const tools = data.tools.filter(t => t.projectId === project.id);
  const gallery = data.gallery.filter(g => g.projectId === project.id).sort((a, b) => a.position - b.position);
  const selected = new Set(data.milestones.filter(m => m.projectId === project.id).map(m => m.milestoneId));
  const status = readiness(project, study, tools, gallery);
  /** Runs one change, refreshes, and shows any error instead of failing silently. */
  const act = async (op: () => Promise<void>, refreshProject = false): Promise<boolean> => {
    setBusy(true);
    try { await op(); await reload(); if (refreshProject) await onProjectChanged(); setMessage(''); return true; }
    catch (e) { setMessage(e instanceof Error ? e.message : String(e)); return false; }
    finally { setBusy(false); }
  };
  const [draft, setDraft] = useState<CaseStudyInput>(() => toInput(project, study));
  // The last saved or loaded state. Comparing with it (not with props that refresh a moment later) keeps "unsaved" accurate.
  const [baseline, setBaseline] = useState<CaseStudyInput>(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const stored = JSON.stringify(toInput(project, study));
  // If the project was edited elsewhere (for example "Edit project"), adopt it, but never overwrite unsaved typing.
  useEffect(() => {
    if (!dirty && JSON.stringify(baseline) !== stored) { const next = JSON.parse(stored) as CaseStudyInput; setDraft(next); setBaseline(next); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);
  return <section className="project-section portfolio-studio" aria-labelledby="portfolio-heading">
    <div className="page-head">
      <div><h2 id="portfolio-heading">{t('portfolio.portfolio_studio')}</h2>
        <p>{t('portfolio.a_private_case_study_for_this_project_nothing_leaves_this_computer_unless_you_export_it_and_you_review_exactly_what_is_included_first')}</p></div>
      <label className="check-inline"><input type="checkbox" checked={project.portfolioCandidate} onChange={e => void setCandidate(e.target.checked)}/> {t('portfolio.portfolio_candidate')}</label>
    </div>
    <p className="quiet-note portfolio-status" role="status">{t(status.done===1?'portfolio.readiness_one':'portfolio.readiness_many',{done:displayNumber(status.done,locale),total:displayNumber(status.total,locale)})}{status.missing.length?t('portfolio.still_empty',{missing:status.missing.map(item=>localized(item,t).toLowerCase()).join(', ')}):t('portfolio.ready_suffix')}{dirty?t('portfolio.unsaved_suffix'):''}</p>
    <div className="segmented portfolio-views" role="group" aria-label={t('portfolio.portfolio_section')}>{views.map(v => <button key={v.id} className={view === v.id ? 'active' : ''} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{localized(v.label,t)}</button>)}</div>
    {message && <p role="alert" className="form-error">{message}</p>}
    {view === 'write' && <ChallengeHandoff projectId={project.id} challenges={challenges} draft={draft} setDraft={setDraft} tools={tools} busy={busy} act={act}/>}
    {view === 'write' && <WriteView project={project} draft={draft} setDraft={setDraft} dirty={dirty} busy={busy} onSave={async () => { const ok = await act(() => saveCaseStudy(draft), true); if (ok) setBaseline(draft); return ok; }}/>}
    {view === 'tools' && <ToolsView project={project} projects={projects} challenges={challenges} tools={tools} gallery={gallery} busy={busy} act={act}/>}
    {view === 'gallery' && <GalleryView project={project} projects={projects} challenges={challenges} tools={tools} gallery={gallery} busy={busy} act={act}/>}
    {view === 'timeline' && <TimelineView project={project} projects={projects} selected={selected} busy={busy} act={act}/>}
    {view === 'preview' && <PreviewView project={project} dirty={dirty} stamp={JSON.stringify([data, project.updatedAtMs])}/>}
  </section>;
}

function toInput(p: Project, s = blankStudy(p.id)): CaseStudyInput {
  return { projectId: p.id, teamKind: s.teamKind, background: s.background, scope: s.scope, constraints: s.constraints, approach: s.approach, methodology: s.methodology, challenges: s.challenges, solutions: s.solutions, deliverables: s.deliverables, outcomes: s.outcomes, portfolioSummary: p.portfolioSummary, objectives: p.objectives, contributions: p.contributions, decisions: p.decisions, lessons: p.lessons };
}

type Field = { key: keyof CaseStudyInput; label: string; hint?: string; rows?: number };
const groups: { title: string; fields: Field[] }[] = [
  { title: 'Technical context', fields: [
    { key: 'background', label: 'Project background', hint: 'Where the work came from and why it mattered.' },
    { key: 'objectives', label: 'Problem or design objective' },
    { key: 'scope', label: 'Scope of work' },
    { key: 'constraints', label: 'Constraints or requirements' },
    { key: 'contributions', label: 'My role and responsibilities', hint: 'What you personally did. Be specific and accurate.' },
  ] },
  { title: 'Engineering process', fields: [
    { key: 'approach', label: 'Technical approach' },
    { key: 'methodology', label: 'Design methodology' },
    { key: 'decisions', label: 'Important decisions' },
    { key: 'challenges', label: 'Challenges encountered' },
    { key: 'solutions', label: 'Solutions implemented' },
  ] },
  { title: 'Results', fields: [
    { key: 'deliverables', label: 'Deliverables' },
    { key: 'outcomes', label: 'Outcomes', hint: 'Only what actually happened. Leave it empty rather than guess.' },
    { key: 'lessons', label: 'Lessons learned' },
  ] },
];

function WriteView({ project, draft, setDraft, dirty, busy, onSave }: { project: Project; draft: CaseStudyInput; setDraft: (d: CaseStudyInput) => void; dirty: boolean; busy: boolean; onSave: () => Promise<boolean> }) {
  const { t, locale } = useLanguage();
  const set = (patch: Partial<CaseStudyInput>) => setDraft({ ...draft, ...patch });
  const [saved, setSaved] = useState(false);
  return <form className="portfolio-form" onSubmit={async e => { e.preventDefault(); setSaved(await onSave()); }}>
    <div className="portfolio-identity">
      <strong>{project.title}</strong>
      <span>{projectTerm(project.discipline,t)} · {projectTerm(project.projectType,t)}{project.startDate&&project.targetDate?' · '+t('portfolio.portfolio_date_range',{start:displayDate(project.startDate,locale),end:displayDate(project.targetDate,locale)}):project.startDate?' · '+t('engineering.project.start_value',{date:displayDate(project.startDate,locale)}):project.targetDate?' · '+t('engineering.project.target_value',{date:displayDate(project.targetDate,locale)}):''}</span>
      <small>{t('portfolio.title_discipline_type_and_dates_come_from_the_project_use_edit_project_to_change_them')}</small>
    </div>
    <label>{t('portfolio.professional_summary')}<small>{t('portfolio.two_or_three_sentences_a_reader_sees_first')}</small>
      <textarea rows={3} maxLength={20000} value={draft.portfolioSummary} onChange={e => { set({ portfolioSummary: e.target.value }); setSaved(false); }}/></label>
    <label>{t('portfolio.project_type')}<select value={draft.teamKind} onChange={e => { set({ teamKind: e.target.value as TeamKind }); setSaved(false); }}><option value="individual">{t('portfolio.individual_project')}</option><option value="team">{t('portfolio.team_project')}</option></select></label>
    {groups.map((g, i) => <details key={g.title} className="more-options" open={i === 0 || g.fields.some(f => String(draft[f.key]).trim() !== '')}>
      <summary>{localized(g.title,t)}</summary>
      {g.fields.map(f => <label key={f.key}>{localized(f.label,t)}{f.hint && <small>{localized(f.hint,t)}</small>}<textarea rows={f.rows ?? 4} maxLength={20000} value={String(draft[f.key])} onChange={e => { set({ [f.key]: e.target.value } as Partial<CaseStudyInput>); setSaved(false); }}/></label>)}
    </details>)}
    <div className="dialog-actions portfolio-actions">
      {saved && !dirty && <span className="quiet-note" role="status">{t('portfolio.draft_saved')}</span>}
      <button className="primary-button" type="submit" disabled={busy || !dirty}>{t('portfolio.save_draft')}</button>
    </div>
  </form>;
}

type Act = (op: () => Promise<void>, refreshProject?: boolean) => Promise<boolean>;

type HandoffOption = { key: string; field: 'objectives' | 'scope' | 'deliverables' | 'software' | 'skill'; text: string; display: string; skillId?: string };
function ChallengeHandoff({ projectId, challenges, draft, setDraft, tools, busy, act }: { projectId: string; challenges: ChallengeData | null; draft: CaseStudyInput; setDraft: (draft: CaseStudyInput) => void; tools: PortfolioTool[]; busy: boolean; act: Act }) {
  const { t, locale } = useLanguage();
  const [chosen, setChosen] = useState<string[]>([]);
  const sources = completedChallengeSources(projectId, challenges);
  if (!sources.length) return null;
  const presentation = (source: typeof sources[number]) => {
    const original = challenges?.versions.find(item => item.id === source.challengeId && item.version === source.contentVersion);
    return original ? presentChallenge(original, locale) : null;
  };
  const optionsFor = (source: typeof sources[number]): HandoffOption[] => {
    const key = source.challengeId + ':' + source.contentVersion + ':';
    const shown = presentation(source);
    return [
      ...source.objectives.map((text, i) => ({ key: key + 'objective:' + i, field: 'objectives' as const, text: 'Learning objective: ' + text, display: shown?.translated ? shown.content.objectives[i] ?? text : text })),
      ...(source.scope ? [{ key: key + 'scope', field: 'scope' as const, text: 'Challenge brief: ' + source.scope, display: shown?.translated ? shown.content.description : source.scope }] : []),
      ...source.deliverables.map((text, i) => ({ key: key + 'deliverable:' + i, field: 'deliverables' as const, text: 'Requested deliverable: ' + text, display: shown?.translated ? shown.content.deliverables[i] ?? text : text })),
      ...(source.software ? [{ key: key + 'software', field: 'software' as const, text: source.software, display: source.software }] : []),
      ...source.skills.map((skill, i) => ({ key: key + 'skill:' + i, field: 'skill' as const, text: skill.title, display: locale === 'fr-FR' && challengeTermKeys[skill.title] ? t(challengeTermKeys[skill.title]!) : skill.title, skillId: skill.id })),
    ];
  };
  const all = sources.flatMap(optionsFor);
  const selected = all.filter(option => chosen.includes(option.key));
  const apply = async () => {
    const next = { ...draft };
    for (const field of ['objectives', 'scope', 'deliverables'] as const) {
      const additions = [...new Set(selected.filter(option => option.field === field).map(option => option.text))];
      const lines = next[field].split('\n').map(line => line.trim());
      const fresh = additions.filter(text => !lines.includes(text));
      if (fresh.length) next[field] += (next[field] && !next[field].endsWith('\n') ? '\n' : '') + fresh.join('\n');
    }
    const current = tools.map(tool => ({ kind: tool.kind, name: tool.name, skillId: tool.skillId }));
    const additions = selected.filter(option => option.field === 'software' || option.field === 'skill').map(option => ({ kind: option.field as ToolKind, name: option.text, skillId: option.skillId ?? null }))
      .filter(option => !current.some(tool => tool.kind === option.kind && tool.name.toLowerCase() === option.name.toLowerCase()));
    const unique = additions.filter((option, index) => additions.findIndex(other => other.kind === option.kind && other.name.toLowerCase() === option.name.toLowerCase()) === index);
    if (unique.length && !await act(() => setPortfolioTools(projectId, [...current, ...unique]))) return;
    setDraft(next);
    setChosen([]);
  };
  return <details className="more-options challenge-handoff">
    <summary>{t('portfolio.review_count',{count:displayNumber(sources.filter(source=>!source.missing).length,locale)})}</summary>
    <p className="quiet-note">{t('portfolio.select_only_details_that_describe_your_work_objectives_scope_and_requested_deliverables_come_from_the_challenge_brief_they_do_not_prove_completed_results_text_stays_in_your_draft_until_you_save_it_software_and_skills_are_added_to_this_private_portfolio_only_when_you_apply_them')}</p>
    <p className="quiet-note">{t('portfolio.challenge_source_language_notice')}</p>
    {sources.map(source => <section key={source.challengeId + ':' + source.contentVersion} className="challenge-handoff-source">
      <h3>{source.missing?t('engineering.challenge.challenge_unavailable'):presentation(source)?.content.title ?? source.title}</h3><small>{t('portfolio.source_version',{id:source.challengeId,version:displayNumber(source.contentVersion,locale)})}</small>
      {!source.missing && locale === 'fr-FR' && !presentation(source)?.translated && <p role="status" className="quiet-note">{t('engineering.challenge.translation_unavailable')}</p>}
      {source.missing ? <p className="quiet-note">{t('portfolio.saved_challenge_version_unavailable_no_suggestions_can_be_adopted_from_this_record')}</p> : <div className="challenge-handoff-options">
        {optionsFor(source).map(option => <label key={option.key}><input type="checkbox" checked={chosen.includes(option.key)} onChange={event => setChosen(event.target.checked ? [...chosen, option.key] : chosen.filter(key => key !== option.key))}/><span><strong>{t(option.field === 'skill' ? 'portfolio.skill' : option.field === 'software' ? 'portfolio.software' : option.field === 'scope' ? 'portfolio.scope' : option.field === 'objectives' ? 'portfolio.objective' : 'portfolio.deliverable')}</strong> {option.field==='objectives'?t('portfolio.learning_objective')+' '+option.display:option.field==='scope'?t('portfolio.challenge_brief')+' '+option.display:option.field==='deliverables'?t('portfolio.requested_deliverable')+' '+option.display:option.display}</span></label>)}
      </div>}
    </section>)}
    <button className="soft-button" disabled={busy || !selected.length} onClick={() => void apply()}>{t('portfolio.add_selected_to_portfolio_draft')}</button>
  </details>;
}

function ToolsView({ project, projects, challenges, tools, gallery, busy, act }: { project: Project; projects: ProjectsData; challenges: ChallengeData | null; tools: PortfolioTool[]; gallery: GalleryItem[]; busy: boolean; act: Act }) {
  const { t: translate } = useLanguage();
  const [name, setName] = useState({ software: '', skill: '' });
  const sug = suggestionsFor(project, projects, challenges, tools, gallery);
  const save = (next: { kind: ToolKind; name: string; skillId: string | null }[]) => act(() => setPortfolioTools(project.id, next));
  const current = tools.map(t => ({ kind: t.kind, name: t.name, skillId: t.skillId }));
  const add = async (kind: ToolKind, value: string, skillId: string | null = null) => {
    const v = value.trim(); if (!v) return;
    if (current.some(t => t.kind === kind && t.name.toLowerCase() === v.toLowerCase())) return;
    if (await save([...current, { kind, name: v, skillId }])) setName(n => ({ ...n, [kind]: '' }));
  };
  const block = (kind: ToolKind, title: string, choices: string[], placeholder: string) => <div className="tool-block">
    <h3>{localized(title,translate)}</h3>
    {tools.filter(t => t.kind === kind).length ? <ul className="chip-list">{tools.filter(t => t.kind === kind).map(t => <li key={t.id}>{t.name}<button className="icon-button" aria-label={translate('portfolio.remove_named',{name:t.name})} disabled={busy} onClick={() => void save(current.filter(c => !(c.kind === kind && c.name === t.name)))}><X size={14}/></button></li>)}</ul>
      : <p className="quiet-note">{translate(kind==='software'?'portfolio.no_software_listed_yet':'portfolio.no_skills_listed_yet')}</p>}
    <div className="inline-add">
      <label className="sr-only" htmlFor={'add-' + kind}>{localized(placeholder,translate)}</label>
      <input id={'add-' + kind} list={'choices-' + kind} placeholder={localized(placeholder,translate)} maxLength={100} value={name[kind]} onChange={e => setName({ ...name, [kind]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void add(kind, name[kind]); } }}/>
      <datalist id={'choices-' + kind}>{choices.map(c => <option key={c} value={c}/>)}</datalist>
      <button className="soft-button" disabled={busy || !name[kind].trim()} onClick={() => void add(kind, name[kind])}><Plus size={14}/> {translate(kind==='software'?'portfolio.add_software':'portfolio.add_skill')}</button>
    </div>
  </div>;
  return <div className="portfolio-tools">
    <p className="quiet-note">{translate('portfolio.list_what_you_want_a_reader_to_see_a_tool_only_appears_here_because_you_added_it_and_listing_it_does_not_claim_proficiency')}</p>
    {block('software', 'Software used', commonSoftware, 'Software name')}
    {block('skill', 'Skills practiced', commonSkills, 'Skill name')}
    {(sug.software.length > 0 || sug.skills.length > 0) && <div className="suggestions" aria-label={translate('portfolio.suggestions_from_this_project')}>
      <h3>{translate('portfolio.suggestions_from_this_project')}</h3>
      <p className="quiet-note">{translate('portfolio.taken_from_the_project_s_software_and_its_completed_challenges_completed_challenges_are_self_reported_exercises_so_add_only_what_you_can_stand_behind')}</p>
      <ul className="chip-list">{sug.software.map(s => <li key={'sw' + s}>{s}<button className="text-link" disabled={busy} aria-label={translate('portfolio.add_software_named',{name:s})} onClick={() => void add('software', s)}>{translate('portfolio.add')}</button></li>)}
        {sug.skills.map(s => <li key={'sk' + s.id}>{s.title}<button className="text-link" disabled={busy} aria-label={translate('portfolio.add_skill_named',{name:s.title})} onClick={() => void add('skill', s.title, s.id)}>{translate('portfolio.add')}</button></li>)}</ul>
    </div>}
  </div>;
}

function Thumb({ item }: { item: GalleryItem }) {
  const { t } = useLanguage();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let live = true; setSrc(null); if (item.missing) return; galleryImageData(item.id).then(s => { if (live) setSrc(s); }, () => undefined); return () => { live = false; }; }, [item.id, item.missing]);
  if (item.missing) return <span className="thumb thumb-missing" role="img" aria-label={t('portfolio.file_missing')}>{t('portfolio.missing')}</span>;
  return src ? <img className="thumb" src={src} alt={item.altText || item.caption || item.displayName}/> : <span className="thumb thumb-empty" aria-hidden="true"/>;
}

function GalleryView({ project, projects, challenges, tools, gallery, busy, act }: { project: Project; projects: ProjectsData; challenges: ChallengeData | null; tools: PortfolioTool[]; gallery: GalleryItem[]; busy: boolean; act: Act }) {
  const { t, locale } = useLanguage();
  const [path, setPath] = useState('');
  const [texts, setTexts] = useState<Record<string, { caption: string; alt: string }>>({});
  const [large, setLarge] = useState<GalleryItem | null>(null);
  const sug = suggestionsFor(project, projects, challenges, tools, gallery);
  const text = (g: GalleryItem) => texts[g.id] ?? { caption: g.caption, alt: g.altText };
  const move = (i: number, by: number) => { const ids = gallery.map(g => g.id); const [id] = ids.splice(i, 1); ids.splice(i + by, 0, id!); void act(() => reorderGallery(project.id, ids)); };
  const addPaths = async (paths: string[]) => { for (const p of paths) if (!await act(() => addGalleryImage(project.id, p))) return false; return true; };
  return <div className="portfolio-gallery">
    <p className="quiet-note">{t('portfolio.choose_the_images_you_want_to_show_only_these_are_copied_into_an_export_the_originals_are_never_moved_changed_or_deleted')}</p>
    <div className="inline-add">
      {isNativePortfolio() && <button className="soft-button" disabled={busy} onClick={() => void browseImages(t('portfolio.select_portfolio_images'),t('portfolio.images')).then(addPaths)}><Plus size={14}/> {t('portfolio.choose_images')}</button>}
      <label className="sr-only" htmlFor="gallery-path">{t('portfolio.advanced_absolute_path_to_an_image')}</label>
      <input id="gallery-path" placeholder={t('portfolio.advanced_absolute_path_to_an_image')} value={path} onChange={e => setPath(e.target.value)}/>
      <button className="soft-button" disabled={busy || !path.trim()} onClick={() => void addPaths([path.trim()]).then(ok => { if (ok) setPath(''); })}>{t('portfolio.add_image')}</button>
    </div>
    {sug.images.length > 0 && <details className="more-options"><summary>{t('portfolio.images_attached',{count:displayNumber(sug.images.length,locale)})}</summary>
      <ul className="suggest-list">{sug.images.map(i => <li key={i.path}><span>{i.label} <small>{localized(i.source,t)}</small></span><button className="soft-button" disabled={busy} aria-label={t('portfolio.add_to_gallery_named',{name:i.label})} onClick={() => void act(() => addGalleryImage(project.id, i.path))}>{t('portfolio.add_to_gallery')}</button></li>)}</ul></details>}
    {gallery.length ? <ul className="gallery-list" aria-label={t('portfolio.gallery_images')}>{gallery.map((g, i) => <li key={g.id} className="gallery-row">
      <button className="thumb-button" aria-label={t('portfolio.preview_named',{name:g.caption||g.displayName})} disabled={g.missing} onClick={() => setLarge(g)}><Thumb item={g}/></button>
      <div className="gallery-fields">
        <strong>{g.displayName}{g.missing && <span className="tag overdue">{t('portfolio.file_missing')}</span>}</strong>
        <label>{t('portfolio.caption')}<input maxLength={300} value={text(g).caption} onChange={e => setTexts({ ...texts, [g.id]: { ...text(g), caption: e.target.value } })}/></label>
        <label>{t('portfolio.alternative_text')}<small>{t('portfolio.describe_the_image_for_readers_who_cannot_see_it')}</small><input maxLength={500} value={text(g).alt} onChange={e => setTexts({ ...texts, [g.id]: { ...text(g), alt: e.target.value } })}/></label>
        <div className="button-row">
          <button className="soft-button" disabled={busy || (text(g).caption === g.caption && text(g).alt === g.altText)} aria-label={t('portfolio.save_text_named',{name:g.displayName})} onClick={() => void act(() => saveGalleryItem(g.id, text(g).caption, text(g).alt)).then(ok => { if (ok) setTexts(t => Object.fromEntries(Object.entries(t).filter(([k]) => k !== g.id))); })}>{t('portfolio.save_text')}</button>
          <button className="icon-button" aria-label={t('portfolio.move_up_named',{name:g.displayName})} disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowUp size={15}/></button>
          <button className="icon-button" aria-label={t('portfolio.move_down_named',{name:g.displayName})} disabled={busy || i === gallery.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15}/></button>
          <button className="icon-button" aria-label={t('portfolio.remove_from_gallery_named',{name:g.displayName})} title={t('portfolio.remove_from_the_gallery_the_file_is_kept')} disabled={busy} onClick={() => void act(() => removeGalleryItem(g.id))}><Trash2 size={15}/></button>
        </div>
      </div>
    </li>)}</ul> : <div className="empty-state compact" role="status"><p><strong>{t('portfolio.no_gallery_images_yet')}</strong> {t('portfolio.add_screenshots_drawings_or_renders_that_show_the_work')}</p></div>}
    {large && <LargeImage item={large} onClose={() => setLarge(null)}/>}
  </div>;
}

function LargeImage({ item, onClose }: { item: GalleryItem; onClose: () => void }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { ref.current?.showModal(); galleryImageData(item.id).then(setSrc, e => setError(String(e))); }, [item.id]);
  return <dialog className="rose-dialog image-dialog" ref={ref} onClose={onClose} aria-label={t('portfolio.image_preview_named',{name:item.caption||item.displayName})}>
    {src ? <img src={src} alt={item.altText || item.caption || item.displayName}/> : <p>{error||t('portfolio.loading')}</p>}
    {item.caption && <p>{item.caption}</p>}
    <div className="dialog-actions"><button className="soft-button" autoFocus onClick={() => ref.current?.close()}>{t('portfolio.close')}</button></div>
  </dialog>;
}

function TimelineView({ project, projects, selected, busy, act }: { project: Project; projects: ProjectsData; selected: Set<string>; busy: boolean; act: Act }) {
  const { t, locale } = useLanguage();
  const ms = projects.milestones.filter(m => m.projectId === project.id).sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const toggle = (id: string, on: boolean) => void act(() => setPortfolioMilestones(project.id, ms.map(m => m.id).filter(x => x === id ? on : selected.has(x))));
  if (!ms.length) return <div className="empty-state compact" role="status"><p><strong>{t('portfolio.no_milestones_yet')}</strong> {t('portfolio.add_milestones_under_the_milestones_tab_then_choose_which_ones_belong_in_the_timeline')}</p></div>;
  return <div className="portfolio-timeline">
    <p className="quiet-note">{t('portfolio.choose_the_milestones_to_show_only_the_title_date_and_whether_it_is_complete_are_used_milestone_notes_stay_private')}</p>
    <ul className="check-list">{ms.map(m => <li key={m.id}><label><input type="checkbox" disabled={busy} checked={selected.has(m.id)} onChange={e => toggle(m.id, e.target.checked)}/> <span><strong>{m.title}</strong> <small>{displayDate(m.targetDate,locale)}{m.completedAtMs?t('portfolio.timeline_completed'):''}</small></span></label></li>)}</ul>
  </div>;
}

function PreviewView({ project, dirty, stamp }: { project: Project; dirty: boolean; stamp: string }) {
  const { t, locale } = useLanguage();
  const native = isNativePortfolio();
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState('');
  const [folder, setFolder] = useState('');
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exists, setExists] = useState(false);
  const [working, setWorking] = useState(false);
  const [exportLanguage, setExportLanguage] = useState<ExportLanguage>('en');
  useEffect(() => {
    if (!native) return; let live = true;
    setPreview(null);
    previewCaseStudy(project.id, exportLanguage).then(p => { if (live) { setPreview(p); setError(''); } }, e => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [project.id, native, stamp, exportLanguage]);
  const doExport = async (overwrite: boolean) => {
    setWorking(true); setError(''); setResult(null);
    try { setResult(await exportCaseStudy(project.id, folder.trim(), overwrite, exportLanguage)); setExists(false); }
    catch (e) { const text = e instanceof Error ? e.message : String(e); if (text.startsWith('EXISTS')) { setExists(true); } else { setExists(false); setError(text); } }
    finally { setWorking(false); }
  };
  if (!native) return <div className="empty-state compact" role="status"><p><strong>{t('portfolio.preview_and_export_need_the_desktop_app')}</strong> {t('portfolio.authoring_works_here_run_civildesk_to_see_the_finished_case_study_and_export_it')}</p></div>;
  return <div className="portfolio-preview">
    {dirty && <p className="quiet-note" role="status">{t('portfolio.you_have_unsaved_changes_save_the_draft_in_the_write_section_to_include_them')}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <label>{t('portfolio.export_template_language')}
      <select value={exportLanguage} disabled={working} onChange={event => { setExportLanguage(event.target.value as ExportLanguage); setResult(null); setExists(false); }}>
        <option value="en">English</option><option value="fr">Français</option>
      </select>
    </label>
    <p className="quiet-note">{t('portfolio.export_template_language_explanation')}</p>
    {preview && <>
      <div className="export-review" aria-label={t('portfolio.what_the_export_contains')}>
        <h3>{t('portfolio.what_will_be_included')}</h3>
        <ul>{preview.included.map(x => <li key={x}>{x}</li>)}</ul>
        <p className="quiet-note">{t('portfolio.not_included_file_paths_journal_entries_tasks_reminders_milestone_notes_unselected_files_or_anything_not_listed_above')}</p>
        {preview.warnings.length > 0 && <ul className="warn-list" aria-label={t('portfolio.things_to_check')}>{preview.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      </div>
      <iframe className="preview-frame" title={t('portfolio.preview_of',{name:project.title})} sandbox="" srcDoc={preview.html}/>
    </>}
    <div className="export-box">
      <h3>{t('portfolio.export_as_a_website_folder')}</h3>
      <p className="quiet-note">{t('portfolio.export_description')}</p>
      <div className="inline-add">
        {native && <button className="soft-button" onClick={() => void browseFolder(t('portfolio.choose_where_to_save_the_case_study')).then(f => { if (f) setFolder(f); })}>{t('portfolio.choose_folder')}</button>}
        <label className="sr-only" htmlFor="export-folder">{t('portfolio.export_folder_absolute_path')}</label>
        <input id="export-folder" placeholder={t('portfolio.export_folder_absolute_path')} value={folder} onChange={e => { setFolder(e.target.value); setExists(false); }}/>
        <button className="primary-button" disabled={working || !folder.trim() || !preview} onClick={() => void doExport(false)}>{t('portfolio.export_case_study')}</button>
      </div>
      {exists && <div className="replace-box" role="alert"><p>{t('portfolio.an_export_with_this_name_already_exists_in_that_folder_replacing_it_deletes_only_the_earlier_civildesk_export')}</p>
        <div className="button-row"><button className="primary-button" disabled={working} onClick={() => void doExport(true)}>{t('portfolio.replace_existing_export')}</button><button className="soft-button" onClick={() => setExists(false)}>{t('portfolio.cancel')}</button></div></div>}
      {result && <div className="export-done" role="status"><p><strong>{t('portfolio.exported')}</strong> {t(result.files.length===1?'portfolio.file_one':'portfolio.file_many',{count:displayNumber(result.files.length,locale),folder:result.folder})}</p>
        <ul>{result.files.map(f => <li key={f}>{f}</li>)}</ul>
        {result.warnings.length > 0 && <ul className="warn-list">{result.warnings.map(w => <li key={w}>{w}</li>)}</ul>}</div>}
    </div>
  </div>;
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import library from '../../src-tauri/src/challenge_library.json';
import { LanguageProvider, useLanguage } from './LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { ProjectsPage } from '../ProjectsPage';
import { ChallengesPage } from '../ChallengesPage';
import type { Project, ProjectsData } from '../services/projects';
import type { WorkspaceData } from '../services/workspace';
import type { ChallengeData } from '../services/challenges';
import { displayDate, displayPercent } from './format';
import { presentChallenge } from './challengeContent';

const project:Project={id:'project-1',title:'Bridge review',description:'Original user notes',discipline:'Structural Engineering',category:'',projectType:'Academic exercise',software:['AutoCAD'],startDate:'2026-11-16',targetDate:'2026-12-01',status:'In Progress',priority:'normal',createdAtMs:1,updatedAtMs:1,completedAtMs:null,portfolioCandidate:false,portfolioSummary:'',objectives:'',contributions:'',skills:'',decisions:'',lessons:''};
const projects=():ProjectsData=>({projects:[{...project}],milestones:[{id:'mile-1',projectId:project.id,title:'Drawing review',description:'User milestone notes',targetDate:'2026-12-01',completedAtMs:null,createdAtMs:1,updatedAtMs:1}],files:[{id:'file-1',projectId:project.id,displayName:'drawing.dwg',path:'C:\\Synthetic\\drawing.dwg',category:'Drawing',description:'',addedAtMs:1,missing:false}],journal:[{id:'journal-1',projectId:project.id,title:'Field notes',entryDate:'2026-11-16',description:'User journal text',workCompleted:'Existing work',problems:'',solutions:'',skills:'',fileIds:['file-1'],createdAtMs:1,updatedAtMs:1}]});
const workspace=()=>({tasks:[]} as unknown as WorkspaceData);
const challenges=():ChallengeData=>({challenges:structuredClone(library),versions:structuredClone(library),settings:{automatic:false,tracks:['AutoCAD','Civil 3D','Revit'],difficulties:['Beginner','Intermediate','Advanced'],weeklyCount:1},assignments:[],progress:[],evidence:[],pathways:[],projects:[]});
const noop=async()=>true;
function Switcher(){const {settings,setSettings}=useLanguage();return <><button onClick={()=>void setSettings({...settings,manualLocale:'en-US',englishOverrideDate:null})}>Test English</button><button onClick={()=>void setSettings({...settings,manualLocale:'fr-FR',englishOverrideDate:null})}>Test French</button></>}
async function french(children:React.ReactNode){localStorage.clear();await saveLanguageSettings({...defaultLanguageSettings,manualLocale:'fr-FR'});return render(<LanguageProvider><Switcher/>{children}</LanguageProvider>)}
function projectPage(data:ProjectsData,options:Partial<Parameters<typeof ProjectsPage>[0]>={}){
  const saveProject=vi.fn(noop),completeMilestone=vi.fn(async()=>{}),openFile=vi.fn(async()=>{});
  return {saveProject,completeMilestone,openFile,element:<ProjectsPage data={data} workspace={workspace()} saveProject={saveProject} saveMilestone={noop} completeMilestone={completeMilestone} deleteItem={async()=>{}} associateTask={async()=>{}} saveTask={noop} completeTask={async()=>{}} saveFile={noop} openFile={openFile} saveJournal={noop} {...options}/>};
}
function challengePage(data:ChallengeData,options:Partial<Parameters<typeof ChallengesPage>[0]>={}){
  const act=vi.fn(async()=>{}),link=vi.fn(async()=>{}),openProject=vi.fn();
  return {act,link,openProject,element:<ChallengesPage data={data} projects={projects()} refresh={async()=>{}} saveSettings={async()=>{}} assign={async()=>{}} act={act} evidence={async()=>{}} removeEvidence={async()=>{}} link={link} createProject={async()=>project.id} openProject={openProject} {...options}/>};
}
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks()});

describe('French Engineering interface',()=>{
  it('keeps project filters and an unsaved edit draft through in-place language changes',async()=>{
    const data=projects(),before=structuredClone(data),{element,saveProject}=projectPage(data);
    await french(element);
    expect(await screen.findByRole('heading',{name:'Projets'})).toBeInTheDocument();
    expect(screen.getByText('Génie des structures')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox',{name:'Filtrer par statut'}),{target:{value:'all'}});
    fireEvent.click(screen.getByRole('button',{name:'Modifier Bridge review'}));
    const dialog=screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Domaine')).toHaveValue('Génie des structures');
    fireEvent.change(within(dialog).getByRole('textbox',{name:'Titre du projet'}),{target:{value:'Draft title'}});
    fireEvent.click(screen.getByRole('button',{name:'Test English'}));
    expect(await within(dialog).findByRole('textbox',{name:'Project title'})).toHaveValue('Draft title');
    expect(screen.getByRole('combobox',{name:'Filter by status'})).toHaveValue('all');
    fireEvent.click(screen.getByRole('button',{name:'Test French'}));
    expect(await within(dialog).findByRole('textbox',{name:'Titre du projet'})).toHaveValue('Draft title');
    expect(saveProject).not.toHaveBeenCalled();
    expect(data).toEqual(before);
  });
  it('localizes milestones, files and journal while retaining exact IDs and paths',async()=>{
    const data=projects(),before=structuredClone(data),{element,completeMilestone,openFile}=projectPage(data,{initialProjectId:project.id});
    await french(element);
    await screen.findByRole('heading',{name:'Bridge review'});
    fireEvent.click(screen.getByRole('tab',{name:'Jalons'}));
    expect(screen.getByText('User milestone notes')).toBeInTheDocument();
    expect(screen.getByText(/1 décembre 2026/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Terminer Drawing review'}));
    expect(completeMilestone).toHaveBeenCalledExactlyOnceWith('mile-1',true);
    fireEvent.click(screen.getByRole('tab',{name:'Fichiers'}));
    expect(screen.getByText('C:\\Synthetic\\drawing.dwg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Ouvrir'}));
    expect(openFile).toHaveBeenCalledWith('file-1');
    fireEvent.click(screen.getByRole('tab',{name:'Journal'}));
    expect(screen.getByText('User journal text')).toBeInTheDocument();
    expect(screen.getByText('Existing work')).toBeInTheDocument();
    expect(data).toEqual(before);
  });
  it('preserves a historical challenge version, checklist index and linked project identity',async()=>{
    const data=challenges(),c=data.challenges[0]!;
    data.progress=[{challengeId:c.id,contentVersion:1,mode:'guided',status:'In Progress',notes:'My notes',deadlineDate:'2026-12-01',startedAtMs:1,completedAtMs:null,checks:[0]}];
    data.challenges[0]={...c,title:'Newer title',version:2};
    data.projects=[{challengeId:c.id,projectId:project.id,createdFromChallenge:false}];
    const before=structuredClone(data),{element,act,openProject}=challengePage(data,{initialChallengeId:c.id});
    await french(element);
    expect(await screen.findByRole('heading',{name:presentChallenge(c,'fr-FR').content.title})).toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:'Newer title'})).toBeNull();
    expect(screen.getByRole('combobox',{name:'Mode d’apprentissage'})).toHaveValue('guided');
    expect(screen.getByRole('heading',{name:'Liste de vérification'})).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('checkbox',{name:presentChallenge(c,'fr-FR').content.checklist[1]})[0]!);
    expect(act).toHaveBeenCalledWith(c.id,'check',{check:1});
    fireEvent.click(screen.getByRole('button',{name:'Ouvrir l’espace de travail'}));
    expect(openProject).toHaveBeenCalledWith(project.id);
    fireEvent.click(screen.getByRole('button',{name:'Test English'}));
    expect(await screen.findByRole('heading',{name:c.title})).toBeInTheDocument();
    expect(data).toEqual(before);
  });
  it('localizes Board, Library, Skills and history controls without changing challenge records',async()=>{
    const data=challenges(),before=structuredClone(data),{element}=challengePage(data);
    await french(element);
    expect(await screen.findByRole('heading',{name:'Défis d’ingénierie'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Tableau'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Bibliothèque'}));
    expect(screen.getByRole('button',{name:'Tous'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Compétences'}));
    expect(screen.getByText(/ne constituent pas une certification/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Historique'}));
    expect(screen.getByRole('heading',{name:'Semaines précédentes'})).toBeInTheDocument();
    expect(data).toEqual(before);
  });
  it('renders French guided and brief source fields while language changes leave saved state intact',async()=>{
    const data=challenges(),c=data.challenges[0]!,translated=presentChallenge(c,'fr-FR').content;
    data.progress=[{challengeId:c.id,contentVersion:1,mode:'brief',status:'In Progress',notes:'My original notes',deadlineDate:null,startedAtMs:1,completedAtMs:null,checks:[0]}];
    data.evidence=[{id:'evidence-1',challengeId:c.id,displayName:'drawing.dwg',path:'C:\\Synthetic\\drawing.dwg',category:'Drawing',addedAtMs:1,missing:false}];
    const before=structuredClone(data),{element,act}=challengePage(data,{initialChallengeId:c.id});
    await french(element);
    expect(await screen.findByRole('heading',{name:translated.title})).toBeInTheDocument();
    expect(screen.getByText(translated.brief)).toBeInTheDocument();
    expect(screen.getAllByText(translated.checklist[0]!).length).toBeGreaterThan(0);
    expect(screen.getByText(translated.deliverables[0]!)).toBeInTheDocument();
    expect(screen.getByRole('combobox',{name:'Mode d’apprentissage'})).toHaveValue('brief');
    expect(screen.getByRole('textbox',{name:'Notes personnelles'})).toHaveValue('My original notes');
    expect(screen.getByText('drawing.dwg')).toBeInTheDocument();
    const note=screen.getByRole('textbox',{name:'Notes personnelles'});
    note.focus();
    fireEvent.change(note,{target:{value:'Unsaved language-switch note'}});
    const language=screen.getByRole('combobox',{name:'Langue du contenu'});
    language.focus();
    fireEvent.change(language,{target:{value:'en-US'}});
    expect(await screen.findByRole('heading',{name:c.title})).toBeInTheDocument();
    expect(screen.getByText(c.brief)).toBeInTheDocument();
    expect(screen.getByRole('combobox',{name:'Learning mode'})).toHaveValue('brief');
    expect(screen.getByRole('textbox',{name:'Personal notes'})).toHaveValue('Unsaved language-switch note');
    fireEvent.change(screen.getByRole('combobox',{name:'Content language'}),{target:{value:'fr-FR'}});
    expect(await screen.findByText(translated.brief)).toBeInTheDocument();
    expect(screen.getByRole('textbox',{name:'Notes personnelles'})).toHaveValue('Unsaved language-switch note');
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(data).toEqual(before);
    expect(act).not.toHaveBeenCalled();
  });
  it('discloses untranslated historical source and translates exact pathway definitions',async()=>{
    const data=challenges(),current=data.challenges[0]!;
    const historical={...current,version:0,title:'Earlier enclosure exercise',guided:['Earlier instructions'],checklist:['Earlier check']};
    data.versions=[historical,...data.versions];
    data.progress=[{challengeId:current.id,contentVersion:0,mode:'guided',status:'In Progress',notes:'Historical notes',deadlineDate:null,startedAtMs:1,completedAtMs:null,checks:[0]}];
    const before=structuredClone(data),{element}=challengePage(data);
    const view=await french(element);
    fireEvent.click(await screen.findByRole('button',{name:'Bibliothèque'}));
    fireEvent.click(screen.getByRole('button',{name:/Earlier enclosure exercise/}));
    expect(await screen.findByRole('heading',{name:'Earlier enclosure exercise'})).toBeInTheDocument();
    expect(screen.getByText(/Cette version enregistrée du défi/)).toHaveAttribute('role','status');
    expect(screen.getByText('Earlier instructions')).toBeInTheDocument();
    expect(screen.queryByText('Dessiner un petit local technique')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Test English'}));
    expect(await screen.findByRole('heading',{name:'Earlier enclosure exercise'})).toBeInTheDocument();
    expect(data).toEqual(before);
    view.unmount();
    const pathData=challenges();
    pathData.pathways=[{id:'cad-foundations',title:'AutoCAD drawing practice',description:'Optional sequence of educational exercises',track:'AutoCAD',challengeIds:['acad-drafting','acad-site-plan','acad-layout']}];
    const pathBefore=structuredClone(pathData);
    const pathPage=challengePage(pathData);
    await french(pathPage.element);
    fireEvent.click(await screen.findByRole('button',{name:'Parcours'}));
    expect(screen.getByRole('heading',{name:'Pratique du dessin AutoCAD'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Dessiner un petit local technique'})).toBeInTheDocument();
    expect(pathData).toEqual(pathBefore);
  });
  it('uses locale-aware project dates and percentages',()=>{
    expect(displayDate('2026-12-01','fr-FR')).toBe('1 décembre 2026');
    expect(displayPercent(0.25,'fr-FR')).toMatch(/^25\s?%$/);
  });
});

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import library from '../../src-tauri/src/challenge_library.json';
import { PortfolioStudio } from './PortfolioStudio';
import { addGalleryImage, loadPortfolio, resetPortfolioPreview, setPortfolioMilestones } from '../services/portfolio';
import { LanguageProvider, useLanguage } from '../i18n/LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import type { Project, ProjectsData } from '../services/projects';
import type { ChallengeData } from '../services/challenges';

const project:Project={id:'portfolio-project-1',title:'Bridge review',description:'User project notes',discipline:'Structural Engineering',category:'',projectType:'Academic exercise',software:['Civil 3D'],startDate:'2026-11-16',targetDate:'2026-12-01',status:'In Progress',priority:null,createdAtMs:1,updatedAtMs:1,completedAtMs:null,portfolioCandidate:false,portfolioSummary:'',objectives:'',contributions:'',skills:'',decisions:'',lessons:''};
const projects=():ProjectsData=>({projects:[project],milestones:[{id:'mile-1',projectId:project.id,title:'Design review',description:'Private milestone notes',targetDate:'2026-12-01',completedAtMs:null,createdAtMs:1,updatedAtMs:1}],files:[],journal:[]});
function Switcher(){const {settings,setSettings}=useLanguage();return <><button onClick={()=>void setSettings({...settings,manualLocale:'en-US',englishOverrideDate:null})}>Test English</button><button onClick={()=>void setSettings({...settings,manualLocale:'fr-FR',englishOverrideDate:null})}>Test French</button></>}
async function mount(options:Partial<Parameters<typeof PortfolioStudio>[0]>={}){
  await saveLanguageSettings({...defaultLanguageSettings,manualLocale:'fr-FR'});
  const setCandidate=vi.fn(async()=>{}),onProjectChanged=vi.fn(async()=>{});
  render(<LanguageProvider><Switcher/><PortfolioStudio project={project} projects={projects()} challenges={null} onProjectChanged={onProjectChanged} setCandidate={setCandidate} {...options}/></LanguageProvider>);
  await screen.findByRole('heading',{name:'Studio portfolio'});
  return {setCandidate,onProjectChanged};
}
const section=(name:string)=>fireEvent.click(within(screen.getByRole('group',{name:'Section du portfolio'})).getByRole('button',{name}));
beforeEach(()=>{localStorage.clear();resetPortfolioPreview()});
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks()});

it('localizes authoring and keeps an unsaved draft and selected section across language changes',async()=>{
  const {setCandidate,onProjectChanged}=await mount();
  expect(screen.getByText(/0 élément.*sur 7/)).toBeInTheDocument();
  expect(screen.getByRole('checkbox',{name:'Candidat au portfolio'})).not.toBeChecked();
  fireEvent.change(screen.getByLabelText(/Résumé professionnel/),{target:{value:'My original English text'}});
  expect(screen.getByText(/modifications non enregistrées/)).toBeInTheDocument();
  section('Logiciels et compétences');
  expect(screen.getByText('Aucun logiciel indiqué pour le moment.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByRole('button',{name:'Software & skills'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Write'}));
  expect(screen.getByLabelText(/Professional summary/)).toHaveValue('My original English text');
  fireEvent.click(screen.getByRole('button',{name:'Test French'}));
  expect(await screen.findByRole('button',{name:'Rédiger'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByLabelText(/Résumé professionnel/)).toHaveValue('My original English text');
  expect((await loadPortfolio()).studies).toHaveLength(0);
  expect(setCandidate).not.toHaveBeenCalled();
  expect(onProjectChanged).not.toHaveBeenCalled();
});

it('keeps gallery captions, alt text and ordering during locale changes',async()=>{
  await addGalleryImage(project.id,'C:\\Synthetic\\first.png');
  await addGalleryImage(project.id,'C:\\Synthetic\\second.jpg');
  const before=await loadPortfolio();
  await mount();section('Galerie');
  const first=screen.getByRole('button',{name:'Aperçu de first.png'}).closest('li')!;
  fireEvent.change(within(first).getByRole('textbox',{name:'Légende'}),{target:{value:'Original caption'}});
  fireEvent.change(within(first).getByRole('textbox',{name:/Texte alternatif/}),{target:{value:'Original alt text'}});
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByRole('button',{name:'Gallery'})).toHaveAttribute('aria-pressed','true');
  const same=screen.getByRole('button',{name:'Preview first.png'}).closest('li')!;
  expect(within(same).getByRole('textbox',{name:'Caption'})).toHaveValue('Original caption');
  expect(within(same).getByRole('textbox',{name:/Alternative text/})).toHaveValue('Original alt text');
  expect((await loadPortfolio()).gallery).toEqual(before.gallery);
  expect(screen.getByRole('list',{name:'Gallery images'}).querySelectorAll('li.gallery-row')[0]).toBe(same);
});

it('localizes timeline dates without changing selected milestone IDs',async()=>{
  await setPortfolioMilestones(project.id,['mile-1']);
  const before=await loadPortfolio();
  await mount();section('Chronologie');
  expect(screen.getByText('1 décembre 2026')).toBeInTheDocument();
  expect(screen.getByRole('checkbox',{name:/Design review/})).toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByRole('button',{name:'Timeline'})).toHaveAttribute('aria-pressed','true');
  expect((await loadPortfolio()).milestones).toEqual(before.milestones);
});

it('reviews the saved challenge version in French without rewriting selected draft content',async()=>{
  const first={...library[0]!,id:'source-1',title:'Same title',objectives:['Original objective'],deliverables:['Original drawing']};
  const newer={...first,version:2,objectives:['New objective']};
  const challenges={challenges:[newer],versions:[first,newer],settings:{automatic:false,tracks:[],difficulties:[],weeklyCount:1},assignments:[],progress:[{challengeId:first.id,contentVersion:1,mode:'guided' as const,status:'Completed' as const,notes:'PRIVATE',deadlineDate:null,startedAtMs:1,completedAtMs:2,checks:[]}],evidence:[],pathways:[],projects:[{challengeId:first.id,projectId:project.id,createdFromChallenge:false}]} as ChallengeData;
  const before=structuredClone(challenges);
  await mount({challenges});
  fireEvent.click(screen.getByText(/Examiner les propositions des défis terminés/));
  expect(screen.getByText(/Objectif d’apprentissage : Original objective/)).toBeInTheDocument();
  expect(screen.queryByText(/New objective/)).toBeNull();
  fireEvent.click(screen.getByText(/Objectif d’apprentissage : Original objective/).closest('label')!.querySelector('input')!);
  fireEvent.click(screen.getByRole('button',{name:'Ajouter la sélection au brouillon'}));
  expect(screen.getByLabelText(/Problème ou objectif de conception/)).toHaveValue('Learning objective: Original objective');
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByText(/Learning objective: Original objective/)).toBeInTheDocument();
  expect(challenges).toEqual(before);
  expect((await loadPortfolio()).studies).toHaveLength(0);
});

it('shows a version-matched French suggestion but applies the original English source text',async()=>{
  const source=library[0]!;
  const challenges={challenges:[source],versions:[source],settings:{automatic:false,tracks:[],difficulties:[],weeklyCount:1},assignments:[],progress:[{challengeId:source.id,contentVersion:1,mode:'guided' as const,status:'Completed' as const,notes:'PRIVATE ORIGINAL NOTE',deadlineDate:null,startedAtMs:1,completedAtMs:2,checks:[]}],evidence:[],pathways:[],projects:[{challengeId:source.id,projectId:project.id,createdFromChallenge:false}]} as ChallengeData;
  const before=structuredClone(challenges);
  await mount({challenges});
  fireEvent.click(screen.getByText(/Examiner les propositions des défis terminés/));
  expect(screen.getByRole('heading',{name:'Dessiner un petit local technique'})).toBeInTheDocument();
  expect(screen.getByText(/Leur ajout copie le texte original du défi/)).toBeInTheDocument();
  const option=screen.getByText(/Objectif d’apprentissage : Définir les unités du dessin/).closest('label')!;
  fireEvent.click(within(option).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button',{name:'Ajouter la sélection au brouillon'}));
  expect(screen.getByLabelText(/Problème ou objectif de conception/)).toHaveValue('Learning objective: '+source.objectives[0]);
  expect((await loadPortfolio()).studies).toHaveLength(0);
  expect(challenges).toEqual(before);
  expect(document.body.textContent).not.toContain('PRIVATE ORIGINAL NOTE');
});

it('shows French preview and export guidance in browser preview without publishing',async()=>{
  await mount();section('Aperçu et exportation');
  expect(screen.getByText(/nécessitent l’application de bureau/)).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/Exporter l’étude de cas/})).toBeNull();
  expect((await loadPortfolio()).gallery).toHaveLength(0);
});

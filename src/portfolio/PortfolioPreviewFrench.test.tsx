import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LanguageProvider, useLanguage } from '../i18n/LanguageProvider';
import { defaultLanguageSettings, frenchDatesForWeek } from '../domain/language';
import { localDate } from '../domain/scheduling';
import { saveLanguageSettings } from '../services/language';
import { PortfolioStudio } from './PortfolioStudio';
import type { Project, ProjectsData } from '../services/projects';

const spies=vi.hoisted(()=>({
  preview:vi.fn(async(_projectId:string, language='en')=>({html:`<!doctype html><html lang="${language}"><body><h1>Authored title</h1></body></html>`,included:['Title and project type'],warnings:[]})),
  export:vi.fn(async()=>({folder:'C:\\Synthetic\\export',files:['index.html'],warnings:[]})),
}));
vi.mock('../services/portfolio',async importOriginal=>({
  ...await importOriginal<typeof import('../services/portfolio')>(),
  isNativePortfolio:()=>true,
  previewCaseStudy:spies.preview,
  exportCaseStudy:spies.export,
}));

const project:Project={id:'preview-project',title:'Authored title',description:'Private project notes',discipline:'Civil drafting',category:'',projectType:'Academic exercise',software:[],startDate:null,targetDate:null,status:'Planning',priority:null,createdAtMs:1,updatedAtMs:1,completedAtMs:null,portfolioCandidate:false,portfolioSummary:'',objectives:'',contributions:'',skills:'',decisions:'',lessons:''};
function Switcher(){const {settings,setSettings}=useLanguage();return <><button onClick={()=>void setSettings({...settings,manualLocale:'en-US',englishOverrideDate:null})}>Test English</button><button onClick={()=>void setSettings({...settings,manualLocale:'fr-FR',englishOverrideDate:null})}>Test French</button></>}
afterEach(()=>{cleanup();localStorage.clear();spies.preview.mockClear();spies.export.mockClear()});

it('changes preview controls without changing generated HTML or starting an export',async()=>{
  localStorage.clear();
  await saveLanguageSettings({...defaultLanguageSettings,manualLocale:'fr-FR'});
  render(<LanguageProvider><Switcher/><PortfolioStudio project={project} projects={{projects:[project],milestones:[],files:[],journal:[]} as ProjectsData} challenges={null} onProjectChanged={async()=>{}} setCandidate={async()=>{}}/></LanguageProvider>);
  await screen.findByRole('heading',{name:'Studio portfolio'});
  fireEvent.click(screen.getByRole('button',{name:'Aperçu et exportation'}));
  const frame=await screen.findByTitle('Aperçu de Authored title');
  const html=(frame as HTMLIFrameElement).srcdoc;
  expect(html).toContain('lang="en"');
  expect(spies.preview).toHaveBeenCalledExactlyOnceWith('preview-project','en');
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByTitle('Preview of Authored title')).toBe(frame);
  expect((frame as HTMLIFrameElement).srcdoc).toBe(html);
  expect(spies.preview).toHaveBeenCalledTimes(1);
  expect(spies.export).not.toHaveBeenCalled();
});

it('keeps the explicit export language independent of the interface and exports only after the button is pressed',async()=>{
  await saveLanguageSettings({...defaultLanguageSettings,manualLocale:'en-US'});
  render(<LanguageProvider><Switcher/><PortfolioStudio project={project} projects={{projects:[project],milestones:[],files:[],journal:[]} as ProjectsData} challenges={null} onProjectChanged={async()=>{}} setCandidate={async()=>{}}/></LanguageProvider>);
  await screen.findByRole('heading',{name:'Portfolio Studio'});
  fireEvent.change(screen.getByLabelText(/Professional summary/),{target:{value:'Unsaved authored English draft'}});
  fireEvent.click(screen.getByRole('button',{name:'Preview & export'}));
  const choice=screen.getByRole('combobox',{name:'Website template language'});
  expect(choice).toHaveValue('en');
  expect((await screen.findByTitle('Preview of Authored title') as HTMLIFrameElement).srcdoc).toContain('lang="en"');
  fireEvent.change(choice,{target:{value:'fr'}});
  expect((await screen.findByTitle('Preview of Authored title') as HTMLIFrameElement).srcdoc).toContain('lang="fr"');
  expect(spies.preview).toHaveBeenLastCalledWith('preview-project','fr');
  expect(spies.export).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Test French'}));
  expect(await screen.findByRole('combobox',{name:'Langue du modèle de site Web'})).toHaveValue('fr');
  expect((await screen.findByTitle('Aperçu de Authored title') as HTMLIFrameElement).srcdoc).toContain('lang="fr"');
  expect(spies.preview).toHaveBeenCalledTimes(2);
  fireEvent.change(screen.getByPlaceholderText('Dossier d’exportation (chemin absolu)'),{target:{value:'C:\\Synthetic\\exports'}});
  fireEvent.click(screen.getByRole('button',{name:'Exporter l’étude de cas'}));
  expect(spies.export).toHaveBeenCalledExactlyOnceWith('preview-project','C:\\Synthetic\\exports',false,'fr');
  fireEvent.click(screen.getByRole('button',{name:'Rédiger'}));
  expect(screen.getByLabelText(/Résumé professionnel/)).toHaveValue('Unsaved authored English draft');
});

it('defaults to English website output on a selected surprise French day',async()=>{
  const today=localDate();
  const seed=Array.from({length:1000},(_,i)=>`portfolio-surprise-${i}`).find(value=>frenchDatesForWeek(value,today,1).includes(today));
  expect(seed).toBeDefined();
  await saveLanguageSettings({...defaultLanguageSettings,manualLocale:null,surpriseEnabled:true,seed:seed!});
  render(<LanguageProvider><PortfolioStudio project={project} projects={{projects:[project],milestones:[],files:[],journal:[]} as ProjectsData} challenges={null} onProjectChanged={async()=>{}} setCandidate={async()=>{}}/></LanguageProvider>);
  await screen.findByRole('heading',{name:'Studio portfolio'});
  fireEvent.click(screen.getByRole('button',{name:'Aperçu et exportation'}));
  expect(screen.getByRole('combobox',{name:'Langue du modèle de site Web'})).toHaveValue('en');
  expect((await screen.findByTitle('Aperçu de Authored title') as HTMLIFrameElement).srcdoc).toContain('lang="en"');
  expect(spies.export).not.toHaveBeenCalled();
});

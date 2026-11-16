import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LanguageProvider, useLanguage } from '../i18n/LanguageProvider';
import { defaultLanguageSettings } from '../domain/language';
import { saveLanguageSettings } from '../services/language';
import { PortfolioStudio } from './PortfolioStudio';
import type { Project, ProjectsData } from '../services/projects';

const spies=vi.hoisted(()=>({
  preview:vi.fn(async()=>({html:'<!doctype html><html lang="en"><body><h1>Authored title</h1></body></html>',included:['Title and project type'],warnings:[]})),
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
  expect(spies.preview).toHaveBeenCalledExactlyOnceWith('preview-project');
  fireEvent.click(screen.getByRole('button',{name:'Test English'}));
  expect(await screen.findByTitle('Preview of Authored title')).toBe(frame);
  expect((frame as HTMLIFrameElement).srcdoc).toBe(html);
  expect(spies.preview).toHaveBeenCalledTimes(1);
  expect(spies.export).not.toHaveBeenCalled();
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import library from '../src-tauri/src/challenge_library.json';
import { localDate } from './domain/scheduling';
import { addDays } from './domain/agenda';
import { saveEvent } from './services/calendar';
import { associateTask, loadProjects, saveMilestone, saveProject } from './services/projects';
import { loadWorkspace, saveTask } from './services/workspace';
import { challengeAction, loadChallenges } from './services/challenges';
import { createNote, resetNotesPreview } from './services/notes';
import { addConceptLink, createConcept, resetKnowledgePreview } from './services/knowledge';

describe('first-run workspace', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it('saves onboarding, navigation, and Pip visibility across remounts', async () => {
    const view = render(<App/>);
    fireEvent.change(await screen.findByLabelText('What should we call you?'), { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter CivilDesk/ }));
    expect(await screen.findByRole('heading', { name: /Alex/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pet Pip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Pip page' }));
    expect(await screen.findByText('Pip likes having you around.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Pip' }));
    expect(await screen.findByText('Pip is taking a break')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Pip page' })).not.toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('civildesk.preview.v1')!).preferences.pipVisible).toBe(false));
    view.unmount();
    render(<App/>);
    fireEvent.click(await screen.findByRole('button', { name: 'Pip' }));
    expect(await screen.findByText('Pip is taking a break')).toBeInTheDocument();
  });

  it('shows a recoverable error when stored state cannot be read', async () => {
    localStorage.setItem('civildesk.preview.v1', '{invalid');
    render(<App/>);
    expect(await screen.findByText('CivilDesk could not open')).toBeInTheDocument();
    expect(screen.getByText('Error: Preview preferences could not be read.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('creates, edits, completes, reopens, and deletes a task through the workspace', async () => {
    render(<App/>);
    fireEvent.change(await screen.findByLabelText('What should we call you?'), { target: { value: 'Casey' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter CivilDesk/ }));
    await screen.findByRole('heading', { name: /Casey/ });
    fireEvent.click(screen.getByRole('button', { name: 'Personal' }));
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Review drainage drawing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save task' }));
    expect(await screen.findByText('Review drainage drawing')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Complete Review drainage drawing' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter tasks' }), { target: { value: 'done' } });
    expect(await screen.findByRole('button', { name: 'Reopen Review drainage drawing' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reopen Review drainage drawing' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter tasks' }), { target: { value: 'open' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Review drainage drawing' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Review bridge drawing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save task' }));
    expect(await screen.findByText('Review bridge drawing')).toBeInTheDocument();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Review bridge drawing' }));
    await waitFor(() => expect(screen.queryByText('Review bridge drawing')).not.toBeInTheDocument());
    confirm.mockRestore();
  });

  it('creates and removes an all-day calendar event', async () => {
    render(<App/>);
    fireEvent.change(await screen.findByLabelText('What should we call you?'), { target: { value: 'Jordan' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter CivilDesk/ }));
    await screen.findByRole('heading', { name: /Jordan/ });
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    fireEvent.click(screen.getByRole('button', { name: 'New event' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Site visit' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'All-day event' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save event' }));
    expect(await screen.findByText('Site visit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Site visit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Updated site visit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save event' }));
    expect(await screen.findByText('Updated site visit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Updated site visit' }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Updated site visit')).not.toBeInTheDocument());
    confirm.mockRestore();
  });

  async function enter(name: string) {
    render(<App/>);
    fireEvent.change(await screen.findByLabelText('What should we call you?'), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: /Enter CivilDesk/ }));
    await screen.findByRole('heading', { name: new RegExp(name) });
  }

  it('shows only intent-based navigation and keeps engineering reachable through its group', async () => {
    await enter('Sam');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    for (const name of ['My Day', 'School', 'Personal', 'Calendar', 'Focus']) expect(within(nav).getByRole('button', { name: name })).toBeInTheDocument();
    for (const gone of ['Courses', 'Grades', 'Goals', 'Habits', 'Analytics']) expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument();
    const toggle = within(nav).getByRole('button', { name: 'Engineering' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(nav).queryByRole('button', { name: 'Challenges' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Projects', 'Challenges', 'Skills', 'Journal']) expect(within(nav).getByRole('button', { name })).toBeInTheDocument();
    fireEvent.click(within(nav).getByRole('button', { name: 'Challenges' }));
    expect(await screen.findByRole('heading', { name: 'Engineering Challenges' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Challenges' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText('Engineering')).toBeInTheDocument();
  });

  it('navigates between Notes, Knowledge Map and existing sections', async () => {
    resetNotesPreview();
    await enter('Morgan');
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    fireEvent.click(nav.getByRole('button', { name: 'Knowledge' }));
    fireEvent.click(nav.getByRole('button', { name: 'Notes' }));
    expect(await screen.findByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText('Knowledge')).toBeInTheDocument();
    fireEvent.click(nav.getByRole('button', { name: 'Knowledge Map' }));
    expect(await screen.findByRole('heading', { name: 'Knowledge Map' })).toBeInTheDocument();
    expect(screen.getByText(/Connections are never inferred/)).toBeInTheDocument();
    fireEvent.click(nav.getByRole('button', { name: 'Notes' }));
    expect(await screen.findByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    fireEvent.click(nav.getByRole('button', { name: 'School' }));
    expect(await screen.findByRole('heading', { name: 'School' })).toBeInTheDocument();
    fireEvent.click(nav.getByRole('button', { name: 'Notes' }));
    expect(await screen.findByRole('heading', { name: 'Notes' })).toBeInTheDocument();
  });

  it('opens exact linked records across Knowledge Map and Notes', async () => {
    resetNotesPreview(); resetKnowledgePreview();
    await createNote({ id: 'exact-note', title: 'Duplicate title', content: 'Exact note body', tags: [] });
    await createNote({ id: 'other-note', title: 'Duplicate title', content: 'Other body', tags: [] });
    await createConcept({ id: 'exact-concept', name: 'Concept', description: 'Exact concept' });
    await addConceptLink('exact-note', 'exact-concept');
    await enter('Dana');
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    fireEvent.click(nav.getByRole('button', { name: 'Knowledge' }));
    fireEvent.click(nav.getByRole('button', { name: 'Knowledge Map' }));
    const browse = within(await screen.findByRole('region', { name: 'Browse knowledge' }));
    fireEvent.click(browse.getByRole('button', { name: /exact-note.*Duplicate title/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open note for editing' }));
    expect(await screen.findByRole('textbox', { name: 'Content' })).toHaveValue('Exact note body');
    const connections = within(await screen.findByRole('region', { name: 'Connections' }));
    fireEvent.click(connections.getByRole('button', { name: 'Open' }));
    expect(await screen.findByRole('heading', { name: 'Concept' })).toBeInTheDocument();
    expect(screen.getByText('Exact concept')).toBeInTheDocument();
  });

  it('files tasks by area and shows today\'s tasks on My Day with a one-click completion', async () => {
    await enter('Riley');
    const today = new Date(); const key = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    fireEvent.click(screen.getByRole('button', { name: 'School' }));
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    expect(screen.getByRole('combobox', { name: 'Area' })).toHaveValue('School');
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Statics homework' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: key } });
    fireEvent.click(screen.getByRole('button', { name: 'Save task' }));
    expect(await screen.findByText('Statics homework')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Personal' }));
    expect(screen.queryByText('Statics homework')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'My Day' }));
    const today_ = await screen.findByRole('list', { name: 'Tasks for today' });
    expect(within(today_).getByText('Statics homework')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'What to focus on next' })).getByText('Statics homework')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Complete Statics homework' }));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Tasks for today' })).not.toBeInTheDocument());
    expect(screen.getByText(/1 of 1 done/)).toBeInTheDocument();
  });

  it('does not show engineering content on My Day when nothing engineering is active', async () => {
    await enter('Taylor');
    expect(screen.queryByText('Engineering challenge', { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'In progress' })).not.toBeInTheDocument();
    expect(screen.getByText('Nothing queued')).toBeInTheDocument();
  });

  it('opens the Focus page with the suggested task selected', async () => {
    await enter('Quinn');
    fireEvent.click(screen.getByRole('button', { name: 'Personal' }));
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Plan the week' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save task' }));
    await screen.findByText('Plan the week');
    fireEvent.click(screen.getByRole('button', { name: 'My Day' }));
    fireEvent.click(await screen.findByRole('button', { name: /Start focus/ }));
    const select = await screen.findByRole('combobox', { name: 'Working on' });
    expect((select as HTMLSelectElement).selectedOptions[0]?.textContent).toBe('Plan the week');
  });

  it('gives quick access to Pip\'s wardrobe and achievements from the Pip page', async () => {
    await enter('Morgan');
    fireEvent.click(screen.getByRole('button', { name: 'Open Pip page' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Wardrobe' }));
    expect(await screen.findByRole('heading', { name: 'Wardrobe' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Achievements' }));
    expect(await screen.findByRole('heading', { name: 'Achievements' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Pip' })).toHaveAttribute('aria-current', 'page');
  });

  it('navigates from browser-preview Calendar to the existing task and milestone and back', async () => {
    const id=crypto.randomUUID(), taskId=crypto.randomUUID(), milestoneId=crypto.randomUUID(), today=localDate();
    await saveProject({id,title:'Navigation project',description:'',discipline:'Civil drafting',category:'',projectType:'Educational',software:[],startDate:null,targetDate:null,status:'Planning',priority:null,createdAtMs:0,updatedAtMs:0,completedAtMs:null,portfolioCandidate:false,portfolioSummary:'',objectives:'',contributions:'',skills:'',decisions:'',lessons:''});
    await saveTask({id:taskId,title:'Navigation drawing task',description:'',category:'Engineering',priority:'normal',dueDate:today,dueTime:null,subtasks:[],reminderOffsetMinutes:null});
    await associateTask(taskId,id);
    await saveMilestone({id:milestoneId,projectId:id,title:'Navigation milestone',description:'',targetDate:today,completedAtMs:null,createdAtMs:0,updatedAtMs:0});
    const before=await loadProjects();
    await enter('Taylor');
    fireEvent.click(screen.getByRole('button',{name:'Calendar'}));
    fireEvent.click(screen.getByRole('button',{name:'Week'}));
    fireEvent.click(await screen.findByRole('button',{name:'Open project for Navigation drawing task'}));
    expect(await screen.findByRole('heading',{name:'Navigation project'})).toBeInTheDocument();
    expect(screen.getByRole('tab',{name:'Tasks'})).toHaveAttribute('aria-selected','true');
    expect(document.activeElement?.id).toBe('project-tasks-'+taskId);
    fireEvent.click(screen.getByRole('button',{name:'Back to Calendar'}));
    expect(screen.getByRole('button',{name:'Week'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button',{name:'Open project for Navigation drawing task'})).toHaveFocus();
    fireEvent.click(screen.getByRole('button',{name:'Open project for Navigation milestone'}));
    expect(await screen.findByRole('tab',{name:'Milestones'})).toHaveAttribute('aria-selected','true');
    expect(document.activeElement?.id).toBe('project-milestones-'+milestoneId);
    expect(await loadProjects()).toEqual(before);
  });

  it('opens a user-dated challenge from Calendar and returns without changing records',async()=>{
    const c=library[3]!, today=localDate();
    await challengeAction(c.id,'start',{mode:'guided'});
    await challengeAction(c.id,'deadline',{deadline:today});
    const beforeChallenges=await loadChallenges(), beforeWorkspace=await loadWorkspace();
    await enter('Avery');
    fireEvent.click(screen.getByRole('button',{name:'Calendar'}));
    fireEvent.click(screen.getByRole('button',{name:'Week'}));
    const open=await screen.findByRole('button',{name:'Open challenge '+c.title});
    expect(screen.getAllByRole('button',{name:'Open challenge '+c.title})).toHaveLength(1);
    fireEvent.click(open);
    expect(await screen.findByRole('heading',{name:c.title})).toHaveFocus();
    fireEvent.click(screen.getByRole('button',{name:'Back to Calendar'}));
    expect(screen.getByRole('button',{name:'Week'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button',{name:'Open challenge '+c.title})).toHaveFocus();
    fireEvent.click(screen.getByRole('button',{name:'Open challenge '+c.title}));
    fireEvent.click(screen.getByRole('button',{name:'View on Calendar'}));
    expect(screen.getByRole('button',{name:'Open challenge '+c.title})).toHaveFocus();
    expect(await loadChallenges()).toEqual(beforeChallenges);
    expect(await loadWorkspace()).toEqual(beforeWorkspace);
  });

  it('opens exact My Day commitments after state reload without changing their records',async()=>{
    const today=localDate(), soon=localDate(addDays(new Date(),1));
    const projectId=crypto.randomUUID(), taskId=crypto.randomUUID(), milestoneId=crypto.randomUUID(), eventId=crypto.randomUUID();
    const challenge=library[2]!;
    await saveProject({id:projectId,title:'Duplicate commitment',description:'',discipline:'Civil drafting',category:'',projectType:'Educational',software:[],startDate:null,targetDate:null,status:'Archived',priority:null,createdAtMs:0,updatedAtMs:0,completedAtMs:null,portfolioCandidate:false,portfolioSummary:'',objectives:'',contributions:'',skills:'',decisions:'',lessons:''});
    await saveTask({id:taskId,title:'Duplicate commitment',description:'',category:'Engineering',priority:'normal',dueDate:today,dueTime:null,subtasks:[],reminderOffsetMinutes:null});
    await associateTask(taskId,projectId);
    await saveMilestone({id:milestoneId,projectId,title:'Duplicate commitment',description:'',targetDate:soon,completedAtMs:null,createdAtMs:0,updatedAtMs:0});
    await saveEvent({id:eventId,title:'Duplicate commitment',description:'Existing calendar note',startDate:today,startTime:null,endDate:today,endTime:null,allDay:true,timeZone:'UTC',startAtMs:null,endAtMs:null,reminderOffsetMinutes:null});
    await challengeAction(challenge.id,'start',{mode:'guided'});
    await challengeAction(challenge.id,'deadline',{deadline:soon});
    const before={projects:await loadProjects(),workspace:await loadWorkspace(),challenges:await loadChallenges()};
    await enter('Riley');
    const view=screen;
    fireEvent.click(within(view.getByRole('list',{name:"Tasks for today"})).getByRole('button',{name:'Duplicate commitment'}));
    expect(await view.findByRole('tab',{name:'Tasks'})).toHaveAttribute('aria-selected','true');
    expect(document.activeElement?.id).toBe('project-tasks-'+taskId);
    fireEvent.click(view.getByRole('button',{name:'My Day'}));
    fireEvent.click(within(view.getByRole('list',{name:"Today's schedule"})).getByRole('button',{name:'Duplicate commitment'}));
    expect(await view.findByRole('heading',{name:'Calendar'})).toBeInTheDocument();
    expect(view.getByRole('heading',{name:'Duplicate commitment'}).closest('.event-details')).toHaveTextContent('Existing calendar note');
    fireEvent.click(view.getByRole('button',{name:'My Day'}));
    fireEvent.click(within(view.getByRole('list',{name:'Coming up'})).getByRole('button',{name:challenge.title}));
    expect(await view.findByRole('heading',{name:challenge.title})).toHaveFocus();
    fireEvent.click(view.getByRole('button',{name:'My Day'}));
    fireEvent.click(within(view.getByRole('list',{name:'Coming up'})).getByRole('button',{name:'Duplicate commitment'}));
    expect(await view.findByRole('tab',{name:'Milestones'})).toHaveAttribute('aria-selected','true');
    expect(document.activeElement?.id).toBe('project-milestones-'+milestoneId);
    expect(await loadProjects()).toEqual(before.projects);
    expect(await loadWorkspace()).toEqual(before.workspace);
    expect(await loadChallenges()).toEqual(before.challenges);
  });
});

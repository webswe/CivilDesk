import { describe, expect, it } from 'vitest';
import { commitmentTarget } from './commitmentNavigation';
import { defaultWorkspaceForTests } from '../test/fixtures';
import type { Task } from '../services/workspace';
import type { ProjectsData } from '../services/projects';
import type { ChallengeData } from '../services/challenges';
import type { AcademicData } from '../services/academic';

const task = (id:string, projectId:string|null=null):Task => ({id,title:'Same title',description:'',category:'Engineering',priority:'normal',dueDate:'2026-11-16',dueTime:null,subtasks:[],reminderOffsetMinutes:null,createdAtMs:0,updatedAtMs:0,completedAtMs:null,firstCompletedAtMs:null,projectId});
const project = (id:string,status:'Archived'|'Planning'='Planning') => ({id,title:'Same title',status});
const academic = {semesters:[],courses:[],work:[]} as unknown as AcademicData;

describe('My Day commitment destinations',()=>{
  it('uses record IDs across duplicate titles and resolves current data after refresh without mutation',()=>{
    const workspace=defaultWorkspaceForTests();
    workspace.tasks=[task('plain'),task('linked','p2'),task('other','p1')];
    workspace.events=[{id:'event-2',title:'Same title',description:'',startDate:'2026-11-16',startTime:null,endDate:'2026-11-16',endTime:null,allDay:true,timeZone:'UTC',startAtMs:null,endAtMs:null,reminderOffsetMinutes:null,createdAtMs:0,updatedAtMs:0}];
    const projects={projects:[project('p1'),project('p2','Archived')],milestones:[{id:'m1',projectId:'p1',title:'Same title'},{id:'m2',projectId:'p2',title:'Same title'}]} as unknown as ProjectsData;
    const challenges={challenges:[{id:'c1',title:'Same title'},{id:'c2',title:'Same title'}],versions:[]} as unknown as ChallengeData;
    const before=structuredClone({workspace,projects,challenges});
    expect(commitmentTarget({kind:'task',recordId:'linked'},workspace,projects,challenges,academic)).toEqual({kind:'projectTask',id:'linked',projectId:'p2'});
    expect(commitmentTarget({kind:'task',recordId:'plain'},workspace,projects,challenges,academic)).toEqual({kind:'task',id:'plain'});
    expect(commitmentTarget({kind:'milestone',recordId:'m2'},workspace,projects,challenges,academic)).toEqual({kind:'milestone',id:'m2',projectId:'p2'});
    expect(commitmentTarget({kind:'challenge',recordId:'c2'},workspace,projects,challenges,academic)).toEqual({kind:'challenge',id:'c2'});
    expect(commitmentTarget({kind:'event',recordId:'event-2'},workspace,projects,challenges,academic)).toEqual({kind:'event',id:'event-2',date:'2026-11-16'});
    expect(commitmentTarget({kind:'milestone',recordId:'m2'},structuredClone(workspace),structuredClone(projects),structuredClone(challenges),academic)).toEqual({kind:'milestone',id:'m2',projectId:'p2'});
    expect({workspace,projects,challenges}).toEqual(before);
  });

  it('declines missing records and missing project relationships',()=>{
    const workspace=defaultWorkspaceForTests(); workspace.tasks=[task('orphan','deleted')];
    const projects={projects:[],milestones:[{id:'orphan-milestone',projectId:'deleted'}]} as unknown as ProjectsData;
    const challenges={challenges:[],versions:[]} as unknown as unknown as ChallengeData;
    expect(commitmentTarget({kind:'task',recordId:'deleted'},workspace,projects,challenges,academic)).toBeNull();
    expect(commitmentTarget({kind:'event',recordId:'deleted'},workspace,projects,challenges,academic)).toBeNull();
    expect(commitmentTarget({kind:'challenge',recordId:'deleted'},workspace,projects,challenges,academic)).toBeNull();
    expect(commitmentTarget({kind:'milestone',recordId:'orphan-milestone'},workspace,projects,challenges,academic)).toBeNull();
    expect(commitmentTarget({kind:'task',recordId:'orphan'},workspace,projects,challenges,academic)).toEqual({kind:'task',id:'orphan'});
  });
});

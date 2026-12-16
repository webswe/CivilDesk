import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { localDate } from './domain/scheduling';
import { addDays, localRange } from './domain/agenda';
import { localInstant, type CalendarEvent, type CalendarInput } from './services/calendar';
import type { Task, WorkspaceData } from './services/workspace';
import type { PersonalData } from './services/personal';
import { scheduledOn } from './domain/personal';
import { taskArea } from './domain/areas';
import type { PersonalTab } from './personal/shared';
import type { ProjectsData } from './services/projects';
import type { ChallengeData } from './services/challenges';
import { activeChallengeDeadlines } from './services/challenges';
import type { StudyData } from './services/study';
import { blockState, blocksOn, timeRange } from './domain/study';
import type { AcademicData } from './services/academic';
import { courseworkItems, itemFor } from './domain/academic';
import { academicContext } from './i18n/academicFormat';
import { useLanguage } from './i18n/LanguageProvider';
import { displayDate, displayNumber, displayTime } from './i18n/format';
import { studyTimeRange } from './i18n/studyFormat';
import { personalCount } from './personal/format';
import type { TranslationKey } from './i18n/catalog';

type View = 'month' | 'week' | 'day';
export interface CalendarPosition { view: View; cursor: string; selected: string }
export interface ProjectCalendarTarget { kind: 'task' | 'milestone'; itemId: string }
export type CalendarReturnTarget = ProjectCalendarTarget | { kind: 'challenge'; itemId: string };
function monday(date:Date):Date { return addDays(date,-((date.getDay()+6)%7)); }
function datesFor(view:View,cursor:Date):Date[] {
  if(view==='day')return [cursor];
  if(view==='week'){const start=monday(cursor);return Array.from({length:7},(_,i)=>addDays(start,i));}
  const start=monday(new Date(cursor.getFullYear(),cursor.getMonth(),1));
  return Array.from({length:42},(_,i)=>addDays(start,i));
}
function draftFor(date:string,event?:CalendarEvent):CalendarInput{
  return event?{id:event.id,title:event.title,description:event.description,...localRange(event),allDay:event.allDay,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,startAtMs:event.startAtMs,endAtMs:event.endAtMs,reminderOffsetMinutes:event.reminderOffsetMinutes}
    :{id:crypto.randomUUID(),title:'',description:'',startDate:date,startTime:'09:00',endDate:date,endTime:'10:00',allDay:false,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,startAtMs:null,endAtMs:null,reminderOffsetMinutes:null};
}
export function CalendarPage({data,projects,challenges,academic,study,personal,openPersonal,openStudyBlock,openCoursework,openProject,openChallenge,position,onPositionChange,initialEventId,returnFocus,onReturnFocused,save,remove}:{data:WorkspaceData;projects:ProjectsData;challenges:ChallengeData;academic:AcademicData;study:StudyData;personal:PersonalData;openPersonal:(tab:PersonalTab)=>void;openStudyBlock:(blockId:string)=>void;openCoursework:(taskId:string)=>void;openProject?:(projectId:string,target:ProjectCalendarTarget)=>void;openChallenge?:(challengeId:string)=>void;position?:CalendarPosition;onPositionChange?:(position:CalendarPosition)=>void;initialEventId?:string|null;returnFocus?:CalendarReturnTarget|null;onReturnFocused?:()=>void;save:(e:CalendarInput)=>Promise<boolean>;remove:(id:string)=>Promise<void>}) {
  const { locale, t } = useLanguage();
  const coursework=courseworkItems(data.tasks,academic);
  // Routines appear only when the user gave them days and a time. Habits, goal dates and daily priorities never do.
  const routinesOn=(day:string)=>personal.routines.filter(r=>r.status==='active'&&r.scheduleTime&&scheduledOn(r,day));
  const isPersonalTask=(t:Task)=>!itemFor(coursework,t.id)&&taskArea(t.category,Boolean(t.projectId))==='personal';
  const [view,setView]=useState<View>(position?.view??'month');
  const [cursor,setCursor]=useState(()=>position?.cursor?new Date(position.cursor+'T12:00:00'):new Date());
  const [selected,setSelected]=useState(position?.selected??localDate());
  const [draft,setDraft]=useState<CalendarInput|null>(null);
  const [details,setDetails]=useState<CalendarEvent|null>(()=>data.events.find(e=>e.id===initialEventId)??null);
  const [formError,setFormError]=useState<TranslationKey | ''>('');
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(draft)dialog.current?.showModal();else dialog.current?.close();},[draft]);
  useEffect(()=>{onPositionChange?.({view,cursor:localDate(cursor),selected});},[view,cursor,selected,onPositionChange]);
  useEffect(()=>{if(!returnFocus)return;const action=returnFocus.kind==='challenge'?'calendar-challenge-':'calendar-project-'+returnFocus.kind+'-';const target=document.getElementById(action+returnFocus.itemId)??document.getElementById('calendar-day-'+selected);if(target){target.focus();onReturnFocused?.();}},[returnFocus,onReturnFocused,selected]);
  const days=datesFor(view,cursor);
  const step=(n:number)=>setCursor(d=>view==='month'?new Date(d.getFullYear(),d.getMonth()+n,Math.min(d.getDate(),28)):addDays(d,n*(view==='week'?7:1)));
  const patch=(v:Partial<CalendarInput>)=>setDraft(d=>d?{...d,...v}:d);
  const eventOn=(e:CalendarEvent,day:string)=>{const range=localRange(e);return range.startDate<=day&&range.endDate>=day;};
  const selectedEvents=data.events.filter(e=>eventOn(e,selected));
  const selectedTasks=data.tasks.filter(t=>t.dueDate===selected&&!t.completedAtMs);
  const selectedMilestones=projects.milestones.filter(m=>m.targetDate===selected&&!m.completedAtMs);
  const selectedBlocks=blocksOn(selected,study.blocks);
  const selectedRoutines=routinesOn(selected);
  const selectedDeadlines=activeChallengeDeadlines(challenges,selected);
  const selectedIsEmpty=[selectedEvents,selectedTasks,selectedMilestones,selectedBlocks,selectedRoutines,selectedDeadlines].every(items=>items.length===0);
  const count=(n:number,one:TranslationKey,many:TranslationKey)=>personalCount(n,locale,t,one,many);
  const shortTime=(value:string|null)=>value?displayTime(value,locale):t('cal.dateOnly');
  const eventTime=(event:CalendarEvent)=>{const range=localRange(event);return event.allDay?t('cal.allDay'):range.startTime&&range.endTime?`${displayTime(range.startTime,locale)}–${displayTime(range.endTime,locale)}`:t('cal.dateOnly');};
  const blockRange=(block:StudyData['blocks'][number])=>locale==='en-US'?timeRange(block):studyTimeRange({...block,isNew:false},locale,t);
  const dayLabel=(day:Date)=>{const key=localDate(day);return locale==='en-US'?day.toDateString():displayDate(key,locale,{weekday:'long',day:'numeric',month:'long',year:'numeric'});};
  const daySummary=(day:Date,events:number,tasks:number,milestones:number,blocks:number,routines:number,deadlines:number)=>t('cal.daySummary',{date:dayLabel(day),events:count(events,'cal.eventOne','cal.eventMany'),tasks:count(tasks,'cal.taskOne','cal.taskMany'),milestones:count(milestones,'cal.milestoneOne','cal.milestoneMany'),blocks:count(blocks,'cal.blockOne','cal.blockMany'),routines:count(routines,'cal.routineOne','cal.routineMany'),challenges:count(deadlines,'cal.challengeOne','cal.challengeMany')});
  const reminderLabel=(minutes:number)=>minutes===0?t('cal.atStart'):minutes===5?t('cal.fiveBefore'):minutes===15?t('cal.fifteenBefore'):minutes===60?t('cal.hourBefore'):minutes===1440?t('cal.dayBefore'):t('cal.minutesBefore',{count:displayNumber(minutes,locale)});
  async function submit(event:React.FormEvent) {
    event.preventDefault();if(!draft)return;
    let input:CalendarInput={...draft};
    if(!input.allDay){
      const start=localInstant(input.startDate,input.startTime||'');const end=localInstant(input.endDate,input.endTime||'');
      if(start===null||end===null){setFormError('cal.nonexistentTime');return;}
      if(end<=start){setFormError('cal.endBeforeStart');return;}
      input={...input,startAtMs:start,endAtMs:end,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
    }else input={...input,startTime:null,endTime:null,startAtMs:null,endAtMs:null};
    if(await save(input)){setDraft(null);setFormError('');}
  }
  return <div className="page-panel calendar-panel">
    <div className="page-head"><div><h1>{t('cal.title')}</h1><p>{t('cal.intro')}</p></div><button className="primary-button" onClick={()=>setDraft(draftFor(selected))}><Plus size={16}/> {t('cal.newEvent')}</button></div>
    <div className="calendar-toolbar"><div className="button-row">
      <button className="icon-button" aria-label={t('cal.previous')} onClick={()=>step(-1)}><ChevronLeft size={18}/></button>
      <button className="soft-button" onClick={()=>{setCursor(new Date());setSelected(localDate());}}>{t('cal.today')}</button>
      <button className="icon-button" aria-label={t('cal.next')} onClick={()=>step(1)}><ChevronRight size={18}/></button>
      <strong>{new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(cursor)}</strong>
    </div><div className="button-row">{(['month','week','day'] as const).map(v=><button key={v} className={view===v?'primary-button':'soft-button'} onClick={()=>setView(v)} aria-pressed={view===v}>{t(({month:'cal.month',week:'cal.week',day:'cal.day'} as const)[v])}</button>)}</div></div>
    <div className={'calendar-grid '+view}>
      <div className="calendar-weekdays">{datesFor('week',cursor).map(day=><span key={localDate(day)}>{new Intl.DateTimeFormat(locale,{weekday:'short'}).format(day)}</span>)}</div>
      <div className="calendar-cells">{days.map(day=>{
        const key=localDate(day);
        const events=data.events.filter(event=>eventOn(event,key));
        const tasks=data.tasks.filter(task=>task.dueDate===key&&!task.completedAtMs);
        const milestones=projects.milestones.filter(m=>m.targetDate===key&&!m.completedAtMs);
        const blocks=blocksOn(key,study.blocks);
        const routines=routinesOn(key);
        const deadlines=activeChallengeDeadlines(challenges,key);
        return <button id={'calendar-day-'+key} key={key} className={'calendar-day '+(key===selected?'selected ':'')+(day.getMonth()!==cursor.getMonth()&&view==='month'?'other-month':'')} onClick={()=>{setSelected(key);setCursor(day);}} aria-label={daySummary(day,events.length,tasks.length,milestones.length,blocks.length,routines.length,deadlines.length)} aria-pressed={key===selected}>
          <span className="day-number">{displayNumber(day.getDate(),locale)}</span>
          {events.slice(0,2).map(event=><span className="calendar-chip event" key={event.id}>{event.allDay?t('cal.allDay'):displayTime(localRange(event).startTime??'',locale)} · {event.title}</span>)}
          {tasks.slice(0,2).map(task=>{const linked=itemFor(coursework,task.id);return <span className={'calendar-chip deadline'+(linked?' '+linked.link.workType:'')} key={task.id}>{linked?t(({assignment:'school.assignment',quiz:'school.quiz',exam:'school.exam',general:'school.generalWork'} as const)[linked.link.workType]):t('cal.due')} · {task.title}</span>;})}
          {milestones.slice(0,2).map(m=><span className="calendar-chip milestone" key={m.id}>{t('cal.milestone')} · {m.title}</span>)}
          {deadlines.length>0&&<span className="calendar-chip challenge">{t('cal.challenge')} - {deadlines[0]?.challenge?.title??t('cal.unavailable')}{deadlines.length>1?' +'+displayNumber(deadlines.length-1,locale):''}</span>}
          {blocks.slice(0,2).map(block=><span className="calendar-chip study" key={block.id}>{t('cal.study')} · {academic.courses.find(course=>course.id===block.courseId)?.code??t('cal.courseUnavailable')}</span>)}
          {routines.slice(0,1).map(routine=><span className="calendar-chip routine" key={routine.id}>{displayTime(routine.scheduleTime!,locale)} · {routine.name}</span>)}
          {events.length+tasks.length+milestones.length+blocks.length+deadlines.length>4&&<small>{t('cal.more',{count:displayNumber(events.length+tasks.length+milestones.length+blocks.length+deadlines.length-4,locale)})}</small>}
        </button>;
      })}</div>
    </div>
    <div className="calendar-detail" aria-live="polite">
      <h2>{displayDate(selected,locale,{weekday:'long',month:'long',day:'numeric'})}</h2>
      {selectedEvents.map(event=><article key={event.id} className="calendar-detail-row"><button className="text-link" onClick={()=>setDetails(event)}>{event.title}</button><small>{eventTime(event)} · {t('cal.event')}</small></article>)}
      {selectedTasks.map(task=>{const linked=itemFor(coursework,task.id);const project=task.projectId?projects.projects.find(p=>p.id===task.projectId):null;return <article key={task.id} className="calendar-detail-row">
        {linked?<button className="text-link" aria-label={t('cal.openCoursework',{name:task.title,course:linked.course.code})} onClick={()=>openCoursework(task.id)}>{task.title}</button>:isPersonalTask(task)?<button className="text-link" aria-label={t('cal.openPersonal',{name:task.title})} onClick={()=>openPersonal('overview')}>{task.title}</button>:<strong>{task.title}</strong>}
        <small>{shortTime(task.dueTime)} · {linked?academicContext(linked,t):t('cal.taskDeadline')}</small>
        {task.projectId&&(project?openProject&&<button id={'calendar-project-task-'+task.id} className="text-link" aria-label={t('cal.openProjectFor',{name:task.title})} onClick={()=>openProject(task.projectId!,{kind:'task',itemId:task.id})}>{t('cal.openProject')}</button>:<small>{t('cal.projectUnavailable')}</small>)}
      </article>;})}
      {selectedIsEmpty&&<p role="status">{t('cal.emptyDay')}</p>}
      {selectedRoutines.map(routine=><article key={routine.id} className="calendar-detail-row"><button className="text-link" aria-label={t('cal.openRoutine',{name:routine.name})} onClick={()=>openPersonal('routines')}>{t('cal.scheduledRoutine')} · {routine.name}</button><small>{displayTime(routine.scheduleTime!,locale)} · {t('cal.scheduledRoutine')} · {count(routine.steps.length,'cal.stepsOne','cal.stepsMany')}</small></article>)}
      {selectedBlocks.map(block=>{const state=blockState(block,study.sessions,new Date());const course=academic.courses.find(c=>c.id===block.courseId);return <article key={block.id} className="calendar-detail-row"><button className="text-link" aria-label={t('cal.openBlock',{name:block.title||course?.code||t('cal.courseUnavailable')})} onClick={()=>openStudyBlock(block.id)}>{t('cal.study')} · {course?.code??t('cal.courseUnavailable')}{block.title?' · '+block.title:''}</button><small>{blockRange(block)} · {t('cal.studyBlock')} · {t(state==='completed'?'cal.studied':state==='missed'?'cal.missed':state==='cancelled'?'cal.cancelled':'cal.planned')}</small></article>;})}
      {selectedMilestones.map(milestone=>{const project=projects.projects.find(p=>p.id===milestone.projectId);return <article key={milestone.id} className="calendar-detail-row"><strong>{milestone.title}</strong><small>{t('cal.projectMilestone')} · {project?.title??t('cal.projectUnavailable')}</small>{openProject&&project&&<button id={'calendar-project-milestone-'+milestone.id} className="text-link" aria-label={t('cal.openProjectFor',{name:milestone.title})} onClick={()=>openProject(milestone.projectId,{kind:'milestone',itemId:milestone.id})}>{t('cal.openProject')}</button>}</article>;})}
      {details&&<div className="event-details" role="region" aria-label={t('cal.eventDetails')}><h3>{details.title}</h3><p>{details.description||t('cal.noDescription')}</p><p>{details.allDay?(localRange(details).startDate===localRange(details).endDate?t('cal.eventAllDayRange',{date:displayDate(localRange(details).startDate,locale)}):t('cal.eventAllDayMulti',{startDate:displayDate(localRange(details).startDate,locale),endDate:displayDate(localRange(details).endDate,locale)})):t('cal.eventTimedRange',{startDate:displayDate(localRange(details).startDate,locale),startTime:displayTime(localRange(details).startTime??'',locale),endDate:displayDate(localRange(details).endDate,locale),endTime:displayTime(localRange(details).endTime??'',locale)})}<br/>{t('cal.originalZone',{zone:details.timeZone})}</p>{details.reminderOffsetMinutes!==null&&<p>{t('cal.reminder')}: {reminderLabel(details.reminderOffsetMinutes)}</p>}<div className="button-row"><button className="soft-button" onClick={()=>{setDraft(draftFor(details.startDate,details));setDetails(null);}}><Pencil size={14}/> {t('cal.edit')}</button><button className="soft-button" onClick={()=>{if(window.confirm(t('cal.deleteConfirm'))){void remove(details.id);setDetails(null);}}}><Trash2 size={14}/> {t('cal.delete')}</button></div></div>}
      {selectedDeadlines.map(({progress,challenge})=><article className="calendar-detail-row" key={progress.challengeId}><strong>{challenge?.title??t('cal.challengeUnavailable')}</strong><small>{t('cal.challengeDeadline')}</small>{challenge&&openChallenge&&<button id={'calendar-challenge-'+progress.challengeId} className="text-link" aria-label={t('cal.openChallenge',{name:challenge.title})} onClick={()=>openChallenge(progress.challengeId)}>{t('cal.openChallenge',{name:challenge.title})}</button>}</article>)}
    </div>
    <dialog className="rose-dialog" ref={dialog} onClose={()=>setDraft(null)} aria-labelledby="calendar-dialog-title">{draft&&<form onSubmit={e=>void submit(e)}>
      <h2 id="calendar-dialog-title">{t(data.events.some(event=>event.id===draft.id)?'cal.editEvent':'cal.newEvent')}</h2>
      <label>{t('cal.titleField')}<input autoFocus required maxLength={200} value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
      <label>{t('cal.description')}<textarea rows={3} value={draft.description} onChange={e=>patch({description:e.target.value})}/></label>
      <label className="check-row">{t('cal.allDayField')}<input type="checkbox" checked={draft.allDay} onChange={e=>patch({allDay:e.target.checked})}/></label>
      <div className="form-grid">
        <label>{t('cal.startDate')}<input type="date" required value={draft.startDate} onChange={e=>patch({startDate:e.target.value})}/></label>
        {!draft.allDay&&<label>{t('cal.startTime')}<input type="time" required value={draft.startTime||''} onChange={e=>patch({startTime:e.target.value})}/></label>}
        <label>{t('cal.endDate')}<input type="date" required value={draft.endDate} onChange={e=>patch({endDate:e.target.value})}/></label>
        {!draft.allDay&&<label>{t('cal.endTime')}<input type="time" required value={draft.endTime||''} onChange={e=>patch({endTime:e.target.value})}/></label>}
      </div>
      <label>{t('cal.reminder')}<select value={draft.reminderOffsetMinutes??''} onChange={e=>patch({reminderOffsetMinutes:e.target.value===''?null:Number(e.target.value)})}><option value="">{t('cal.noReminder')}</option><option value="0">{t('cal.atStart')}</option><option value="5">{t('cal.fiveBefore')}</option><option value="15">{t('cal.fifteenBefore')}</option><option value="60">{t('cal.hourBefore')}</option><option value="1440">{t('cal.dayBefore')}</option></select></label>
      <p className="time-zone-note">{t('cal.timeZoneHelp',{zone:Intl.DateTimeFormat().resolvedOptions().timeZone})}</p>
      {formError&&<p role="alert" className="form-error">{t(formError)}</p>}
      <div className="dialog-actions"><button type="button" className="soft-button" onClick={()=>setDraft(null)}>{t('common.cancel')}</button><button className="primary-button" type="submit">{t('cal.saveEvent')}</button></div>
    </form>}</dialog>
  </div>;
}

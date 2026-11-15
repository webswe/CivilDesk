import { localRange, type AgendaItem } from './agenda';
import type { WorkspaceData } from '../services/workspace';
import type { ProjectsData } from '../services/projects';
import type { ChallengeData } from '../services/challenges';
import type { AcademicData } from '../services/academic';
import { courseworkItems, itemFor } from './academic';

export type CommitmentTarget =
  | { kind: 'challenge'; id: string }
  | { kind: 'projectTask' | 'milestone'; id: string; projectId: string }
  | { kind: 'coursework' | 'task' | 'event'; id: string; date?: string };

export function commitmentTarget(item: Pick<AgendaItem, 'kind' | 'recordId'> & Partial<Pick<AgendaItem,'date'>>, workspace: WorkspaceData, projects: ProjectsData, challenges: ChallengeData, academic: AcademicData): CommitmentTarget | null {
  switch (item.kind) {
    case 'challenge':
      return challenges.challenges.some(c => c.id === item.recordId) || challenges.versions.some(c => c.id === item.recordId)
        ? { kind: 'challenge', id: item.recordId } : null;
    case 'milestone': {
      const milestone = projects.milestones.find(m => m.id === item.recordId);
      return milestone && projects.projects.some(p => p.id === milestone.projectId)
        ? { kind: 'milestone', id: milestone.id, projectId: milestone.projectId } : null;
    }
    case 'event': {
      const event = workspace.events.find(e => e.id === item.recordId);
      if (!event) return null;
      const range = localRange(event);
      const date = item.date && item.date >= range.startDate && item.date <= range.endDate ? item.date : range.startDate;
      return { kind: 'event', id: event.id, date };
    }
    case 'task': {
      const task = workspace.tasks.find(t => t.id === item.recordId);
      if (!task) return null;
      if (task.projectId && projects.projects.some(p => p.id === task.projectId)) return { kind: 'projectTask', id: task.id, projectId: task.projectId };
      if (itemFor(courseworkItems(workspace.tasks, academic), task.id)) return { kind: 'coursework', id: task.id };
      return { kind: 'task', id: task.id };
    }
  }
}

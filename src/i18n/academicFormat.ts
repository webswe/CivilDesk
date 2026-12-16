import type { CourseworkItem } from '../domain/academic';
import type { TranslationKey } from './catalog';

type T = (key: TranslationKey, values?: Record<string, string | number>) => string;

export function academicContext(item: CourseworkItem | undefined, t: T): string {
  if (!item) return '';
  const kind = item.link.workType === 'general' ? '' : t(({ assignment: 'school.assignment', quiz: 'school.quiz', exam: 'school.exam' } as const)[item.link.workType]) + ' · ';
  return kind + item.course.code;
}

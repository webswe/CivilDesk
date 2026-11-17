export const errorEn = {
  'error.generic': 'The operation could not be completed.',
  'error.goal.notFound': 'This goal no longer exists.',
  'error.progress.invalidAmount': 'Progress must be a positive whole number, up to {max}.',
  'error.event.invalidDates': 'Choose valid event dates, with the end on or after the start.',
  'error.event.invalidTimes': 'Choose valid start and end times.',
  'error.event.invalidInstants': 'The event time range is invalid.',
  'error.event.endBeforeStart': 'The event must end after it starts.',
  'error.event.notFound': 'This calendar event no longer exists.',
  'error.study.invalidCoursework': 'Choose coursework that belongs to this course.',
} as const;

export const errorFr: Record<keyof typeof errorEn, string> = {
  'error.generic': 'L’opération n’a pas pu être effectuée.',
  'error.goal.notFound': 'Cet objectif n’existe plus.',
  'error.progress.invalidAmount': 'La progression doit être un nombre entier positif, jusqu’à {max}.',
  'error.event.invalidDates': 'Choisissez des dates valides, avec une fin au plus tôt à la date de début.',
  'error.event.invalidTimes': 'Choisissez des heures de début et de fin valides.',
  'error.event.invalidInstants': 'La plage horaire de l’événement est invalide.',
  'error.event.endBeforeStart': 'L’événement doit se terminer après son début.',
  'error.event.notFound': 'Cet événement du calendrier n’existe plus.',
  'error.study.invalidCoursework': 'Choisissez un travail scolaire associé à ce cours.',
};

# CivilDesk French localization coverage

Audit of application-owned UI at `fe2ccc8`, updated through Slice 2A. A catalog key is counted only when rendered controls, messages, and accessible names use it. `src/**/*.tsx`, domain display helpers, and Rust command errors were inspected. Coverage remains **partial**.

| Surface | At Phase B | Current state | Remaining application-owned text |
| --- | --- | --- | --- |
| Shell, navigation, breadcrumbs, English escape | Fully translated | Fully translated | None identified in keyed shell controls. |
| Onboarding | Fully translated | Fully translated | None identified in onboarding form. |
| Core language/profile/Pip settings | Partially translated | Partially translated | Embedded integration settings and native error text. |
| My Day | Partially translated | Partially translated | Agenda-derived event notes and operation errors. Built-in task areas, coursework context, study time ranges, and habit streak summaries use the selected language. |
| Daily objectives linked to goals | Partially translated | Partially translated | Native operation errors. Link controls, statuses, descriptions, and accessible names are now translated. |
| Daily priorities | Not translated | Partially translated | Native and preview-service operation errors. Planning controls, help, dates, headings, and accessible names are translated. |
| Today habits and routines summary | Not translated | Partially translated | Operation errors. Status text, controls, and progress labels use the selected language. |
| Goals | Not translated | Partially translated | Forms, types, targets, progress/history, actions, status, accessible names, dates and numbers are translated. Uncoded native and preview-service errors can still appear in English. |
| Habits | Not translated | Partially translated | Forms, schedules, weekdays, check-in/undo, streaks, adherence, status and accessible names are translated. Uncoded native and preview-service errors remain. |
| Routines | Not translated | Partially translated | Forms, step controls, schedule, execution/history, progress, status and accessible names are translated. Uncoded native and preview-service errors remain. |
| Weekly Review | Not translated | Fully translated | Navigation, all sections, dynamic singular/plural summaries, dates, empty states and accessible names are translated. User-authored titles remain unchanged. |
| Recurring responsibilities | Not translated | Partially translated | Rule forms, reminder choices, frequency and schedule descriptions, dates/times, skip/restore, pause/end, confirmations, statuses, and accessible names use French. Uncoded operation errors remain English. |
| Tasks and shared task editing | Not translated | Partially translated | Task list, filters, search, sort, form, reminders, subtasks, due dates/times, empty states, confirmation, and accessible names use French. Stored built-in category values stay English; display labels are translated. Uncoded save/delete/completion errors remain English. |
| Focus Sessions | Not translated | Partially translated | Timer controls and status, session settings, task association, break text, history, dates, durations, and confirmation use French. Uncoded native and preview-service failures remain English. |
| Reminders and Notifications | Not translated | Not translated | All page content, status messages, and native errors. |
| School overview, semesters, courses and coursework | Not translated | Partially translated | School tabs, course navigation, forms, filters, deadlines, progress, dialogs and accessible labels use French. Uncoded native and preview operation errors remain English. Browser-owned validation prompts follow the WebView locale. |
| Study planning, goals and history | Not translated | Partially translated | Study-block planning, editing, cancellation and restoration, weekly goals, progress, dates, durations, histories and accessible text use French. Focus completion remains in the existing Focus service. Uncoded native and preview operation errors remain English. |
| Embedded Classes and Assignment Calendar | Not translated | Partially translated | CivilDesk-authored controls, labels, dates, status text, empty states and accessibility text use French. Synthetic Brightspace course, grade, announcement and assignment content is intentionally unchanged. Uncoded native warnings and service errors can remain English. The separate full Calendar page remains untranslated. |
| Full Calendar page | Not translated | Not translated | Event forms, grid, details, dates, controls, errors and accessibility text belong to a later slice. |
| Engineering Projects, Challenges, challenge detail, Portfolio Studio | Not translated | Not translated | Main page content, forms, progress, tooltips, and errors. |
| Notes, Knowledge Map and Visual Map | Not translated | Not translated | Main content and accessible List Explorer controls. |
| Pip, Achievements, customization | Partially translated | Partially translated | Settings labels are keyed; feature pages remain English. |
| Notion, Brightspace, About and Updates, help and shared dialogs | Not translated | Partially translated | Personal `FormDialog` cancel and `WeekdayPicker` labels are translated; other shared dialogs and feature pages remain English. |
| Rust command errors | Not translated | Not translated | Task, Focus, and Personal commands return English free-text errors without stable identifiers. A future cross-cutting error-code contract is required; no English-message parsing was added. |

## Display formatting

`src/i18n/format.ts` centralizes locale-aware date-only, time, number, percentage, and count presentation. Slices 1B, 1C and 2A use it for personal history, task and coursework due dates, Focus and Study history, recurrence dates, academic counts, and weekday names. `src/i18n/studyFormat.ts` formats Study durations and time ranges without changing the underlying minutes or scheduling rules. `src/domain/format.ts` accepts the effective locale for due dates and relative days. Other screens still use their former formatters or the host default. ISO storage and scheduling logic remain untouched.

## Intentionally unchanged

User-authored titles, descriptions, notes, custom categories and units; filenames and IDs; technical identifiers; software names such as Notion and Brightspace; and third-party content keep their original text. Route IDs and SQLite date/timestamp formats are stable and must not be translated.

## Source-audit follow-up

The initial Phase B inventory missed `src/personal/GoalObjectives.tsx`, `src/personal/DailyPriorities.tsx`, the compact `TodayHabits` view, `src/personal/shared.tsx`, `src/domain/format.ts`, `src/domain/areas.ts`, and the UI assembled in `src/ProductivityPages.tsx`. Slice 2A also audited `SchoolPage`, `StudyPanel`, `ClassesWorkspace`, `ClassInformation`, `AssignmentCalendar`, and academic labels in `MyDay` and Focus. Next slices should cover the other feature pages and a separate native error-code contract. Reconcile every text node and accessible label before declaring the whole application complete.

## Verification limit

Slices 1B and 1C use synthetic preview records in frontend tests. Slice 1C checks in-place locale switching without replacing a Focus session, task filter, search text, or open edit draft; task completion/reopening, recurrence skip/restore, and unchanged user titles. Switching via Settings navigates away from an open form and therefore does not preserve its draft; in-place switching within a mounted page does. Native Focus rewards cannot be exercised in the browser preview; native idempotency remains in the unchanged Rust service. Isolated desktop smoke testing was deferred.

Slice 2A uses synthetic local semesters, courses, coursework and Study blocks. Tests exercise an open Study draft, selected course and coursework filter across an in-place locale switch, duplicate user-authored titles, completion/reopening, cancellation/restoration, and unchanged stored IDs and records. Switching through Settings still navigates away and discards an open form. Isolated desktop testing was deferred; no real user database or Brightspace account was accessed.

The native `academic.rs` and `study.rs` commands and their browser preview services return uncoded English errors, including "Semester no longer exists", "This semester already has a course with that code", "Choose coursework that belongs to this course", "Study block no longer exists", and "A study block that was already studied cannot be cancelled". `ClassesWorkspace`, `ClassInformation`, and `AssignmentCalendar` also display external or native service warnings verbatim. No arbitrary-English-message parser was introduced. Stable UI-owned sample refresh failures and the local semester date-order validation are translated. These native and preview errors remain outstanding for the separate error-code milestone.

The native `productivity.rs` task and Focus commands return free-text failures such as "Task no longer exists", "Finish or stop the current focus session first", and "Focus time has not finished; no completion was recorded". `personal.rs` recurrence commands similarly return text such as "Choose at least one weekday", "An ended recurrence cannot be restarted; create a new one", and "A completed occurrence cannot be skipped; reopen it first". Preview services use similar free-text errors. Existing stable error codes are absent, so these remain English. Browser-owned `required`, date, number, and time validation prompts follow the WebView locale and are not controlled by the catalog; common recurrence validation now has explicit French text before service calls.

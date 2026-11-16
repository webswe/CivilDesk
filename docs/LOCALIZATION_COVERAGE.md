# CivilDesk French localization coverage

Audit of application-owned UI at `fe2ccc8`, updated through Slice 1B. A catalog key is counted only when rendered controls, messages, and accessible names use it. `src/**/*.tsx`, domain display helpers, and Rust command errors were inspected. Coverage remains **partial**.

| Surface | At Phase B | Current state | Remaining application-owned text |
| --- | --- | --- | --- |
| Shell, navigation, breadcrumbs, English escape | Fully translated | Fully translated | None identified in keyed shell controls. |
| Onboarding | Fully translated | Fully translated | None identified in onboarding form. |
| Core language/profile/Pip settings | Partially translated | Partially translated | Embedded integration settings and native error text. |
| My Day | Partially translated | Partially translated | Agenda-derived notes, area names, study time-range text, and operation errors. Habit streak summaries now use the selected language. |
| Daily objectives linked to goals | Partially translated | Partially translated | Native operation errors. Link controls, statuses, descriptions, and accessible names are now translated. |
| Daily priorities | Not translated | Partially translated | Native operation errors. Planning controls, help, dates, and accessible names are now translated. |
| Today habits and routines summary | Not translated | Partially translated | Operation errors. Status text, controls, and progress labels use the selected language. |
| Goals | Not translated | Partially translated | Forms, types, targets, progress/history, actions, status, accessible names, dates and numbers are translated. Uncoded native and preview-service errors can still appear in English. |
| Habits | Not translated | Partially translated | Forms, schedules, weekdays, check-in/undo, streaks, adherence, status and accessible names are translated. Uncoded native and preview-service errors remain. |
| Routines | Not translated | Partially translated | Forms, step controls, schedule, execution/history, progress, status and accessible names are translated. Uncoded native and preview-service errors remain. |
| Weekly Review | Not translated | Fully translated | Navigation, all sections, dynamic singular/plural summaries, dates, empty states and accessible names are translated. User-authored titles remain unchanged. |
| Recurring tasks | Not translated | Not translated | Full rule forms, confirmations, statuses and accessible names. Tracked for Slice 1C. |
| Tasks and Focus | Not translated | Not translated | Task form, list, filters, confirmations, timer and recent-session text. |
| Reminders and Notifications | Not translated | Not translated | All page content, status messages, and native errors. |
| School, coursework, study planning, Calendar | Not translated | Not translated | Forms, cards, calendar controls, dates, error and empty states. |
| Engineering Projects, Challenges, challenge detail, Portfolio Studio | Not translated | Not translated | Main page content, forms, progress, tooltips, and errors. |
| Notes, Knowledge Map and Visual Map | Not translated | Not translated | Main content and accessible List Explorer controls. |
| Pip, Achievements, customization | Partially translated | Partially translated | Settings labels are keyed; feature pages remain English. |
| Notion, Brightspace, About and Updates, help and shared dialogs | Not translated | Partially translated | Personal `FormDialog` cancel and `WeekdayPicker` labels are translated; other shared dialogs and feature pages remain English. |
| Rust command errors | Not translated | Not translated | Personal commands return English free-text errors, without stable identifiers. `runAcademic` displays them verbatim. A future cross-cutting error-code contract is required; no English-message parsing was added. |

## Display formatting

`src/i18n/format.ts` centralizes locale-aware date-only, time, number, percentage, and count presentation. Slice 1B makes personal history dates, clock times, measured totals and weekday names follow the effective locale. `src/domain/format.ts` accepts the effective locale for due dates and relative days. Other screens still use their former formatters or the host default. Date storage and scheduling logic remain untouched.

## Intentionally unchanged

User-authored titles, descriptions, notes, custom categories and units; filenames and IDs; technical identifiers; software names such as Notion and Brightspace; and third-party content keep their original text. Route IDs and SQLite date/timestamp formats are stable and must not be translated.

## Source-audit follow-up

The initial Phase B inventory missed `src/personal/GoalObjectives.tsx`, `src/personal/DailyPriorities.tsx`, the compact `TodayHabits` view, `src/personal/shared.tsx`, `src/domain/format.ts`, `src/domain/areas.ts`, and the UI assembled in `src/ProductivityPages.tsx`. These are tracked above. Slice 1C should cover Tasks, Focus and recurring responsibilities, followed by the other feature pages and a native error-code contract. Reconcile every text node and accessible label before declaring the whole Personal workspace complete.

## Verification limit

Slice 1B uses synthetic preview records in frontend tests. The tests cover in-place locale switching with an existing mounted Personal page, drafts, a selected week, check-in undo, routine completion, progress history, and unchanged user titles. Switching via Settings navigates away from an open form and therefore does not preserve its draft; in-place switching from a globally available control does. Isolated desktop smoke testing was deferred. Native error text remains an explicit coverage gap.

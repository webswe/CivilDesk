# CivilDesk French localization coverage

Audit of application-owned UI at `fe2ccc8`, updated for this branch. A catalog key is counted only when rendered controls, messages, and accessible names use it. `src/**/*.tsx`, domain display helpers, and Rust command errors were inspected. Coverage remains **partial**.

| Surface | At Phase B | Current state | Remaining application-owned text |
| --- | --- | --- | --- |
| Shell, navigation, breadcrumbs, English escape | Fully translated | Fully translated | None identified in keyed shell controls. |
| Onboarding | Fully translated | Fully translated | None identified in onboarding form. |
| Core language/profile/Pip settings | Partially translated | Partially translated | Embedded integration settings and native error text. |
| My Day | Partially translated | Partially translated | Agenda-derived notes, area names, study time-range text, habit streak summaries, and operation errors. Main panels, actions, dates, counts, and accessible labels are translated here. |
| Daily objectives linked to goals | Partially translated | Partially translated | Native operation errors. Link controls, statuses, descriptions, and accessible names are now translated. |
| Daily priorities | Not translated | Partially translated | Native operation errors. Planning controls, help, dates, and accessible names are now translated. |
| Today habits and routines summary | Not translated | Partially translated | `habitLine` status text and operation errors. Controls and progress labels are translated. |
| Goals, Habits, Routines, recurring tasks, Weekly Review | Not translated | Not translated | Full forms, lists, history, confirmations, validations, status text, accessibility names, and number/date output. |
| Tasks and Focus | Not translated | Not translated | Task form, list, filters, confirmations, timer and recent-session text. |
| Reminders and Notifications | Not translated | Not translated | All page content, status messages, and native errors. |
| School, coursework, study planning, Calendar | Not translated | Not translated | Forms, cards, calendar controls, dates, error and empty states. |
| Engineering Projects, Challenges, challenge detail, Portfolio Studio | Not translated | Not translated | Main page content, forms, progress, tooltips, and errors. |
| Notes, Knowledge Map and Visual Map | Not translated | Not translated | Main content and accessible List Explorer controls. |
| Pip, Achievements, customization | Partially translated | Partially translated | Settings labels are keyed; feature pages remain English. |
| Notion, Brightspace, About and Updates, help and shared dialogs | Not translated | Not translated | Feature settings and pages, shared `FormDialog` cancel, generic failures. |
| Rust command errors | Not translated | Not translated | Native messages are surfaced verbatim; stable error codes and display mapping are required. |

## Display formatting

`src/i18n/format.ts` now centralizes locale-aware date-only, time, number, percentage, and count presentation. `src/domain/format.ts` accepts the effective locale for due dates and relative days. My Day and priorities pass the effective locale. Other screens still use their former formatters or the host default. Date storage and scheduling logic remain untouched.

## Intentionally unchanged

User-authored titles, descriptions, notes, custom categories and units; filenames and IDs; technical identifiers; software names such as Notion and Brightspace; and third-party content keep their original text. Route IDs and SQLite date/timestamp formats are stable and must not be translated.

## Source-audit follow-up

The initial Phase B inventory missed `src/personal/GoalObjectives.tsx`, `src/personal/DailyPriorities.tsx`, the compact `TodayHabits` view, `src/personal/shared.tsx`, `src/domain/format.ts`, `src/domain/areas.ts`, and the UI assembled in `src/ProductivityPages.tsx`. These are tracked above. The largest remaining work starts with Goals/Habits/Routines/recurrences, Tasks/Focus, then the feature pages and native errors. Reconcile every text node and accessible label before declaring a surface complete.

# CivilDesk French coverage (Phase B foundation)

French mode is **partial**. The catalog has paired English and French values for every key it currently contains; this does not mean every app-owned string is keyed. The interface intentionally keeps user-authored content and external content unchanged. No runtime translation service or DOM replacement is used.

## Keyed and translated

- Main and utility navigation labels, navigation groups, breadcrumbs, sidebar controls, saving indicator, account storage label, and the always-visible English escape button.
- Onboarding copy, form labels, options, and accessibility labels.
- Settings page headings and built-in profile, companion, and language controls. The language controls include the current effective language, surprise-day frequency, and current-day English override.
- My Day greeting, displayed date, new task, next-up and start-focus labels; the linked Personal objectives section including its action labels and accessibility names.

## Still English in French mode

- Remaining My Day agenda, study, priority, progress, and empty-state text.
- Personal Goals, Habits, Routines, recurring tasks, daily priorities, and Weekly Review details, forms, errors, and tooltips outside the linked objectives section.
- Tasks, Focus, Calendar, School and study views, Engineering Projects, Weekly Challenges, Portfolio Studio, Notes, Knowledge Map, Pip, Achievements, Customization, Notifications, and Reminders content.
- Notion and Brightspace settings/workspace content, About page content, most application error messages, confirmation dialogs, and native command error messages.
- Dates and numbers on the remaining unkeyed screens still use their existing formatters. My Day's header date uses the selected locale.

The next localization milestone should extract and review each remaining screen's app-owned text, add French display formatters for dates and numbers, and add end-to-end coverage before describing French support as complete. Translation keys should stay separate from stored record values and stable route IDs.

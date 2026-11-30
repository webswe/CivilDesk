# Isolated Windows desktop test profile

The production Tauri identifier remains `com.webswe.civildesk`. The dedicated test overlay, `src-tauri/tauri.desktop-test.conf.json`, sets `com.webswe.civildesk.desktoptest`, a visibly labeled window, and the separate `civildesk-desktop-test.exe` binary. It disables bundling and updater artifacts. Never use the production config or a production binary for synthetic desktop tests.

## Storage and startup gate

`scripts/desktop-test-profile.mjs preflight` checks the Windows roaming and local known folders, config identifiers, explicit directory overrides, and absence of the test profile. It refuses to replace any existing profile. `prepare` creates a new schema-v14 database using the application's 14 migration scripts, inserts only deterministic synthetic records, and writes a marker. `verify` checks canonical paths, the marker, schema, SQLite integrity, foreign keys, and absence of Notion/Brightspace connection state. It never resets the profile.

The resulting paths are `%APPDATA%\com.webswe.civildesk.desktoptest\civildesk.sqlite3` and `%LOCALAPPDATA%\com.webswe.civildesk.desktoptest` for the WebView2 user-data profile. Cache and logs resolve under the latter profile's `cache` and `logs` directories. Tauri's runtime path resolver, rather than an assumed identifier mapping, supplies the effective paths to `desktop_test::verify`. That guard runs before `Database::open` or WebView creation, checks the effective identifier and all four resolved directories against Windows known folders, rejects redirected existing paths, and requires the marker and database. The SQLite path must remain inside the isolated data directory. The profile can be discarded independently of production, but the scripts intentionally provide no delete command.

The `desktop-test` Rust feature disables Notion's credential store and network client. Brightspace accepts only the desktop-test identity in that build and has no course execution mode. The test profile has no tokens or integration state. The app has no updater or OS notification plugin; this test build creates no installer. The production identity, configuration, credential store and database code remain unchanged. The test feature cannot be combined with the existing `notion-mock` feature.

## Checked launch

Use the integrated Cargo wrapper only. It fixes `CARGO_TARGET_DIR` at `E:/build/cargo-target/civildesk`; confirm E: space and no build lock before compiling. Build with:

```powershell
npm run tauri -- build --debug --no-bundle --config src-tauri/tauri.desktop-test.conf.json --features desktop-test
```

The existing WebView2 driver setup script verifies the Microsoft Authenticode signature and exact WebView2/driver version before copying the driver to a unique disposable temp directory. Set `CIVILDESK_E2E_DRIVER_PATH` to that verified copy, then run `node scripts/run-desktop-test.mjs --preflight`. The checked launcher verifies the profile, E: target, dedicated binary, source freshness and driver location before starting `tauri-driver`; it does not reset any profile. `node scripts/run-desktop-test.mjs` runs the dedicated WebdriverIO spec. The config waits for the app process to exit before reading SQLite again. No real user database or credentials are needed.

## First acceptance boundary

The WebView2 smoke suite verifies the isolated synthetic goal, habit, routine, course, note and concept records; manual French selection; document `lang`; restart persistence of French; English-for-today override and return to French; no Personal record mutation from language changes; and visible synthetic records across Personal, Calendar, School, Notes and Knowledge. It switches Calendar Month/Week/Day views, opens the synthetic Engineering milestone and Portfolio workspace, checks in and undoes a Habit, completes and reopens the synthetic task without duplicate XP, completes one Routine run and confirms restart persistence, and creates/edits/restarts/deletes a disposable Calendar event. It navigates the synthetic manual Knowledge connection without changing IDs. A missing-goal progress request rejects across the live Tauri bridge with `{code: 'goal.not_found'}` and leaves entries unchanged. A second synthetic Calendar failure displays its coded error in French, retranslates to English, and returns to French while visible; its record remains absent. The suite also enables a two-day surprise schedule and confirms the enabled flag, frequency and seed survive a restart, then restores manual French. An unsaved Portfolio draft survives an in-place French-to-English switch, remains unsaved when opening Preview, and is never exported. The UI fix adds a return-to-French action when manual French is still selected during an English override. The existing language-selection algorithm and record semantics are unchanged.

Normal-width (1280×820) and narrow-width (820×740) synthetic French Calendar screenshots are saved under ignored `e2e/results/desktop-test/`. The month controls remain visible and readable; event chips truncate within small day cells at both widths. No broad keyboard or dialog-focus audit was performed.

This is a representative desktop boundary, not full French acceptance. Actual surprise-day activation and next-week rollover, a Goal objective, detailed Study and coursework interactions, an Engineering challenge detail, export output inspection, and comprehensive restart persistence across every record family remain to be exercised. The Portfolio test does not export, and the structured-error test does not directly count backend calls on language change; existing frontend tests cover no-resubmission behavior. Bundled challenge content and Portfolio export templates remain English. Browser-owned prompts can follow the host WebView language.

## Phase 2 desktop acceptance (2026-11-30)

The Phase 2 worktree is based on exact Phase 1 commit `8e18b74adc9d2dd85ab93a39c39cd7e3004cc80d`. The original worktree was clean. The same test identity, runtime preflight, schema-v14 profile, E: Cargo target, WebView2 driver verification and `run-desktop-test.mjs` launcher were reused. The setup script now loads the Windows PowerShell ZIP assembly before extracting the signed Microsoft driver. WebView2 and Edge WebDriver were both `158.0.4370.45`; Authenticode identified Microsoft Corporation. The guarded rebuild produced only `civildesk-desktop-test.exe`. Each launch passed `--preflight` before opening the application. No production identity was launched.

Run after the application exits:

```powershell
node scripts/desktop-test-profile.mjs verify
node scripts/inspect-desktop-test-snapshot.mjs
```

The second command is read-only, requires the verified synthetic marker and effective storage paths, and asserts schema/integrity via `verify()`. It checks stable IDs, one task reward, no numeric goal entries from linked actions, no recurring-task initialization, unique Routine dates, the saved Study block, bundled challenge count and progress, selected Portfolio content, notes, concepts, the manual Knowledge pair, and absence of Notion connection state. It never opens a production database. Run it only after the desktop process exits. The profile now contains one synthetic image and disposable exports under its own `exports` directory; the scripts do not reset or delete them.

The desktop suite passed **21/21** checks: the original 15 and six Phase 2 checks. The new checks directly observed a created Goal with one task and one habit link, their My Day activity, completion/check-in, undo, unchanged numeric Goal entries and restart persistence; a French Study block saved, cancelled, restored and reopened by stable ID after restart; a bundled challenge's Guided and Professional Brief controls, checklist index 0, linked synthetic project, English brief text alongside French controls and saved progress after restart; actual surprise-day activation for deterministic one-day and two-day seeds on the current local date, disabled and non-selected behavior, English-for-today override, return to French and stable selection after restart; explicit Portfolio export after preview into a fresh folder inside the disposable profile; and Calendar modal focus containment, Tab/Shift+Tab, Escape and focus restoration at 1280×820 and 820×740. The exported `index.html` retained `lang="en"`, escaped authored HTML, referenced `assets/image-01.png` relatively, and excluded the synthetic note, unrelated Goal and local source path. The copied image bytes matched the selected synthetic source. Preview left its destination empty until the Export button was used. No external publishing occurred.

The Study dialog is modal and intercepts a click on the global language control while open. Switching English/French through the current UI with that Study draft still open is therefore **BLOCKED by the modal interaction**; the saved Study workflow passed. A language switch in the nonmodal Portfolio editor passed in Phase 1. No test clock seam was added: local-date selection was observed in the desktop WebView, but Monday–Sunday rollover and DST boundary activation remain **NOT RUN** in the desktop app. The pure selection-function tests do not count as desktop rollover evidence.

Further **NOT RUN** desktop checks: two similar Course/Assignment titles and exact-record coursework navigation; starting and finishing a Focus session from Study; explicit manual Goal progress coexisting with linked activity; broad keyboard/focus coverage of all listed pages; a screen-reader audit; and a backend request counter for the already passing structured Calendar error. The existing Calendar error still retranslates without saved-record mutation, but its backend call count was not measured. One old surprise test had assumed English after restart even if the date was selected; its selector now follows the actual locale. The first expanded run also exposed a state-dependent Engineering navigation selector. Both test assumptions were corrected, and the final 21-check suite passed. No production algorithm, domain semantics, exporter template, identity, integrations or updater changed.

| Requested acceptance check | Desktop evidence |
| --- | --- |
| Phase 1 regression, Goal links, Study save/cancel/restore, Challenge detail, Portfolio export, selected-day surprise activation, Calendar modal focus | **PASS** — 21/21 running WebView2 cases |
| Schema v14, integrity, foreign keys, stable IDs, duplicate/reward/recurrence checks and representative saved records | **PASS** — read-only snapshot after application exit |
| Language switch with an open Study modal | **BLOCKED** — modal intercepts the global language control; no test-only bypass |
| Similar-title coursework and exact-record academic navigation; Study Focus completion; nonzero manual Goal entry alongside linked actions | **NOT RUN** |
| Week rollover and DST-boundary activation in the desktop app | **NOT RUN** — no desktop-only clock seam added |
| Full keyboard audit of all listed pages and automated screen-reader audit | **NOT RUN** |
| Native bridge call count for the open localized error | **NOT RUN** — no safe existing counter |

The counts above are for completed executable desktop cases; the table also names requested scenarios that remain blocked or unattempted. No final FAIL remains after correcting the two brittle test selectors. This is a clean partial acceptance boundary, not full French desktop acceptance.

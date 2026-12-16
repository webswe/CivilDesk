# Historical engineering challenge provenance audit

Audited 2026-11-30 from the locally available repository at `5060b1de8369515a231467429750858d3692db31`. This inventory covers tracked source and all locally available Git refs. It does not claim to cover unfetched remote history, private databases, or external archives. No production database or user record was opened.

## How a content version is established

`src-tauri/src/challenge_library.json` is the bundled English source. Each entry has a stable `id` and explicit numeric `version`. At startup, `challenges.rs` inserts its serialized JSON into `challenge_versions(challenge_id, version, content_json)` with `INSERT OR IGNORE`; the primary key retains an earlier row when a later version is added. The active library view selects the highest stored version. `challenge_progress` and `weekly_challenges` refer to a specific `(challenge_id, content_version)`, and `challenge_checks` stores checklist indexes against that pair. A progress reference proves which version a record uses, but its own fields do not supply the English source text. A historical source would be an actual `content_json` snapshot with a verifiable ID and version.

The Phase 1 French layer looks up translations by exact `ID@version`. It also requires an English source matching the bundled version before displaying French; absent or mismatched mappings show the entire stored English source with a French notice. This is presentation only. Project links, evidence references, authored notes, assignments, timestamps, and Portfolio drafts are separate saved data.

## Search performed and candidate classification

- `git log --all --full-history -- src-tauri/src/challenge_library.json` found one introduction, commit `f8ff48c32f9db959434bea2e66068053b4781515` (Phase 3B). Its library blob `c090d3a62f18193538a629ff28d3bdc87e53dc62` is identical at the audited commit. No other locally reachable revision of that file was found. A Git revision alone would not establish a new content version in any case.
- Read the current library, the nine `@1` French entries, the Rust model and seed/read/action queries, SQLite schema, challenge and Portfolio presentation, Phase 3B implementation notes, versioning tests, migration script, desktop fixture, and localization and desktop acceptance documents. Searched tracked source, tests, scripts, and docs for additional explicit versioned challenge content. No genuine source version other than `@1` was located.
- `scripts/verify_challenge_migration.py` creates `acad-drafting@2` by copying v1 and changing its title to “Revised educational brief” inside a disposable in-memory SQLite test. It demonstrates row preservation, not a published or authoritative version 2. **Synthetic; excluded.**
- `e2e/lib/historical-challenge-fixture.mjs` inserts `revit-docs@0` with expressly synthetic English text into the isolated desktop-test profile to exercise fallback and progress preservation. **Synthetic; excluded.**
- Other frontend historical-version fixtures construct altered challenge objects for tests. They are not separately sourced educational versions. The Phase 3B design says later versions *can* be added; it does not identify one that was added.

Classification rules: **VERIFIED** requires exact identity, version, complete English content, and authoritative provenance. **UNVERIFIED** means plausible historical evidence lacks one of those elements. **NOT FOUND** means this search located no genuine historical candidate. Synthetic fixtures are identified separately, never promoted to historical candidates.

## Nine-challenge inventory

| Challenge ID | Current source | Current French mapping | Earlier authoritative version | Historical English source and version | French translation decision | Provenance note |
| --- | --- | --- | --- | --- | --- | --- |
| `acad-drafting` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | In-memory `@2` migration test is synthetic. |
| `acad-site-plan` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `acad-layout` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `c3d-survey` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `c3d-alignment` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `c3d-roadway` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `revit-bim` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `revit-foundation` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | No earlier source in inspected refs or artifacts. |
| `revit-docs` | `@1` verified | `@1` complete | **NOT FOUND** | None located | No historical mapping | Desktop-test `@0` source is synthetic. |

All nine verified `@1` English sources and all nine exact `@1` French keys remain unchanged. The audit found **zero VERIFIED** and **zero UNVERIFIED genuine historical candidates**; the two explicit non-v1 examples are synthetic. No historical French translation is justified from the inspected evidence. No terminology review for an absent source can be performed. Independent professional review of the existing v1 French engineering terminology remains outstanding.

## Preserved behavior and next evidence needed

The existing `revit-docs@0` desktop regression remains a fallback test, not a claim that version 0 was released. Missing historical mappings continue to display their stored English content with the French notice. Locale changes do not save source records or change pinned versions, checklist indexes, progress, notes, evidence, assignments, linked projects, or timestamps. Portfolio review may present a matched French suggestion, while applying it still copies the original authoritative English source under the existing behavior.

If a genuine earlier source is later supplied, record its origin, exact `id`, numeric `version`, complete English JSON, and evidence that the version was distributed or otherwise authoritative. Review its fields against that exact source before adding a French `ID@version` entry. A progress row, screenshot, Git commit ordinal, or synthetic fixture alone is insufficient.

## Validation of this documentation-only outcome

No application, translation, test, Rust, schema, or desktop-automation code changed. TypeScript, ESLint, the production frontend build, and the full frontend suite passed (69 files, 467 tests). Focused challenge-content, localization-catalog, and Cargo-target safeguards passed (13 tests). E2E and desktop identity/isolation checks passed, and the guarded Cargo wrapper resolved the existing E: target. The verified synthetic desktop-test profile remained at schema v14; its read-only snapshot passed integrity and saved-state assertions, including the synthetic `revit-docs@0` source/progress. The existing 31/31 WebView2 acceptance result is from Phase 1 at this exact application-code baseline. The desktop app was not launched during this source-only audit, so those 31 checks are **not a new Phase 2 desktop run**. No Rust code changed or native compilation was needed.

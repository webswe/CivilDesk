# French immersion integration rehearsal

Local-only rehearsal begun 2026-11-30. This document describes the resolved merge of the French candidate into the divergent local safeguards history. It does not authorize a main-branch update, remote push, installer, release, or production migration.

## References and ancestry

| Reference | Verified SHA / relationship |
| --- | --- |
| Remote `main`, checked with read-only `git ls-remote` | `7d293bbc61dce674d796220e3241571a9f15aa6b` |
| Local `main`, unchanged | `6bf896ac8e3180d0dc515b6e91e94d189e9a7e2b` |
| French candidate; isolated worktree's starting HEAD and intended first merge parent | `3a294361467e26ffb80c55262c5e20a960e3b2e3` |
| Local/remote and local/candidate merge base | `818d69f9504ce0b190a2775593c08670d9b0ed06` |
| Separate release-readiness document commit, not a merge parent | `56f62b23c7d981c1c8b36650004fa141aa8facc1` |

The French candidate contains the verified remote-main commit and its ten remote-only commits. The six local-only main commits are retained by the intended two-parent merge, with the candidate first and local main second. All 41 existing worktrees were clean before the new `feat/french-immersion-integration-1` worktree was created. No existing branch or worktree was modified.

| Local-only commit | Behavior and files | Integration treatment / evidence |
| --- | --- | --- |
| `5d66a491ed756c08113e42172141a6e5fd673446` | Frozen D2L-CLI package trust foundation in `brightspace.rs`, new `brightspace_package.rs`, `lib.rs`, documentation | Keep independent manifest digest and approved location checks; no approval is compiled in (`APPROVED_FROZEN = None`). Rust package tests exercise tampering and rejected launch. |
| `5dbe01ed5bb755c696d840018a5253b03022881f` | E2E Notion credentials in runner memory, with changes to credentials, Notion client/service, WDIO and E2E specs | Keep memory-backed mock and production Credential Manager separation. Existing mock isolation and Rust tests cover the boundary. |
| `7494501500acc2d56e590a4252b1aed8b3692972` | Fixed Brightspace capability/read commands and restricted CLI adapter/service/UI | Keep bounded synthetic reads and capability-only normal-build operation; retain French UI catalog presentation. |
| `2ce2f052a5d395cc1da117f50c25c19191c70e4c` | Approval requirement for frozen package and safe capability inspection | Preserve the compile-time approval requirement, path and fingerprint checks, and disabled controls when no package is approved. |
| `f0411ab1b8989f5b207182f2ab8f4b9499a446af` | Driver signature/version and E2E snapshot hardening | Patch-equivalent to candidate-ancestor `3354da26c78be3edeb7fa968d108aaa4ed7b67d6` (stable patch ID `fcfc7bf4ba71299be46d8591c0094aa41d4316e8`). Both commits remain in ancestry; the effective driver script appears once, retaining ZIP loading, Microsoft Authenticode, exact WebView2 version and isolated snapshot behavior. |
| `6bf896ac8e3180d0dc515b6e91e94d189e9a7e2b` | CRLF-safe E2E credential source guard | Keep the line-ending normalization and its regression test; the check accepts CRLF without relaxing the required feature gate. |

## Conflict resolution matrix

The no-commit merge reported nine conflicts. Git's stage-1/2/3 versions and the relevant commit changes were reviewed before resolution. Other main-only files merged automatically and remain in the index.

| Actual conflict path | Resolution and preserved guarantees |
| --- | --- |
| `e2e/scripts/setup-msedgedriver.ps1` | Retain the candidate's explicit ZIP assembly load and the common signed, exact-version driver verification. The patch-equivalent hardening is present once in file contents. |
| `scripts/check-e2e-config.mjs` | Retain the stronger assertion for ZIP loading plus Microsoft signature, exact version, verified driver path and manual E2E-only workflow. |
| `scripts/lib/notion-mock-guard.mjs` | Retain CRLF normalization and explanatory comment; source checks still require the feature-gated memory store, loopback endpoint and ignored manual credential test. |
| `src-tauri/src/brightspace.rs` | Use local-main's independently approved frozen-package capability contract and fixed synthetic reads. Add candidate desktop-test identity and deny its CLI execution before `Command::new`; keep production approval, hash/path and package-manifest checks. An inherited selector cannot authorize a standalone executable. |
| `src-tauri/src/lib.rs` | Register main's Brightspace policy/capability commands and package verifier alongside the candidate's French, structured-error, Portfolio and desktop-test commands. Preserve the compile-time prohibition on combining `desktop-test` and `notion-mock`. |
| `src-tauri/src/notion/mod.rs` | Retain candidate feature-gated disabled client and secret store in desktop-test; normal production still uses Credential Manager and HTTPS, and `notion-mock` still uses E2E memory. |
| `src-tauri/src/notion/secrets.rs` | Keep the desktop-test `DisabledSecretStore`; preserve the separate production Credential Manager and E2E memory implementations. |
| `src/BrightspaceSettings.tsx` | Combine local-main approval-policy gating and capability-only actions with candidate English/French catalog rendering. No approved package means Save and Inspect are disabled; the page does not claim credential or account verification. |
| `src/BrightspaceSettings.test.tsx` | Retain policy, privacy and capability tests, plus legacy status coverage. A French/English integration regression in `SettingsFrench.test.tsx` verifies disabled controls and draft preservation. |

The catalog now describes the actual capability-only contract in both languages. Application-owned `capabilities_verified` details are translated; unknown external inspection details remain unchanged. Tauri command names in the merged frontend service and native registry agree. The production Tauri identifier remains `com.webswe.civildesk`; the desktop overlay remains `com.webswe.civildesk.desktoptest` with separate binary, database, WebView2, settings, cache and logs. The desktop feature denies Brightspace launches and Notion credentials before native initialization can access real resources. The production path does not select that feature.

## Synthetic migration and rollback boundary

The integrated `persistence.rs` retains ordered, transactional migrations from v10 through v14. A focused synthetic v10 fixture includes coursework and its course, a Study block, Engineering project and journal, Portfolio case study, Goal, and version-1 Challenge progress. Migration is run twice to prove idempotence; the test then creates a linked Goal objective and checks preserved records and foreign keys. Existing tests cover clean initialization, v11/v12/v13 preservation and rejection of an unsupported future version. Migration failure returns an error; there is no automatic down migration. A v10 binary must not be used against a v14 database.

For a later production rollout, first create a verified, restorable pre-upgrade database snapshot with the application stopped; record the matching application build and schema version. If rollback is required after upgrade, stop the new application, restore that pre-upgrade snapshot, verify SQLite integrity and foreign keys, and use the matching compatible build. Do not point an older v10 build at the upgraded v14 file. No production database or backup was accessed or changed during this rehearsal.

## Fresh validation on the resolved tree

Results are entered only after each gate completes. The separate French-candidate audit remains historical evidence, not proof of this integration result.

| Gate | Result |
| --- | --- |
| TypeScript / ESLint / production frontend build | PASS / PASS / PASS |
| Full frontend suite | PASS: 472/472 across 69 files, unchanged assertions, with two Vitest workers. Earlier high-concurrency runs had cross-file timeouts; the affected files passed alone. |
| E2E and desktop source isolation | PASS |
| Guarded Rust formatting and compilation | PASS; target `E:/build/cargo-target/civildesk` |
| Full guarded Rust tests | PASS: 174 passed, one existing manual credential-store test ignored. Includes Brightspace trust/package, Notion safety, structured errors, Portfolio export and the synthetic v10-to-v14 migration fixture. |
| Focused integrated safeguards and localization | PASS: 62/62 tests across ten files, including credential, snapshot, Cargo, Brightspace, French catalog, Challenge, error and Portfolio checks. |
| Desktop-test binary and launch preflight | PASS: dedicated unbundled `civildesk-desktop-test.exe` rebuilt on guarded E:. Signed Microsoft Edge driver and WebView2 both `158.0.4370.45`; separate profile, marker, schema-v14 database and disabled integrations verified. |
| Full isolated WebView2 suite | PASS: 34/34 checks on the resolved integration tree; production identity was never launched. |
| Post-exit read-only synthetic snapshot | PASS: schema v14, SQLite and foreign-key integrity, stable Goal ID, eight Study blocks, two Challenge progress records, one Portfolio study, two Routine dates and two reward events. |

The initial high-parallelism frontend runs hit cross-file timeouts; representative failing files passed alone, and the unchanged full 472-test suite passed with two workers. The first native run found one test setup defect: a direct Brightspace trust assertion followed `save()` while the adapter's cancellation flag was set, so it returned `cancelled` before reaching the trust boundary. Clearing that flag in the test allowed the focused rejection check to pass; the full 174-test Rust suite then passed. No product launch policy changed to address that failure. Rust formatting and compilation passed. The desktop-test build emitted unused/dead-code warnings in feature-disabled Notion paths, without a compilation failure.

The source and test changes against the first parent are: `docs/BRIGHTSPACE_CONNECTION_FOUNDATION.md`, `e2e/specs/14-brightspace.e2e.mjs`, `scripts/check-e2e-config.mjs`, `scripts/lib/notion-mock-guard.mjs`, `scripts/lib/notion-mock-guard.test.mjs`, `src-tauri/src/bin/brightspace-synthetic.rs`, `src-tauri/src/brightspace.rs`, `src-tauri/src/brightspace_package.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/persistence.rs`, `src/BrightspaceSettings.test.tsx`, `src/BrightspaceSettings.tsx`, `src/i18n/SettingsFrench.test.tsx`, `src/i18n/settingsCatalog.ts`, and `src/services/brightspace.ts`. This document is the only additional file. No unresolved index entries or conflict markers remain; the resolved tree was reviewed against both parents.

## Remaining decisions

The merge result requires owner review before any update to `main`, push, PR, tag, installer or release. A later production rollout additionally requires a verified backup/restore drill, final-commit packaging and signing checks, independent bilingual engineering review and observable screen-reader review. The previously documented Calendar banner, remaining English native errors, and desktop rollover/DST evidence gap remain outside this narrow merge rehearsal. No live Notion or Brightspace account was connected.

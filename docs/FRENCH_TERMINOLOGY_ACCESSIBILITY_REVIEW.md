# French immersion closure B: terminology and accessibility review

## Evidence boundary

This is a source, automated DOM, and isolated Windows WebView2 review of application-authored text and representative interactions. It is **not** a certified translation review or a screen-reader acceptance test. The desktop profile contains synthetic records only. No user-authored content or production database was opened.

**INDEPENDENT BILINGUAL REVIEW PENDING.** No independent reviewer was available; there are no reviewer comments, approvals, or signatures.

**SCREEN-READER ACCEPTANCE: NOT VERIFIED.** Windows Narrator is present at `System32/Narrator.exe`; NVDA was not found at the standard installation paths. This automated runner cannot capture or evaluate spoken announcements, so Narrator was not launched for an unverifiable session. DOM roles, accessible names, language metadata, and keyboard focus provide supporting evidence only.

## Review inventory

“Automated” means existing or new source/frontend/WebView2 assertions, not a human usability judgment. “Desktop” identifies interaction exercised in the disposable WebView2 profile. Every area still needs independent French language judgment; full assistive-technology review remains pending.

| Area | Automated / desktop evidence | Current classification and finding |
| --- | --- | --- |
| Navigation and dashboard | French navigation and baseline desktop traversal | Automated checks complete; desktop interaction reviewed; human language and screen-reader review pending |
| My Day and daily objectives | Existing localized content and desktop synthetic-record checks | Automated checks complete; desktop interaction reviewed; human and accessibility review pending |
| Goals and progress entries | Existing localized-error tests and two-size modal focus checks | Automated checks complete; desktop interaction reviewed; human and screen-reader review pending |
| Habits and routines | Existing data and localization suites; routine count regression | Automated checks complete; confirmed French grammar defect corrected; broader keyboard and human review pending |
| Tasks and recurring responsibilities | Existing localization and regression suites | Automated checks complete; desktop interaction sampled; human and accessibility review pending |
| Focus | Existing timer, persistence, and reward tests | Automated checks complete; desktop interaction sampled; screen-reader review pending |
| Calendar and reminders | Two-size Calendar screenshots, modal Tab/Shift+Tab/Escape checks, error translation tests | Automated checks complete; desktop interaction reviewed; host validation prompts remain system controlled |
| School and Study | Two-size Study modal focus and native French-error tests | Automated checks complete; desktop interaction reviewed; screen-reader review pending |
| Engineering projects and challenges | Active-source translation tests, checklist desktop tests, new progressbar-name and linked-title checks | Automated checks complete; desktop interaction reviewed; four unnamed progress bars and one English linked title corrected; technical French review pending |
| Portfolio Studio and export | Explicit template-language and privacy regression tests | Automated checks complete; desktop interaction reviewed; export content not retranslated in this phase |
| Notes and Knowledge Map | Notes editor and List Explorer focus checks | Automated checks complete; desktop interaction reviewed; human and screen-reader review pending |
| Pip, achievements, notifications | Existing French and persistence checks | Automated checks complete; desktop interaction sampled; announcement review pending |
| Notion and Brightspace settings | Existing localized settings and isolation checks | Automated checks complete; integrations disabled in desktop profile; external-service messages need separate judgment |
| Application settings and French-day controls | Manual choice, deterministic selection, override and restart checks | Automated checks complete; desktop interaction reviewed; rollover/DST desktop evidence pending |
| Localized errors and validation | Structured, legacy, unknown/malformed tests; native Study and Calendar desktop checks | Automated checks complete; visual alerts and in-place retranslation observed; actual spoken announcements pending |

## Working terminology glossary

These are usage notes for the current catalogs, not an independent approval of every sentence.

| English concept | Current French | Use and distinction |
| --- | --- | --- |
| Goal | objectif | A measurable personal or study outcome; do not use for every checklist item. |
| Daily objective | objectif quotidien | A task or habit linked to a Goal; completion does not add numeric Goal progress. |
| Habit | habitude | A recurring check-in. |
| Routine | routine | An ordered set of steps with a dated execution, distinct from a Habit check-in. |
| Task | tâche | A work item; an individual Routine step is an `étape`. |
| Recurring responsibility | responsabilité récurrente | A task recurrence; distinguish its occurrence from a Routine execution. |
| Progress / completion | avancement or progression / terminé | Use `progression` for recorded numeric Goal progress and `avancement` for project or challenge status; completion is a separate action. |
| Study block / Focus session | bloc d’étude / séance de concentration | A planned block is not a completed timed Focus session. |
| Course / engineering challenge | cours / défi d’ingénierie | Academic course versus fictional engineering exercise. |
| Challenge requirements / deliverables | consignes or critères / livrables demandés | A criterion is checked; a deliverable is an output. Neither proves professional competence. |
| Project milestone / task | jalon / tâche | A dated milestone is distinct from a task. |
| Evidence / Portfolio attachment | pièce justificative / pièce jointe au portfolio | Challenge file references remain local; export includes only selected images. |
| Guided Mode / Professional Brief | mode guidé / mandat professionnel | Alternative presentation modes for an educational challenge; the latter is not a real client commission. Human judgment requested below. |
| Personal accomplishments / technical qualifications | réalisations personnelles / qualifications techniques | Self-reported work is not certification. Preserve the existing disclaimer. |

## Engineering source review

All nine current ID/version pairs retain one French title and matching list lengths; the three pathway titles and challenge-ID sequences also match the source. Product names AutoCAD, Civil 3D, Revit, BIM, CAD, DWG, DXF, and RVT remain product or format names. A source comparison sampled dimensions, deliverables, and construction-readiness disclaimers without finding an obvious discrepancy; matching list lengths alone do not establish semantic equivalence. No challenge source, ID, content version, or measurement was edited in this phase. Historical versions without an exact reviewed translation retain English with disclosure.

| Source challenge | Current French title | Technical review focus |
| --- | --- | --- |
| Draft a small utility enclosure | Dessiner un petit local technique | `utility enclosure`, drafting and scale |
| Organize and annotate a concept site plan | Organiser et annoter un plan de site conceptuel | `site plan`, land-survey disclaimer |
| Prepare a drawing sheet for review | Préparer une feuille de dessin pour révision | layout, draft/review status |
| Import survey points and build existing ground | Importer des points topographiques et créer le terrain existant | fictitious points, existing-ground surface |
| Lay out an alignment and existing-ground profile | Tracer un axe et le profil du terrain existant | Civil 3D alignment versus generic axis |
| Build a conceptual roadway corridor | Modéliser un corridor routier conceptuel | corridor assembly and roadway terms |
| Model a small two-room studio | Modéliser un petit studio de deux pièces | Revit levels, rooms and families |
| Model an illustrative foundation layout | Modéliser un plan de fondations indicatif | illustrative layout versus structural model |
| Produce a coordinated model documentation set | Produire un jeu de documents coordonnés du modèle | coordinated drawings and draft status |

The pathways are `AutoCAD drawing practice` → `Pratique du dessin AutoCAD`, `Civil 3D roadway concepts` → `Concepts routiers avec Civil 3D`, and `Revit model to documents` → `Du modèle Revit aux documents`. Each keeps its original three challenge IDs. No technical source text was rewritten in this phase.

## Package for an independent bilingual reviewer

Please compare the English source and current French in context. Review workflow and safety disclaimers before cosmetic labels. Suggested questions are requests for judgment, not proposed automatic edits.

| Priority / impact | Screen and English source | Current French | Reviewer question or suggested correction |
| --- | --- | --- | --- |
| High: construction claim | AutoCAD enclosure: “Dimensions are illustrative and are not a construction design.” | « Les dimensions sont indicatives et ne constituent pas un plan de construction. » | Does `plan de construction` cover the broader meaning of “construction design” for the intended French-speaking region? Keep the non-construction disclaimer. |
| High: surveying claim | Site plan: “no survey or regulatory claim is implied.” | « il ne représente ni un levé topographique ni une conformité réglementaire. » | Confirm this clearly rejects both actual survey status and regulatory approval. Is `plan de site` or `plan de masse` more appropriate for the target region? |
| High: structural safety | Revit foundations: “No structural adequacy is asserted.” | « Aucune adéquation structurale n’est affirmée. » | Is `adéquation structurale` understandable, or would a more standard engineering phrase preserve the same disclaimer? Do not imply a verified design. |
| High: construction status | Revit documents: “without suggesting construction readiness.” | « sans suggérer qu’il est prêt pour la construction. » | Confirm the wording cannot be read as permit or construction-ready documentation. |
| Medium: CAD semantics | Civil 3D alignment: “Lay out an alignment and existing-ground profile.” | « Tracer un axe et le profil du terrain existant. » | Confirm `axe`, `profil du terrain existant`, and corridor terminology match Civil 3D usage in the target region. |
| Medium: educational mode | Challenge selector: “Professional Brief.” | « Mandat professionnel » | Does this suggest a real professional assignment despite the educational disclaimer? Consider `cahier des charges professionnel` only if it retains the intended source meaning. |
| Medium: accessibility term | Portfolio: “alternative text.” | « textes de remplacement » | Would `textes alternatifs` be clearer to French-speaking assistive-technology users? Preserve authored alt text unchanged. |
| Low: routine count | Routine status: “{done} of {total} steps.” | Corrected to « Étapes terminées : {done} sur {total} ». | Check whether the noun-first wording fits the French UI for zero, one, and several completed steps. |

## Accessibility and interaction observations

The validated isolated WebView2 checks exercise Tab, Shift+Tab, Enter, Space, Escape, focus containment/restoration, visible focus, form labels, disabled controls and language changes at 1280×820 and 820×740 for representative Calendar, Study, Goal, Project, Knowledge and Notes flows. Space activated the Project overview tab after keyboard focus returned to it with Shift+Tab; no scripted click performed that activation. The new Engineering progress controls use existing translated labels for accessible names in English and French. DOM and ARIA assertions verify names and roles; they do not establish what Narrator actually announces.

Existing `role="alert"` regions cover selected structured and legacy failures, including Study form errors and Calendar banners. Localized error values remain in state, so a locale change rerenders the text without a retry. The desktop Study case checks no draft loss, no failed-write mutation, and a single corrected save. Native HTML required-field prompts, file pickers, confirmations, and OS/WebView text follow the host and are not catalog translations. Spoken error-announcement timing, duplicate speech, and focus semantics require actual screen-reader review.

The English-for-today control remains visible from French screens, and Settings offers manual English, French, surprise frequency, override, and return-to-French controls. The weekly algorithm, seed, and stored scheduling were not modified. A desktop rollover/DST test has not been performed; the Windows clock was not changed.

## Confirmed corrections and remaining limits

1. The Challenge detail and Skills progress bars and the Project card and overview progress bars had no accessible names. The expected names come from their existing translated headings or item labels. Four `aria-label` additions and frontend/WebView2 regressions verify English/French names without changing progress values.
2. The French Routine progress label rendered a literal `étape(s)`. It now uses a count-neutral phrase, with a catalog regression.
3. A Project overview displayed the original English title of a linked current challenge while the rest of the page was French. It now uses the existing exact-version challenge presenter. The saved challenge record is untouched, and an untranslated historical version still displays its original English title. Frontend and desktop checks cover the active title in both interface languages.

The normal and narrow Project, Challenge, and Calendar screenshots show wrapped French headings and reachable controls without overlap in the captured viewport. The Project capture also shows a previously raised Calendar error banner still visible after navigation; this is a bounded UX follow-up because clearing shell errors changes cross-page state handling. The `English for today` label is intentionally in English as the escape control.

Remaining native English error families are documented in `LOCALIZATION_COVERAGE.md`; this milestone does not migrate them. No independent bilingual approval or actual screen-reader announcement evidence is available. Additional keyboard and visual checks across every screen, high-contrast and magnification review, and desktop rollover/DST evidence remain appropriate release-readiness work.

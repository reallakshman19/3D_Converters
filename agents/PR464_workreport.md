# CL-A1 integration — PR464 work report
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Shared case authority and benchmark-linked FEA workspace |
| Source | Owner RCA 2026-12-16 |
| PR | 464 draft, not merged |
| Branch | feat/cl-a1-integrated-case-authority |
| Base | 8a572fae1b91634bf54e0de81f0b87899fbf1c92 |
| Current HEAD | See this commit/branch |
| Stage | 2 — first production integration |
| Last stage | 1 initialization |
| Engineering status | UI repair verified locally; physical validation pending |
| Exact next action | Review exact-head CI and independently evaluate the remaining physical evidence |
### Handover in 60 seconds
Public main exposes R34 title and R36 report label although PR457 merged and R50 private artifact exists (380 cases, 55 original). Never publish private inputs. Shared selector and multi-file import route exact source cases through existing adapters. Old stamped benchmark values release on source selection change; user edits retained. Highest risk: load/restore identity and late results; run real browser with private R50 and catalogue. No fabricated FEA contours or physical equivalence.
## 1. Mission and Engineering Intent
Preserve independent solver kernels and immutable originals. Link by exact record ID, not NPS alone. Separate benchmark-derived design from historical replay. No new defaults; no merge without Approved.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Shared case selection / evidence intake | 1 | IMPLEMENTED | 2 | case-authority.mjs |
| Catalogue stale source release | 1 | IMPLEMENTED | 2 | linked-inputs.mjs |
| Actual R50 private replay | 1 | SAMPLED AND VERIFIED | 2 | 380 loaded; 11 sampled paths plus revision transitions executed |
| Common postprocessor | 2 | NOT_STARTED | 2 | Next |
| Physical comparisons | 3 | NOT_STARTED | 2 | Reuse PU-A1 evidence conditionally |
| Load-path intelligence | 4 | NOT_STARTED | 2 | Existing production kernels retained |
| Independent assessment | 5 | NOT_STARTED | 2 | Three levels; 7 falsifiers |
## Falsifiers
C1 exact case identity; C2 stale source inputs; C3 source-family collision; C4 no unsupported related match; C5 changed FEA receipt identity; G1 restore and dataset replacement; G2 browser selection and private custody. Not yet executed.
## Roadmap
INT-B1 case authority 55 original/380 R50 records, 30 selection transitions; INT-B2 seven modules, six result fields, 30 probes; INT-B3 33 candidate physical/analytical records, 36 strains and 12 deformation; INT-B4 12 histories and 20 load transfers; INT-B5 20 browser journeys and 7 falsifiers.

## Integrated repair and verified host replay
- Fixed the document-variable shadowing that suppressed a solved template's receipt and field plots. FEA report replacement now clears any old comparison and contours immediately; workbook replacement removes the old analytical check immediately. Neither operation overwrites current working inputs or destroys the existing Restore command.
- Mirrored the nine CL-A1 integration files into the published Pages path. No solver kernel or default changed. Added a production-renderer contract regression with an explicit DOM test port plus a byte-for-byte mirror check.
- Private R50 replay through the real CL-A1 iframe host renderer: loaded 380 FEA records and 34 workbook records locally. Eleven sampled FEA paths matched at 1120 px; annulus and joint passed at 390 px. Verified both evidence-replacement paths and preserved restore. This was exact local host/browser testing, not deployed service or a physical validation. Fifteen focused and existing CL-A1 Node tests passed.
- Remaining: independent matched measurements for settlement, slip and strain, and the project-level review of exact-head CI. No private fixture was added to GitHub. No merge or deployment.

## R50 standalone feature reconciliation and single-file intake
- Audited the exact standalone R50 HTML by reading its inert data and its packed source strings, without executing the supplied HTML. All 123 original JavaScript modules match the public main CL-A1 modules byte-for-byte. The visible HTML markup differs only in the stale R34 title and eyebrow when the packaged script loader and private data blocks are excluded. The seven non-identical originals in this draft are the intentional linked-input, comparison, and evidence UI changes; the nine-module published mirror is preserved and no R50 mechanics kernel was replaced.
- Ported the missing packaging capability safely: the common CL-A1 intake accepts the original R50 standalone HTML directly, extracting and validating only three inert JSON blocks (source catalogue, workbook benchmark, and FEA report). The embedded application scripts are never evaluated or mounted. Corrupt, missing, duplicate, active, and oversize payloads are rejected; all three actual importer checks precede the application stage. Existing JSON and original R01 catalogue import remain available. The visible build identification now matches R50.
- Exact private input loaded 20 drawing, 52 OD and 18 historical pressure records, plus 34 workbook and 380 FEA cases. Chromium in the real iframe host verified all 11 production template paths at 1120 px and Normal Contact plus Joint Geometry at 390 px after one-file import. Six signed force-controlled pin cases separately matched 228/228 stored input-bound result metrics. This is source and numerical replay, not verification of field accuracy and not a fresh rerun of every stored case. 13 focused tests passed.
- Private embedded content remains out of the repository and hosted Pages assets. Reviewers either load their own original HTML directly or use an explicitly local preloaded preview. No solver/default edits, merge, or deployment. Remaining release work is exact-head CI triage and independent physical evidence where available.

## Guided CL-A1 navigation, without iframe or solver changes
- Replaced the flat fourteen-tab bar with four primary areas: Design, Results, FEA Checks, and Reference & Data. The original fourteen panels are still reachable and existing programmatic links continue to work. The FEA chooser uses engineering questions, remembers the last visited check, and keeps guidance and advanced options accessible.
- The Design path now offers manual entry, catalogue use or saved-case reopen; then geometry, installation, signed service loads, shoe/welds and Calculate. The active band, catalogue availability and marked unfilled inputs stay visible; Go to next blank input uses existing input descriptors, handles explicit zero, and never blocks a calculation or invents a value. Workbench handoff stays separate.
- Common reference replay no longer loads a historical workbook into the working design by default. It shows the original workbook replay, or runs the FEA reference in its own template. Explicitly loading a historical case into the design and restoring the previous design both remain available.
- The real embedded workspace passed the three design journeys at 1120 and 390 px: select actual OD after R50 intake, reopen a saved design, and replay both workbook and FEA cases without modifying the saved working design. Regression passes retained single-file intake, eleven desktop/two phone FEA template replays, and stale-evidence invalidation. All 16 focused Node tests passed. Pages mirror, private-data custody and solver/defaults unchanged.


### Design input subtabs
- [x] Keep one case and one set of input nodes across Pipe & clamp, Installation, Loads & grip and Shoe & welds.
- [x] Route cross-tab SVG callouts, missing input jumps, and methodology/criterion links to the actual field.
- [x] Track marked blank inputs for the selected band without changing validation, save schema, catalogue or solver defaults.
- [x] Add grouped navigation and source mirror assertions plus an installed-Chrome preview replay. The private R50 dataset is supplied by the local preview, never committed.

### Full-page clamp workspace

The launcher opens CL-A1 directly. The calculation-method control explains the unchanged mode keys. In the Workbench integration, selected-band transfer is in FEA Checks and uses the same-origin copy record instead of iframe messaging.

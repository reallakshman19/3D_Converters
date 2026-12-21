# PR495 Work Report — AIV on main with independent-audit fixes

`agents/PR495_workreport.md` on main belongs to unrelated earlier work with the same number; this file is PR #495's report.

## Recovery header

| Field | Current state |
|---|---|
| Mission | Land PR 490's AIV work on main (it merged into the stale PR 489 branch) with the AIV fixes from the independent audit of PRs 489/490, benchmarked against the owner's EI worked-examples Veridian `.eit`. |
| PR | #495 — DRAFT |
| Branch | `fix/vib-aiv-audit-r2` → `main` |
| Base checked | `main` e9a4d64 (2026-12-21) |
| Criticality | ENGINEERING_CRITICAL (AIV readiness, topology, aggregation, units, export currency) |
| Takeover | Taken over 2026-12-21 by the task "Roadmap and professional rework of EI and misc calcs" (decision: CONTINUE). Roadmap doc: "EI and misc calcs: audit, roadmap and takeover prompt". |
| Merge authority | OWNER_ONLY — NOT GRANTED |
| Related PRs | #494 (feat/vib-slug-tha) duplicates this PR's AIV files (62 shared, 7 conflicting) and is to be rebuilt on top of this PR. #496 merges cleanly with this PR. |
| EXACT_NEXT_ACTION | Owner reviews; on the owner's explicit yes, merge with a merge commit. |

## What this PR changes

Audit findings, by ID (audit report in the owner's Drive folder CFD-Piping):

| Finding | Status | Where |
|---|---|---|
| F04 strict numeric parsing (AIV) | FIXED | AIV parsers use the strict parser from PR 489 |
| F08 documentary IDs block physics | FIXED | Record IDs, source revisions and provenance fields are warnings; physics still blocks |
| F09 inconsistent graph connectivity | FIXED | `topology/graph-consistency.js`, `GRAPH_INCONSISTENT` |
| F10 conflicting duplicate assessments | FIXED | identical duplicates de-duplicated; divergent ones give `ASSESSMENT_IDENTITY_CONFLICT` |
| F11 .eit evidence join | FIXED | joins on assessment and operating case |
| F12 non-blocking UI and exports | FIXED | Facility hand-off runs standalone when not current. Canvas package and screening JSON exports stay available for a stale run, labelled `resultCurrency: STALE_RESULT`, `historicalExport: true`, file name `-STALE`. The EI `.eit` export still needs a current run, because Veridian would read it as current. |
| F14 "mock flare network" label | NOT CHANGED | UI copy only; owner's call (rule: ask before coding < 5 % improvements) |
| F15 mixed length units | FIXED | OD/ID/WT normalised to metres before comparison |
| F16 owner pin | VERIFIED | Common@1b31aeb9 blobs equal the existing pins |

Also: 4 PR 489 test regressions from its module split fixed; `topology/graph.js` split (bipartite route search moved to `topology/graph-bipartite.js`; 246 + 57 lines).

## Validation ledger

| Check | Status | Observation | Oracle |
|---|---|---|---|
| Veridian `.eit` FIT replay, Lines 1–10 | PASS | `tests/vibration-eit-veridian-benchmark.test.mjs`, within 0.005 (Veridian prints 2 decimals) | INDEPENDENT (Veridian) |
| 24 audit falsifiers | PASS | `tests/vibration-aiv-audit-falsifiers.test.mjs` (14) and `tests/vibration-fit-audit-falsifiers.test.mjs` (10) | INDEPENDENT (audit) |
| Historical export (F12) | PASS | `tests/vibration-aiv-historical-export.test.mjs` (4). In `tests/vibration-aiv-canvas-export.test.mjs` the old "fails closed when stale" test now asserts the labelled historical package, per audit F12. | IMPLEMENTATION_COUPLED |
| Local subset (vibration, engineering, hazard, app test files) | PASS (no new failures) | No failure that passes on main; 40 main failures fixed. The xlsx package is not installed locally, so workbook tests fail identically on main and here. | NONE |
| Browser (Chromium) | NOT_RUN | No browser available in the takeover environment | NONE |

## Changed-file ledger (takeover commit)

| Path | Change |
|---|---|
| `converters/vibration/topology/graph.js`, `graph-bipartite.js` (+ docs mirrors) | Split the bipartite route search out to keep graph.js under 300 lines; no logic change |
| `tabs/vibration-aiv-screening-package-state.js` | `hasAivScreeningPackageState`, `aivScreeningPackageCurrency`; package input carries `resultCurrency` |
| `converters/vibration/aiv/aiv-screening-export.js` | Package fields `resultCurrency`, `historicalExport` |
| `tabs/vibration-aiv-canvas-export-controller.js`, `tabs/vibration-aiv-unified-canvas-view.js` | Export enabled for any screening run; stale label and `-STALE` file name |
| `tabs/vibration-aiv-execution.js` | Screening JSON export allows a stale run; `.eit` export stays current-only |
| `tests/vibration-aiv-historical-export.test.mjs`, `tests/vibration-aiv-canvas-export.test.mjs` | F12 coverage |
| `agents/status/PR495.yaml`, `agents/claims/PR495.yaml` | Renamed from PR490 and reconciled |

## Known open items

- `tabs/vibration-roadmap-controller.js` is 436 lines on main; this PR changes one line (null-checked click). A split is left to its own PR to keep this one surgical.
- `tabs/vibration-integrity-tab.js` is 301 lines on main (pre-existing module-size test failure).
- CI: the vibration-path workflows that fail here (controlled-source-qualification, node-and-chromium, portability-audit, roadmap-ui, viewport-audit) also fail on PR 494's head and, per the earlier thread, on PR 489's head.

## History

The earlier report for the same code under PR 490 is kept at `agents/PR490_workreport.md`.

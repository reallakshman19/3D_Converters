# PU-A1 — shadow parity on coupled and progressive seat runs (fea-core 0.4.0)

## 0. Mission control
- PR462 draft, unmerged. Branch feat/pu-a1-fea-core-seat, stacked on PR461 (feat/pu-a1-fea-core-opt-in, head 3cc777f, which includes PR460 head 4c66f4f). PR460 and PR461 are not changed.
- fea-core source: reallakshman19/Advanced_Analysis PR 248 (fea-core/phase3b-coupled-seat, stacked on PR 247), commit efbec85153442ea392b0e480d6dd83ba6eee9d82, packages/fea-core 0.4.0, PU-A1 adapter 1.2.0. Pinned in converters/engineering-calculations/supports/fea-core/pin.json.
- Owner instruction (Dec 16 2026): "ok do it", to adding the coupled seat compliance R10 gained in PR460 to fea-core, so those shadow runs pass or fail instead of showing "not comparable".
- Authority: R10 stays the result of record; the shadow only adds result.feaCoreParity when ticked. No R10 solver retired. No merge without the owner's Approved.

## 1. Engineering intent
Close RISK-001 of PR461: shadow runs with "Coupled axial compliance" or "Progressive inclined seat" are compared, not refused.

## 2. Implementation
- fea-core/pin.json → PR 248 efbec85; new folder fea-core/0.4.0-efbec85/ (classic, ESM, manifest; 13 modules). 0.3.0-157bf6f kept for replay.
- pu-a1-r10.html: generated FEA-CORE-PU-A1 block rebuilt by scripts/build-fea-core-bundle.mjs (builder unchanged). Backup taken with utils/backup.js.
- pu-a1-fea-core/shadow-parity.js: seat refusal removed; per-step seat displacement (1e-6 mm) and force (1e-3 N) compared when either side has an active seat; fea-core's progressive seat profiles passed to R10 sectionChecks (terminal biaxial screen, PR460 4c66f4f); r10Screens exported for the check script.
- pu-a1-fea-core/parity-cases.json: 15 seat cases from fea-core PR 248 (from PR460's seat-axial, progressive-seat and progressive-displacement verification scripts); old refusal cases renamed seat-unassessed-coupled / seat-unassessed-progressive, expect PASS; per-case notes.
- pu-a1-fea-core/parity-check.mjs: notes carried into the receipt; seat falsifiers on seat-coupled-balanced.

## 3. Item register
- RISK-001 Three progressive cases are expected FAIL (receipt check fails if they start to PASS or any other case stops passing): opening-1deg (energy/dissipation 1.4e-5 N·mm over 1e-5 limit at one step), small-opposed and small-unequal (first-touch rounding in R10's seat solve changes cutbacks; same end state per fea-core's own test).
- RISK-002 Pin is unmerged PR 248 on unmerged PR 247.
- RISK-003 PR 248 gained commit efbec85 for this PR (terminal biaxial screen as a refinement event). Without it, progressive-reversal and progressive-opening-1deg took different steps.
- RISK-004 No CI job (no workflow edits).
- RISK-005 No browser receipt of the parity panel with a seat case.
- DEC-001 Tolerances unchanged; the 1.4e-5 N·mm energy difference is reported, not absorbed.
- DEC-002 Owner decision (Dec 16 2026): keep the three progressive cases as known failures.

## 4. Validation
| Check | Class | Result |
|---|---|---|
| `node scripts/build-fea-core-bundle.mjs --source <AA@efbec85> --check` | ORACLE | PASS |
| `node scripts/build-fea-core-bundle.mjs --check-inline` | ORACLE | PASS |
| Manifest module git blobs equal efbec85 (13/13) | ORACLE | PASS |
| `parity-check.mjs --check` | ORACLE | PASS: 31 cases, 28 PASS, 3 expected FAIL, 2,609 steps, 94,440 values; R10 unchanged by shadow in every case |
| Falsifiers (history-base 6, seat-coupled-balanced 3) | ORACLE | 9/9 FAIL; controls PASS |
| PR460 progressive-displacement, terminal-biaxial, progressive-seat, seat-axial, history verification | STATUS | PASS (7, 7, 7, 7, 100) |
| sync-pu-a1.py; bundle-external-benchmarks.py | STATUS | PASS |
| `node --check` on 15 page scripts and changed JS | STATUS | PASS |
| fea-core `npm run check` at efbec85 | STATUS | PASS (141 tests, manifest 38 entries) |
| Browser run with a seat case | — | NOT_RUN |

Largest differences in passing cases: leg force 3.4e-5 N, guide force 1.5e-5 N, max stress 2.4e-7 MPa, actuator moment 3.6e-3 N·mm, seat displacement 1e-11 mm, seat force 4.4e-7 N.

## 5. Changed-file ledger
- M converters/engineering-calculations/supports/fea-core/pin.json
- A converters/engineering-calculations/supports/fea-core/0.4.0-efbec85/{fea-core-pu-a1.js, fea-core-pu-a1.mjs, manifest.json}
- M converters/engineering-calculations/supports/pu-a1-r10.html (generated block only)
- M converters/engineering-calculations/supports/pu-a1-fea-core/{shadow-parity.js, parity-cases.json, parity-check.mjs, parity-receipt.json}
- A agents/PR462_workreport.md

## 6. Highest risk
The two small-tilt soft-seat progressive cases depend on how R10 solves the first micrometre of seat travel; until that is settled, shadow runs in that range report FAIL on the path while ending in the same state.

## 7. Next five tasks
1. Owner review of PR 248 and this draft.
2. Revisit the three known failures if R10's first-touch seat solve changes (owner kept them as known failures on Dec 16).
3. Browser run of the parity panel with a seat case.
4. If wanted, a CI job for the two checks (needs owner approval for a workflow change).
5. Profile fea-core speed before any R10 solver retirement decision.

EXACT_NEXT_ACTION: node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs --check

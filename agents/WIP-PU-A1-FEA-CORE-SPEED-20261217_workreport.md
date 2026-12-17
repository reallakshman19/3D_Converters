# PU-A1 — fea-core 0.4.1 speed bundle (contact and beam fast paths)

## 0. Mission control
- PR469 draft, unmerged. Report kept under this WIP name because agents/PR469_workreport.md already holds an unrelated AIV EI report that guessed the same number. Branch feat/pu-a1-fea-core-speed, from feat/pu-a1-fea-core-opt-in 38d69e6 (tree equals PR462 head e79b7e6). PR460, PR461 and PR462 are not changed.
- fea-core source: reallakshman19/Advanced_Analysis PR 251 (fea-core/speed-contact-beam-kernels, stacked on PR 248), commit 03dfbddc6d47b4723c3e6da200f80add030e8e98, packages/fea-core 0.4.1, PU-A1 adapter 1.2.0 (unchanged).
- Owner instruction (Dec 17 2026): "Code both fixes", for the two profiled speed fixes over 5% (contact kernel, beam input checks). The two fixes under 5% (banded LU, fewer allocations) are not coded.
- Authority: R10 stays the result of record. No solver formulation, tolerance or default changed. No merge without the owner's Approved.

## 1. Engineering intent
Make the fea-core shadow run as fast as R10 on PU-A1 without changing any number it produces.

## 2. Implementation
- fea-core/pin.json → PR 251 03dfbdd; new folder fea-core/0.4.1-03dfbdd/ built by scripts/build-fea-core-bundle.mjs (builder unchanged). 0.4.0-efbec85 and 0.3.0-157bf6f kept for replay.
- pu-a1-r10.html: generated FEA-CORE-PU-A1 block rebuilt. Backup taken with utils/backup.js.
- pu-a1-fea-core/parity-receipt.json: regenerated; only the engine version, commit and bundle sha change. Every per-case value is the same as with 0.4.0.
- The engine change itself (in PR 251): penaltyCoulomb1D returns the 1D friction traction directly instead of building a frozen frictionReturn result per call, and both the contact and beam kernels run their detailed input checks only when a quick finite/sign check fails. Error codes and messages are unchanged. A new fea-core test compares the old and new traction bit for bit on 3,200+ inputs.

## 3. Item register
- RISK-001 Pin is unmerged PR 251 on unmerged PR 248/247/246/245.
- RISK-002 Timings are from one cloud container (Node 22); browser timing not measured.
- RISK-003 No CI job (no workflow edits).
- DEC-001 Banded LU (about 3% of the old total) and allocation trimming (3-5%, unmeasured) left uncoded under the owner's under-5% rule.
- DEC-002 An analytic tangent (finite-difference tangent is about half the remaining time) is not proposed: it would change step-by-step parity with R10.

## 4. Validation
| Check | Class | Result |
|---|---|---|
| `node scripts/build-fea-core-bundle.mjs --source <AA@03dfbdd> --check` | ORACLE | PASS |
| `node scripts/build-fea-core-bundle.mjs --check-inline` | ORACLE | PASS |
| `parity-check.mjs --check` | ORACLE | PASS: 31 cases, 28 PASS, same 3 expected FAIL; receipt values unchanged from 0.4.0 |
| fea-core `npm run check` at 03dfbdd | STATUS | PASS (144 tests) |
| Warm timing, 31 parity cases x3, same container | STATUS | fea-core 15.3 s → 7.9-8.4 s (about -47%); R10 8.8-9.3 s |
| Browser run with the shadow ticked | — | NOT_RUN |

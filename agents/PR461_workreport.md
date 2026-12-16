# PU-A1 — opt-in shadow run on the shared fea-core bundle (FEA plan phase 3)

## 0. Mission control
- PR461 draft, unmerged. Branch feat/pu-a1-fea-core-opt-in, stacked on PR460 (feat/pu-a1-mechanism-benchmark-b7-b9); PR460's head 4c66f4f merged in on Dec 16. PR460 itself is not changed.
- fea-core source: reallakshman19/Advanced_Analysis PR 247 (fea-core/phase3-pu-a1-adapter), commit 157bf6f6c4a1e344aee69d723a2c7c2590a2e601, packages/fea-core 0.3.0. Pinned in converters/engineering-calculations/supports/fea-core/pin.json.
- Owner instruction (Dec 16 2026): "PU-A1, use latest PR draft". Read as: newest fea-core draft (PR 247 head) and newest PU-A1 draft (PR460 head).
- Authority: R10 stays the result of record. fea-core runs beside it only when the user ticks "Shadow parity check on fea-core", and only adds result.feaCoreParity. No R10 solver is retired. No merge without the owner's Approved.

## 1. Engineering intent
Phase 3 of the FEA solver plan: apps take the core through a generated bundle and manifest, and an app retires its duplicate solvers only after its own parity check. This PR delivers the bundle, the manifest, the opt-in connection and the parity check. Retiring R10 code is a later, separate owner decision.

## 2. Implementation
- scripts/fea-core-bundle/concat.mjs: dependency-free ES-module concatenator. Accepts only `import {..} from './x.js'`, `export {..} from`, and `export function|const|class`; refuses dynamic import, import.meta, paths leaving the package, cycles and missing exports.
- scripts/build-fea-core-bundle.mjs: `--source <Advanced_Analysis checkout> [--check]` builds or verifies; `--check-inline` verifies hashes and the page block without the source. Refuses a source whose HEAD is not the pin or whose package has local changes.
- supports/fea-core/0.3.0-157bf6f/: classic worker script fea-core-pu-a1.js (global FeaCorePuA1), ES module fea-core-pu-a1.mjs, manifest.json (FeaCoreBundleManifest.v1: engine, source commit, operators PATH_DRIVER/FRICTION_ALGORITHM/UBOLT_ADAPTER with versions, 10 module git blobs and SHA-256, output SHA-256, builder SHA-256). Old versions stay in their own folders for replay.
- pu-a1-r10.html: generated block FEA-CORE-PU-A1 after rg-worker-source (manifest, bundle, shadow source), checkbox in panel 4, worker Blob adds bundle + shadow only when ticked, collapsible parity panel in results. Block sits in the prefix, so PR460's COMMON-FEA and external-benchmark suffix checks still pass.
- supports/pu-a1-fea-core/shadow-parity.js: comparison (exact stage/seatOpen/guideSide/active/slipping/frictionSlipping; load factor 1e-12 rel, mm 1e-6, N 1e-3, MPa 1e-4, N·mm 0.1, energy 1e-5, same as fea-core's own test). Never throws into R10; returns PASS, FAIL, NOT_COMPARABLE or ERROR.
- supports/pu-a1-fea-core/parity-check.mjs + parity-cases.json + parity-receipt.json: Node replay of the exact worker composition from the page.

## 3. Item register
- RISK-001 Coupled axial seat compliance (R10 bee2239) and the progressive inclined seat (R10 2514ebc) are not in fea-core 0.3.0. The shadow returns NOT_COMPARABLE for both; it does not fail or pass.
- RISK-002 Pause/resume and installed replay runs are NOT_COMPARABLE (fea-core has no such path yet).
- RISK-003 The pin is an unmerged PR 247. If PR 247 changes, rebuild with the new commit into a new version folder.
- RISK-004 No CI job runs the new checks (no workflow edits without the owner). PR460's workflow only triggers on its own branches.
- RISK-005 fea-core is about 1.2–2.3x slower than R10 per case, so a shadow run roughly doubles-to-triples run time.
- RISK-006 No browser receipt for the checkbox and panel; only Node replay of the worker and syntax checks of every page script.
- DEC-001 Build script lives here, not in fea-core, because PRs 245–247 are not to be modified.
- DEC-002 Dependency-free concatenator instead of esbuild (no new install).

## 4. Validation
| Check | Class | Result |
|---|---|---|
| `node scripts/build-fea-core-bundle.mjs --source <AA@157bf6f> --check` byte-identical rebuild | ORACLE | PASS |
| `node scripts/build-fea-core-bundle.mjs --check-inline` hashes and page block | ORACLE | PASS |
| Manifest module git blobs equal `git rev-parse 157bf6f:packages/fea-core/<path>` (10/10) | ORACLE | PASS |
| `node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs --check` | ORACLE | PASS: 14/14 PASS, coupled-seat and progressive-seat NOT_COMPARABLE, 1,033 accepted steps, 35,206 values compared, R10 result unchanged by the shadow in every case |
| Falsifiers in the same receipt (history-base: leg force +2e-3 N, rotation +2e-6°, seat flip, stage rename, missing step, extra cutback) | ORACLE | 6/6 FAIL as expected; control PASS |
| R10 at e146187 vs fea-core's stored oracle (0342be2) on the 14 cases | OBSERVATION | identical |
| After merging PR460 4c66f4f: progressive-displacement, terminal-biaxial, progressive-seat, seat-axial and history verification scripts from PR460 | STATUS | PASS (7, 7, 7, 7, 100) |
| `python3 converters/engineering-calculations/common-fea/sync-pu-a1.py` | STATUS | PASS |
| `python3 converters/engineering-calculations/supports/pu-a1-external/bundle-external-benchmarks.py` | STATUS | PASS |
| `node --check` on all 7 inline page scripts and new JS | STATUS | PASS |
| Browser run of checkbox and panel | — | NOT_RUN |

Largest differences seen (all cases): leg force 3.3e-5 N, guide force 1.5e-5 N, max stress 1.8e-7 MPa, actuator moment 3.0e-3 N·mm, rotation 9.2e-12°.

## 5. Changed-file ledger
- M converters/engineering-calculations/supports/pu-a1-r10.html (backup taken with utils/backup.js)
- A scripts/build-fea-core-bundle.mjs, scripts/fea-core-bundle/concat.mjs
- A converters/engineering-calculations/supports/fea-core/pin.json, 0.3.0-157bf6f/{fea-core-pu-a1.js, fea-core-pu-a1.mjs, manifest.json}
- A converters/engineering-calculations/supports/pu-a1-fea-core/{shadow-parity.js, parity-cases.json, parity-check.mjs, parity-receipt.json}
- A agents/PR461_workreport.md

## 6. Highest risk
Coupled and progressive seat compliance have no fea-core counterpart, so retirement of R10 cannot cover that path until fea-core adds it.

## 7. Next five tasks
1. Owner review of this draft and of PR 247 (pin source).
2. Browser run of the checkbox on desktop and mobile; record the panel.
3. If wanted, a CI job for `--check-inline` and `parity-check.mjs --check` (needs owner approval for a workflow change).
4. Add coupled axial and progressive seat compliance to fea-core and lift the NOT_COMPARABLE refusal.
5. After the owner accepts the parity record, decide which R10 solver blocks to retire.

EXACT_NEXT_ACTION: node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs --check

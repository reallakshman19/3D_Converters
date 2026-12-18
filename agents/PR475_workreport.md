# PR475 — CL-A1 opt-in fea-core shadow check Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Give CL-A1's seven FEA checks the same opt-in fea-core comparison PU-A1 has, without changing any CL-A1 result. |
| Branch | `feat/cl-a1-fea-core-opt-in` |
| Base commit | `main@855dacb` |
| Engine | Advanced_Analysis `main@af90dc07d9cb21dbc11844445a41b2e6006d67eb`, fea-core 0.5.1, entry `packages/fea-core/adapters/cl-a1/index.js` |
| PR number | `#475` |
| PR status | DRAFT. Merge only on the owner's yes. |
| Engineering status | No CL-A1 solver changed. The only change to an existing file is two lines in `cl-a1/workspace.mjs` (and its docs mirror) that mount the panel. |
| Validation status | Node tests pass. Not run in a real browser (none in this runtime). |

## What was built

- `scripts/build-fea-core-cl-a1-bundle.mjs` builds the pinned ES-module bundle
  `supports/fea-core/0.5.1-af90dc0/fea-core-cl-a1.mjs` and `manifest-cl-a1.json` from
  `supports/fea-core/pin-cl-a1.json`. It reuses `scripts/fea-core-bundle/concat.mjs` unchanged
  (so PU-A1's manifest hash for that file stays valid) and adds handling for local
  `export {a, b};` lists, which `adapters/cl-a1/contact.js` uses.
  `--check-files` re-verifies the hash, pin and docs mirror without a source checkout.
- `cl-a1/fea-core-shadow.mjs`: pure comparison (no DOM, no solver).
- `cl-a1/fea-core-shadow-view.mjs`: the panel "fea-core shadow check (optional)" on the
  All inputs tab. Off by default. While off it reads no result and loads nothing.
  While on, each new result of the seven checks is solved again on fea-core in a module
  worker (main-thread fallback) and compared. A comparison receipt can be downloaded.
- `cl-a1/fea-core-shadow-worker.mjs`, `cl-a1/fea-core-shadow-engine.mjs`: worker and engine entry.
- `supports/cl-a1-fea-core/parity-check.mjs` + `parity-receipt.json` / `parity-receipt-quick.json`.
- `tests/cl-a1-fea-core-shadow.test.mjs` (7 tests).

## Check-to-solver map (all wiring, no new solver work)

| All inputs check | fea-core solver |
|---|---|
| annulus | cl-pressure |
| split | cl-split |
| normal | cl-normal |
| friction | cl-rotation |
| vector | cl-combined |
| local | cl-local |
| joint | cl-joint |

CL-A1's solver files on main have the same git blobs as fea-core's `SOURCE_MANIFEST`, so the solvers have not changed since the port.

## Comparison rule

Same limits as fea-core's own test `test/cl-a1-workbench-parity.test.js`: values within
1e-7 of max(|a|, |b|, stream scale); Newton counts within 2; stopping residuals under CL-A1's limits;
labels exact. Two verdicts are reported on their own, never as IDENTICAL or PASS:

- `PATH_DIFFERS`: every value agrees, but a Newton count differs by more than 2.
- `NEAR_ZERO`: a quantity that is zero in both codes (its whole stream, in both, within 1e-7 of the
  case's largest value) differs in round-off. fea-core's own test scales every value by the installed
  force, so this is no looser than its standard. Seen on `vector-2` (mu = 0, so drive moment and axial
  drive are zero in theory): drive moment differs by up to 2.6e-5 N·mm with bolt forces of 28 kN; the
  base solve's own out-of-balance is 2.5e-5.

## Evidence

- Switch-off: `parity-check.mjs --cl-a1-only` on main (worktree at 855dacb) and on this branch,
  237 cases (R50 report cases plus "Fill from R50" for every NPS): 0 hash differences.
- Parity, full corpus (`parity-receipt.json`, 237 cases):
  - 153 R50 report cases: all converge in both codes and agree. annulus, split, normal, local and
    joint (123) are bit-identical; friction and vector agree within 2.5e-10 relative (vector-2 is
    NEAR_ZERO, see above).
  - 84 "Fill from R50" cases: 58 converge in both and agree. 26 do not converge in CL-A1's own solver
    (normal 1, friction 10, vector 15), on main as well as here. In 17 of them both codes stop at the
    same step and what they solved agrees. In 9 they stop in different places: fea-core converges and
    CL-A1 does not for friction NPS 10 and vector NPS 18 and 42; both stop, at different steps, for
    vector NPS 10, 12, 14, 16, 20 and 24. There is no case where only CL-A1 converges.
  - These are reported as NOT_CONVERGED, never as a result. A solve that stops is not a result, and
    two Newton solves near their iteration cap can stop in different places.
- Quick corpus (`parity-receipt-quick.json`, 17 cases, run by the test): IDENTICAL 13, PASS 2, NOT_CONVERGED 2.
- Existing CL-A1 tests: same results as main. `cl-a1-r04c..r09` fail on main and here alike (they need `CL_A1_EMP03_SOURCE`).
- `node --check` passes on every `cl-a1/*.mjs`.

## Not done / open

- CL-A1's friction and vector checks do not converge on most "Fill from R50" trial inputs (sizes up to NPS 24 for vector). This is existing behaviour on main, not changed here. It may come from the trial values that stand in for the missing inputs.

- Not tried in a real browser: the panel, the module worker and the receipt download are tested only on a fake DOM.
- `.github/workflows/cl-a1-integrated-case.yml` does not run the new test. Adding it is a workflow edit and needs the owner's OK.
- The full parity corpus takes several minutes; the test runs only the quick corpus.

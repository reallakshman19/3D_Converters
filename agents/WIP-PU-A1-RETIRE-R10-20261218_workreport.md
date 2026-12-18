# PU-A1 — retire R10's duplicate solvers; fea-core is the only solver

## 0. Mission control
- Branch feat/pu-a1-retire-r10-solvers from main 7673b3e. Target: main. Draft PR; no merge without the owner's yes.
- Owner instructions (Dec 18 2026): "Start R10 retirement"; on the one gap found (PL installed-state transfer): "Port into fea-core". Standing: "independent solvers (if required copy), do not focus on <5% improvements".
- fea-core source: reallakshman19/Advanced_Analysis PR 262 (draft), commit 7cc1267a37730616557b05977adb2aca02322b1a, packages/fea-core 0.6.0 (installed-state transfer, createUBoltModel/appView, run progress, corotationalBeam2D export). Vendored as fea-core/0.6.0-7cc1267 and pinned. PR 262 has to merge before or with this PR.
- No workflow files changed.

## 1. What changed on the page (pu-a1-r10.html)
Before: four copies of R10 solver code ran or sat in the page: the R10 worker (rg-worker-source), a main-thread RG copy, the PL worker's own copy (pl-worker-source), and two PLReplay copies; fea-core ran only as an opt-in shadow check.
After:
- rg-worker-source = the fea-core bundle (generated block, `FEA-CORE-PU-A1-BUNDLE:BEGIN/END`) + PU-A1's own app code (input checks, design screens, path audits, warnings, result tables). RGSolver.run, model, sectionChecks, carrierAudit, transverseSeat keep their names and result fields.
- Main thread gets RG and PLReplay by evaluating rg-worker-source (no second copy).
- PL worker = rg-worker-source + pl-math-source + pl-coupled-source; pl-worker-source and both PLReplay copies removed. PLReplay is a thin wrapper over fea-core's installed-state signature/receipt/check.
- Shadow checkbox, parity panel and rg-fea-core-shadow-source removed (nothing left to shadow).
- Page is 140 KB smaller (1 687 149 → 1 546 648 bytes).
- Results carry `engine: {solver:'fea-core', bundle, adapter}`.

## 2. Evidence
- parity-check.mjs rewritten: frozen R10 (pu-a1-fea-core/r10-reference.html, copied unchanged from 7673b3e) against the page.
  - 31 U-bolt cases: 28 PASS, the same 3 known FAIL as before (seat-progressive-opening-1deg, -small-opposed, -small-unequal; owner decision Dec 16). Falsifiers still fail as they should.
  - 40 preload paths (rigid/flexible × no seat/coupled/progressive/ring × target/turn/unknown, plus RG replay unchanged and changed): all PASS. R10 receipts replay on the page (saved files keep working).
  - `--check` reproduces the committed receipt byte for byte.
- common-fea receipts (12): all pass. Three that probe R10 internals by string injection (seat-axial, seat-interoperability, progressive-displacement) now run on the frozen R10 reference; outputs identical to main. Five that compared an old R10 commit with the page bit for bit (scaling-cross-app, friction-contract, coupled-mechanics, terminal-biaxial, progressive-seat) now use the R10-to-fea-core parity limits; differences seen were round-off (about 3e-5 N on the 2000 N preload in the scaling fixture). history-verification passes; its checkpoint verification keys are now fea-core's (coordinates/force/residual/sameActive).
- pu-a1-external: bundle check PASS (mechanism-verification.js updated to match the page: `screens` boundary, `RG.beam`). mechanism (59/59), cast-steel (38/38), annulus and accuracy-reconciliation outputs identical to main.
- Falsifier agents b1, b1r, b2: same pass/fail; only Newton-residual round-off (e.g. 0.00435 → 0.00542 N·mm residual moment). b3, b4, b5: byte-identical (they exit 1 on main too). b5b-preload: fixed to build the PL worker from rg-worker-source; same results within 1.6e-6 N·mm.
- sync-pu-a1.py PASS (solver blocks counted as moved to fea-core). build-fea-core-bundle.mjs `--check` and `--check-inline` PASS.
- Not run: any real browser (Playwright is not installed in this environment; installing it needs the owner's yes). Page scripts compile and every element id the code looks up is the same set as on main.

## 3. Item register
- RISK-001 Saved R10 history checkpoints do not resume: the page rejects them with "Checkpoint schema or driver version differs" and runs from the start. Checkpoints saved on this version resume.
- RISK-002 Pin is unmerged Advanced_Analysis PR 262.
- RISK-003 No browser run of the page.
- RISK-004 tests/engineering-pua1-workspace.test.mjs tests 3 and 5 fail; they fail on main too (pinned hash and docs mirror are from Dec 14). docs/ copy of the page not rebuilt, as in PRs 470 and 475.
- RISK-005 Method links pinned to commit fe86cd0 still point at R10 source lines.
- OWNER-001 Frictionless cases: the "peak" step is picked by |contact_Nmm| ~1e-11 noise (pre-existing R10 behaviour); not coded (<5% rule).
- OWNER-002 First-touch seat rounding in the two small-tilt progressive cases (installation work differs by ~0.3 N·mm of ~374); not coded (<5% rule).
- DEC-001 Frozen R10 copy kept only as a test oracle ("if required copy"), not loaded by any page.

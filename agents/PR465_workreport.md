# PR465 — prepopulated benchmark workbench

Base: `8a572fae1b91634bf54e0de81f0b87899fbf1c92`. Branch: `feat/fea-benchmark-workbench`.
Scope: standalone top-level Engineering tab for replay, not a replacement for either assembly model.
Engineering authority: immutable benchmark inputs and references; existing production CL-A1 annulus and existing PU-A1 conditional 2D research solver remain unchanged; no CAESAR, assembly-capacity, or code compliance claim.

## Checkpoint and file ledger
- Root and Pages `core/engineering-tabs-extension.js`: one lazy tab registration; old Engineering Calculations route unchanged.
- Root and Pages `converters/engineering-calculations/fea-benchmarks/`: frozen catalog, controls, geometry schematic, separate existing-solver workers, receipt generation, scoped styles.
- Pages `supports/pu-a1-external/annulus-elasticity.js`: byte-identical copy of its existing root counterpart. Required by the Pages workbench's classic worker. No constitutive changes.
- `tests/fea-benchmark-workbench.test.mjs`: independent Lamé oracle, six original cast-ring selections against original published records, all 12 against prior research receipts, immutable copy, missing input, zero-reference and mirror checks.
- The checked original root and Pages registration files were backed up before editing. No protected refs or workflows changed.

## Evidence and limits
The seven case definitions are bundled: one controlled, analytic CL-A1 pressure case and six conditional published cast-steel ring cases from PU-A1. Published readings use the 1,000 lbf baseline, distinct inner/outer spread and explicit B-75000 post-unloading note. The ±10% indication for the research values is not a physical pass; 3/12 within target. The first slice draws the case/load schematic and does not yet present a mesh or solved field. User editing creates a what-if and invalidates current results.

## Remaining checklist
- [x] Original-case binding and non-destructive top-level tab.
- [x] Independent numerical oracle and original-source custody checks added.
- [x] Registrar + real workers browser replay in cloud Chromium: all 7 cases in root at 1120 px and Pages tree at 390 px, with receipt export, what-if invalidation, restore, blank input and stale-worker isolation.
- [ ] Full application entry and Windows Chrome acceptance are not verified.
- [x] B2: split clamp and normal contact, six controlled fixtures, real solver mesh and normal-pressure profile.
- [ ] Extend catalog and adapters to the four remaining analysis modules using known fixtures and story-specific quantities.
- [x] Split/contact: actual undeformed mesh and interface pressure where the installation state is determinate.
- [ ] Extend computed-field displays to remaining module outputs; the annulus pilot still shows a schematic.
- [ ] Reconcile zero-cap friction tangent before shared adoption.
- [ ] Record matched physical evidence separately from analytical and conditional cases.
- [ ] Exact-HEAD independent review. Owner-only merge/deploy/default decisions.

5/5 focused Node tests passed. Browser reproduction: `FEA_CHROME_CHANNEL=chrome python agents/fea-benchmark-workbench-browser.py` with installed Chrome and Python Playwright (PowerShell: set `$env:FEA_CHROME_CHANNEL='chrome'`). Install dependencies if absent; keep Windows test caches and outputs on D: per the project preference. This harness mounts the production Engineering registrar; it is not whole-app live verification.

EXACT_NEXT_ACTION: run the 13-case browser suite in installed Windows Chrome, then add circumferential-friction and combined-slip fixture selection. Preserve normal input basis and distinguish production reinstallation from installed-state transfer. Do not copy the display pressure profile into solver state without a tested contract.

## B2 — split clamp and installation contact

- Existing CL-A1 `solveSplit` and `solveContact` unchanged. Catalog v2026-12-16.2: 13 cases total across three modules.
- Two split cases independently verify pressure resultant and signed cut moments. Upper guide reaction for the unequal split is **−3.2877 kN Y** and **+593.75862 N·m Z**. These are guide reactions under prescribed face loads, not installed bolt forces.
- Four normal-contact cases: symmetric, unequal shortening, unloaded/open, and segment integration. Symmetric spring reactions are **27.971 kN per side** on the nodal trial. Unequal shortening gives **30.824 / 25.118 kN** left/right. Unloaded open split shows zero contact and spring force **and** an indeterminate rigid vertical mode; no solved mesh/pressure plot shown. These are controlled numerical results, not field ratings or additional ±10% physical scores.
- Falsifiers: signed equilibrium and work balance, unilateral gap law under nodal and segment integration, zero tensile contact, open-state suppression, null-reference coercion, wrong-module options, stale results on switch, and receipt profile/integration provenance.
- Local validation on exact changed files: **8/8 Node tests**, browser harness **13/13 root at 1120 px and 13/13 Pages tree at 390 px** using cloud Chromium and the real tab registrar/workers. Windows Chrome and full production app/deployment not verified.
- Commit ledger: catalog and module filter; input fields/worker routing; installation fixtures, reducer and mesh/profile rendering; test and mirror updates. Archived pre-edit local copies through repository backup utility. No protected ref, solver implementation, design template, workflow, or default changed.

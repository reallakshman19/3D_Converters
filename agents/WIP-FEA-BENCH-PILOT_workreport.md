# WIP-FEA-BENCH-PILOT — prepopulated benchmark workbench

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
- [ ] Exact-build browser verification including native Windows Chrome and 390 px behavior.
- [ ] Extend catalog and adapters to six remaining analysis modules using known fixtures and story-specific quantities.
- [ ] Add actual mesh / computed-field displays by solver output support.
- [ ] Reconcile zero-cap friction tangent before shared adoption.
- [ ] Record matched physical evidence separately from analytical and conditional cases.
- [ ] Exact-HEAD independent review. Owner-only merge/deploy/default decisions.

EXACT_NEXT_ACTION: run `node --test tests/fea-benchmark-workbench.test.mjs`; then serve static root and docs builds, select and run all seven cases through the new Engineering tab. Falsify stale worker results, inner/outer exchange, missing-field carryover and false physical passes. Verify in Windows Chrome before any user acceptance claim.

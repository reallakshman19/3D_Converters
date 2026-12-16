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
- [x] B3: rotational and combined-slip modules from named normal-contact installations, including positive open-sample falsifiers.
- [x] B4: local structure and joint geometry, including ten controlled fixtures. All seven UI modules now populated.
- [x] Split/contact: actual undeformed mesh and interface pressure where the installation state is determinate.
- [x] Local/joint: solver mesh, explicitly scaled deformation, and element-mean von Mises field.
- [ ] Annulus still shows a model schematic; expand genuinely available fields without inventing PU-A1 field data.
- [ ] Reconcile zero-cap friction tangent before shared adoption.
- [ ] Record matched physical evidence separately from analytical and conditional cases.
- [ ] Exact-HEAD independent review. Owner-only merge/deploy/default decisions.

5/5 focused Node tests passed. Browser reproduction: `FEA_CHROME_CHANNEL=chrome python agents/fea-benchmark-workbench-browser.py` with installed Chrome and Python Playwright (PowerShell: set `$env:FEA_CHROME_CHANNEL='chrome'`). Install dependencies if absent; keep Windows test caches and outputs on D: per the project preference. This harness mounts the production Engineering registrar; it is not whole-app live verification.

EXACT_NEXT_ACTION: implement an editable Normal Contact case and explicit Normal Contact → Rotational Slip input handoff. Do not label it an installed contact-state transfer unless the receiving solver actually consumes that state. Continue isolated Windows Chrome verification; use a safe path-based projection of the exact commit because native whole-tree checkout encounters a Windows-invalid archived path.

## B2 — split clamp and installation contact

- Existing CL-A1 `solveSplit` and `solveContact` unchanged. Catalog v2026-12-16.2: 13 cases total across three modules.
- Two split cases independently verify pressure resultant and signed cut moments. Upper guide reaction for the unequal split is **−3.2877 kN Y** and **+593.75862 N·m Z**. These are guide reactions under prescribed face loads, not installed bolt forces.
- Four normal-contact cases: symmetric, unequal shortening, unloaded/open, and segment integration. Symmetric spring reactions are **27.971 kN per side** on the nodal trial. Unequal shortening gives **30.824 / 25.118 kN** left/right. Unloaded open split shows zero contact and spring force **and** an indeterminate rigid vertical mode; no solved mesh/pressure plot shown. These are controlled numerical results, not field ratings or additional ±10% physical scores.
- Falsifiers: signed equilibrium and work balance, unilateral gap law under nodal and segment integration, zero tensile contact, open-state suppression, null-reference coercion, wrong-module options, stale results on switch, and receipt profile/integration provenance.
- Local validation on exact changed files: **8/8 Node tests**, browser harness **13/13 root at 1120 px and 13/13 Pages tree at 390 px** using cloud Chromium and the real tab registrar/workers. Windows Chrome and full production app/deployment not verified.
- Commit ledger: catalog and module filter; input fields/worker routing; installation fixtures, reducer and mesh/profile rendering; test and mirror updates. Archived pre-edit local copies through repository backup utility. No protected ref, solver implementation, design template, workflow, or default changed.

## B3 — signed rotational and combined slip

- Catalog v2026-12-16.3: 25 cases, five analysis modules. Ten service histories and two named additional normal-installation cases.
- No existing numerical kernel, assembly design defaults, workflow or live deployment changes. Both slip kernels recompute the exact selected normal installation; the tests compare all initial contact forces and both bolt reactions with the separately solved normal case.
- Rotational reversal, zero friction, partial contact, a retained-last-accepted low-closure run, and unresolved open split. Combined: rotation-only parity with the scalar history, axial-only, mixed reversal, partial contact, unresolved open split.
- Independent checks: signed reversal, zero-friction torque and dissipation, generalized force/reaction balance, one vector Coulomb capacity per point, no tangential force at actual open samples in either partially open path, and distinct states for unexercised/no accepted result. The low-closure solver stops before completing the history; this is preserved and shown as unresolved. No tolerance/default change conceals it.
- Workbench shows signed torque/rotation, axial force/displacement where applicable, and inspectable per-increment contact map. Export includes the accepted/rejected step history and contact witnesses. No physical validation or transfer of saved slip state claimed.
- Validation: 9/9 focused Node tests on the exact changed files. Browser registrar and workers: 25/25 at 1120 px root and 25/25 at 390 px Pages mirror. Still no Windows Chrome, whole deployed app, or live deployment claim.

## B4 — local structure and joint geometry
- Catalog v2026-12-16.4 now has **35 cases in seven modules**. New: five rectangular-strip cases (ear, web, axial weld, signed reversal and combined end actions) and five joint cases (centered/eccentric prescribed hole bearing, tapered gusset/reversal, bonded fillet).
- Existing CL-A1 local and joint solvers unchanged. Cases are independently applied end actions and prescribed bearing, not loads inferred from PU-A1 or the full clamp assembly. Hole trials explicitly use existing circular boundary integration so the half-cosine bearing resultant is independently checkable; not elastic pin contact. Bonded fillet is not a strength/fracture prediction.
- Ten force/moment balances checked against independent applied forces, levers, and a separate midpoint pressure integration. Eight nonzero deflections checked against beam theory, including independently integrated variable-section compliance; largest discrepancy **3.6922%**, positive gusset case (0.0480756 mm hand calculation vs 0.0498507 mm FEA). This is analytical comparison, not measured validation or the ±10% physical acceptance target. Peak Gauss stress remains unscored and is shown separately from element-mean contour. No hidden reuse of a different reaction as an expected value.
- Preview exposes solver mesh, amplified deformation with actual nodal movement, and element-mean stress and legend. Invalid hole/strip dimensions are refused; receipts contain source, applied inputs, signed results, and numerical diagnostics. Root/Pages parity checked. No main, solver defaults, design templates, deployment, or workflows changed.
- Validation: 11/11 focused Node tests. 35/35 cases and UI falsifiers using real workers and the Engineering tab registrar in cloud Chromium at 1120 px root and 390 px Pages; Windows Chrome, end-to-end production shell and field validation remain unverified.

## Practical-use revision — Pipe Ring
Owner clarified the workbench is for engineering analyses, not just benchmark replay. The Engineering navigation now says **FEA Workbench** and enters Analysis first. Benchmarks are an explicitly separate view with all 35 fixture journeys retained.
- Blank real analysis with required-field indications, explicit zero via Not applied, selectable mesh preset or manual mesh, 2D internal/external pressure or conditional diametral platen loads. Derived ID is shown without substituting nominal wall. Existing CL-A1 Q4 and PU-A1 research kernels remain unchanged; the pressure adapter returns a real mesh, deformed shape, element-mean stress field and radial stress profile. Platen mode reports the separate inner/outer loaded and transverse diameter changes; no field or support-capacity claim.
- Optional outside diameter from the existing screened PipeData database (one bundled NPS 4 record) or versioned CL-A1 source-library JSON. Only OD is applied, never wall, material, torque or preload. Optional saved CL-A1 R02 design and explicit band pull reuses the existing transfer. It applies actual geometry and entered elastic properties/bore pressure only. Fields copied from a replaced design clear if unavailable; independent overrides are not silently replaced by defaults.
- New, save/open editable case JSON, editable benchmark copy, run/cancel, and separate results JSON. Stale results remain visible but cannot export as current. Case and result payloads are distinct. No solver default, workflow, merge or deployment change.
- Exact local verification: 15 focused tests plus cloud Chromium root and Pages workbench journeys, including blank-input rejection, record-to-OD only, save/reopen, edit/rerun, stale export suppression, CL-A1 pull, pressure and platen, and all 35 benchmark cases. The new Analysis path covers Pipe Ring only; the other six modules remain available under Benchmarks and in their existing design tools.


## Editable analysis: drawing-first Pipe Ring

- [x] Desktop drawing and input inspector share one workspace; phone widths stack the drawing first. Geometry updates from the typed values without invoking the solver.
- [x] Bidirectional linking: OD, actual wall and conditional loaded width select their input. Derived bore selects OD and links both OD and wall. SVG callouts support keyboard activation; missing or invalid values cannot fabricate a bore.
- [x] Catalog OD, explicit design imports and manual entries still use their original rules and source labels. Solved fields are separate from setup; editing makes the previous results stale.
- [x] Browser acceptance now covers callout focus, typing, invalid wall, measured SVG bore geometry, no callout overlap, resizing, side width, catalog import, and identical exported numerical fields before/after save/reopen for the same inputs. Regression suite covers all 35 existing benchmark fixtures in each static root. No solver or case-schema changes.
- [x] Installed Google Chrome 159.0.8154.59 on Windows: exact application commit `92ea9c9329153589e4a50a0c08398f872824404d` passed the editable path, 35 fixtures and falsifiers at 1120 px (root) and 390 px (`docs/`). Used the real Engineering registrar with a local harness and isolated test files on D:. Separately, 15/15 Node tests and both cloud Chromium browser runs passed.
- [x] Applied linked drawing controls to editable Split Clamp and Normal Contact; see below.


## Editable Split Clamp and Normal Contact

- [x] Three real analysis choices in the Workbench. Both additions start blank, run on existing production workers, and save editable cases separately from numeric results. Printing a benchmark comparison is not a substitute for running the selected case.
- [x] Shared SVG textbox binding. The radial gap is calculated from clamp free inner radius minus pipe outer radius (negative means interference); the explicit free split clearance and independent signed left/right closure inputs are separate. Line leaders cannot cover textboxes or other callouts.
- [x] Split Clamp: prescribed inner/outer clamp pressure and signed cut-face forces. An optional independent pipe pressure trial runs the existing pipe kernel, not installed contact. Normal Contact: explicit fit, closure, material, stiffness and integration settings, then calculate the mesh, pressure profile and installed bolt reactions. An unresolved open case exports diagnostics only and never shows solved contact pressure. Neither module asserts physical capacity.
- [x] Optional versioned catalog pipe OD and explicit saved CL-A1 design-band import use the existing transfer. Catalog OD is converted to a radius and never invents bore, grade, or installation conditions. No torque-derived closure, empirical service-pressure substitution, material or mesh defaults are introduced.
- [x] Tests cover exact prescribed-input parity for 8 split/contact fixtures, independent force and moment equilibrium through the live UI, independent pipe pressure result, signed unequal closure, SVG linkage, design import, save/reopen, stale export suppression and unresolved open contact. Root and Pages assets stay mirrored.
- [x] Installed Google Chrome 159.0.8154.59 on Windows passed the purpose selector and both editable clamp workflows at 1120 and 390 px on exact application commit `329e2d99f55c08d20335846f6434d9cb9be6c107`. The preceding all-module Windows run did not complete: a structural benchmark receipt button timed out after the solve. The full cloud browser suite passed all 35 fixtures at both widths before the purpose-only layout change; the targeted purpose/clamp rerun passed both widths after it.
- [x] Added editable Rotational Slip and explicit handoff; see below.


### Purpose-first selector
- [x] Describe each method as a user question before the diagram. Split Clamp starts with known pressures/forces and reports their reactions; Normal Contact starts with fit/bolt closure and reports seating/contact pressure and calculated bolt forces. Explicitly distinguish both from slip or proof of adequacy.
- [x] Browser tests check that switching the method switches its purpose and limits.


## Editable Rotational Slip
- [x] A purpose-first entry explains that known or prescribed pipe twist is the input, reaction torque and first sampled sliding are outputs, and the result does not certify holding torque or address axial slip.
- [x] Open Normal Contact from an empty rotation case. A current, resolved nodal installation with positive normal contact can be transferred directly or from its saved result. Stale, unresolved and segment-integrated results do not transfer. The existing solver rebuilds contact from the copied inputs; the original total contact and both bolt forces must match the rebuilt values before any rotation figures or export are accepted.
- [x] No friction or history settings are assumed. Signed absolute rotation steps are explicitly entered. The existing solver worker is unchanged. An incomplete run shows and exports only accepted steps and diagnostics, and a zero-friction case is identified separately.
- [x] Model and browser falsifiers cover missing/invalid input, segment and open installation, stale handoff, asymmetric handoff data, six-step signed reversal, zero friction, saving and reopening, and withholding both plot and export when a rebuilt bolt force differs from the reference. Root and Pages files remain mirrored.
- [x] Installed Google Chrome 159.0.8154.59 on Windows: exact application commit `112dd08d0684f90f493f4fd8c8b42d30f21a26f2` passed the focused installation, reversal, friction-off, mismatch and accepted-prefix workflow at 1120 px (root) and 390 px (Pages). Cloud Chromium passed the complete browser suite with all 35 existing fixtures at both widths; focused Node suite passed 20 checks.
- [x] Extended the verified installation receipt to Combined Slip.


## Editable Combined Slip
- [x] Use a resolved, current nodal Normal Contact result, directly or from a saved result. Combined and twist-only cases remain independent, with distinct case and result schemas. The vector solver rebuilds contact and the app checks all three installed forces before displaying service results.
- [x] Enter signed, absolute pairs in order: twist in rad, axial movement in mm. Use comma-separated rows or paste two tab-separated columns. No friction values or motions are assumed. Bounds come from the existing solver; both directions share one contact-point friction limit.
- [x] Show the first sampled pair with sliding, signed axial force and torque, both curves, a contact map and highest local use of the shared limit. That percentage is not a safety factor. Partial history exports retain only accepted steps and identify the unresolved pair.
- [x] Tests cover paired parsing/units and bounds, mixed reversal against the shared vector limit, pure axial and zero-friction controls, nodal transfer, mismatch and stale case rejection, the low-closure accepted prefix and failed motion pair, save/reopen, and both static roots.
- [x] Installed Google Chrome 159.0.8154.59 on exact application commit `28e43062a343e2d054f886b452c1f9a4128608de`: paired reversal, resultant friction cap, axial-only, zero friction, mismatched installation rejection and low-closure accepted-prefix export passed at 1120 px (root) and 390 px (Pages). Cloud Chromium passed the complete 35-fixture suite at both widths; 22 Node checks passed.
- [x] Added the same-joint operating comparison below.


## Compare checks for one installed joint
- [x] Added an operating view beside Analysis and Benchmarks. It reads the latest production runs: installation seating forces, twist-only sliding and combined sliding. A result that is stale, failed, still running or incomplete cannot enable the paired step table; an incomplete result is shown only over its accepted prefix.
- [x] Require the same applied installation inputs and three reference forces, all three current completed runs, identical friction settings, and the exact signed twist history in order. Only then show matched step reactions, with axial movement and signed torque/force separately. Zero friction is not slip onset; zero axial movement is explicitly a control. Trial output is not a holding-load rating, design-code check, or validation against a physical test.
- [x] Explicitly copy the Combined Slip installation, friction settings and twist column into Rotational Slip. The accepted combined run stays intact; no automatic solve and no changed defaults. Existing unsaved work is protected by the normal replacement confirmation.
- [x] Numerical evidence: 25 Node checks, including the real zero-axial control (6/6 signed steps, matching sampled sliding-node counts, torque difference less than 0.0001 N·m, no axial reaction). Model falsifiers reject changed installation and reference, all three changed friction settings, reordered twist, stale/partial runs and nodal-reference mismatch.
- [x] Browser replay on both static roots: all 35 legacy fixtures and editable workflows passed in cloud Chromium before the final spacing-only refinement. The exact application assets then passed focused Chromium comparison at 1120 and 390 px, including all six exported moment/force rows checked against the UI and rejection of stale results, altered friction/installation and different twist history. In the controlled matched fixture, sampled sliding appeared at step 3 under twist alone and at step 2 with combined motion; peak absolute combined axial reaction was 32,864.08 N. This is numerical replay, not a physical benchmark.
- [x] Installed Google Chrome 159.0.8154.59 on Windows matched both desktop 1120 px (root) and phone-width 390 px (Pages) workflows on application commit `d2530d96c018711c65607cd1c3fb98aaeea6846c`. The local HTTP runner used an enlarged loopback connection queue; no application code or browser settings changed. No merge or deployment.
- [x] Added editable Local Structure for known ear/web loads, documented below.

## Editable Local Structure: ear and web strips
- [x] Added a purpose-first Analysis choice using the existing CL-A1 local-strip worker. Users choose ear or web, enter explicit rectangular geometry, elastic properties, signed tip actions and mesh counts, and inspect reactions, displacement and elastic stress. Fixed-root and signed local directions are stated. No load or numerical default is assumed. The SVG updates without a solve; dimension and load callouts focus and highlight the matching fields, including by keyboard.
- [x] Reused the existing saved CL-A1 design transfer: selected ear maps root-to-bolt length, in-plane thickness, out-of-plane root width and recorded modulus; selected web maps the entered section dimensions only, with free length and material independent. No whole-assembly load, pressure, torque, weld allowable, or pipe catalog surrogate is copied. Sources and manual overrides are visible; missing dimensions are not invented. Copying an example imports editable inputs only.
- [x] Current worker output supplies mesh/deformation/stress, signed root forces and moment, tip movement, and calculated-minus-reference values. Hand checks are elementary statics and axial/bending estimates; stress near the root/corners is mesh-sensitive. This is not a bolt-hole, weld, or assembly capacity check. Case/result schemas are separate; edited results are stale and unexportable until rerun.
- [x] Numerical falsifiers: invalid or blank required fields, explicit zero, prohibited region, out-of-range geometry, source mapping by region and missing values, signed reversal, width scaling, zero load, energy balance, and mesh refinement. 29 Node tests passed. Four production ear/web fixtures checked against independent beam estimates and statics. For signed ear case CL-LOCAL-4: FEA −0.379915 mm vs elementary beam −0.380952 mm (0.27% absolute relative difference); signed root moment +120,000 N·mm. No physical-validation claim.
- [x] Both static roots passed the 35-reference-case cloud regression and editable Workbench journeys. Exact application commit `6da4d0560bfc6a5444c10ced31245f4c698cb6c5` passed focused local strip tests in Chromium and installed Windows Google Chrome 159.0.8154.59 at 1120 px (root) and 390 px (Pages). Verified both regions, keyboard/mouse field linking, geometry prefill with independent loads, signed equilibria, plots, save/reopen and withholding stale result export. No solver defaults changed; no merge or deployment.
- [x] Added the Joint Geometry analysis documented below.

## Editable Joint Geometry
- [x] Added independent fixed-root perforated ear and tapered gusset cases with live linked SVG dimensions, signed local end actions, editable case files and separate result receipts. CL-A1 saved design prefill uses the existing joint adapter for hole/plate geometry and recorded ear modulus only; unsupported dimensions and loads stay independent. Benchmark examples copy inputs only.
- [x] Bolt-hole paths are mutually exclusive: circular half-cosine prescribed bearing traction with an independent integrated wrench, or solved linearized frictionless elastic pin contact with explicit pin-core travel and settings. Pin contact applies zero prescribed bearing pressure; no friction, pin force control, or assembly behavior is inferred. Unresolved pin runs export diagnostics only, not a stress/displacement field.
- [x] Actual check: eccentric prescribed bearing produced fixed-root moment −28,089.465 N·mm, agreeing with signed hand equilibrium within 0.02 N·mm. The controlled pin at 0.05 mm radial clearance produced no contact or hole force at 0.02 mm travel; 0.15 mm travel solved to 15 active contact points and +72,804.145 N hole force in plate +X. One allowed update withheld the field. These are numerical controls, not physical validation or resistance limits.
- [x] 33 Node checks passed, including inadmissible hole, exclusive loading, reverse gusset load, independent taper/beam reference, signed wrench, separated/engaged/unresolved pin, and source custody. Existing solver defaults and mechanics kernels unchanged.
- [x] All 35 reference cases and the editable journeys passed in cloud Chromium at 1120 and 390 px. Exact application commit `3aa2860d8714b31be7926a394f14b48ec8519862` passed the focused bolt-hole, tapered gusset, travel-controlled pin, nonconvergence, source-prefill, and save/reopen tests on both roots in cloud Chromium and installed Windows Google Chrome 159.0.8154.59. No merge or deployment.
- [x] Audited all seven editable checks; added an Evidence view and a per-output report.

## Evidence audit
- [x] [Per-output audit, original sources and six measured-versus-calculated rows](PR465_evidence_audit.md). Classified 13 analytical, 16 controlled numerical and six conditional measured catalog replays. Only the two historical cast-steel rings supply observed values to this Workbench; no matched full assembly test or published FEA comparison is wired in.
- [x] Rechecked the original pages and independently replayed the unchanged solver. Only 3 of 12 diameter-spread readings were within ±10%; largest absolute relative discrepancy was 28.86%. Excluding the post-unloading observation gave 3 of 10. Both original source pages now resolve from the corresponding catalog records.
- [x] The Evidence view has seven module entries, explicitly separates comparisons from gaps, links the primary ring data, and opens the selected analysis without changing stored cases or gating calculations. 34 Node checks passed, including original page binding and Lamé stress profile verification; no solver or design default changes.
- [x] All 35 catalog replays and the editable journeys passed cloud Chromium at 1120 and 390 px. Exact application commit `481137ab526564322369dec882b5ad4ebecaf5a0` passed the Evidence view in installed Windows Google Chrome 159.0.8154.59 at both widths, including seven entries, both source locators, gap text and navigation back into Analysis and Benchmarks. No merge or deployment.
- [x] [Screened Normal Contact measurement sources](PR465_evidence_audit.md#normal-contact-source-screen-bolt-force-versus-closure): no matched public installation trace qualified; no new benchmark or change to the solver.
- [ ] Await independently measured shortening, signed split motion and retained bolt force at the same installation steps before physical correlation. Highest-priority acquisition lead: SMiRT-21 paper 696 original channels.

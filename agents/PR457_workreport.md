# CL-A1 R02 — PR457 work report

## 0. PR Mission Control
|Field|Current state|
|---|---|
|Mission|Independent clamp shoe installation, contact, structural mechanics and source reconciliation|
|Source|Owner-approved R02 audit; CL-A1 only, no PU-A1 dependency|
|PR|#457 draft, open; no merge|
|Branch|feat/cl-a1-coupled-mechanics-r02|
|Base|8a4207aa2a02eca79b338548432a60238e2952f3|
|Production checkpoint|EMP-02 corrected explicit plate section and modern source audit; parent 6dd096884ce317e764006178a7636e03a674ece8|
|Current stage|EMP-02 corrected axial audit and geometry-based normal stress implemented and validated; actual bending/weld topology unresolved|
|Last completed stage|EMP-01 usable original arithmetic; EMP-02 corrected axial/source and general plate verification|
|Engineering status|16 corrected source rows/64 independent arithmetic checks; 12 plate cases/144 checks; 15 native files, 6 new mutations, 17 isolated browser checks. No actual geometry/field approval.|
|EXACT_NEXT_ACTION|EMP-03 audit 20 drawing and 52 OD variants, actual plate/weld source geometry and independent empirical checks; FEA paused, 2D not shell.|

**Handover in 60 seconds:** Owner directs technical correction of erroneous XLSX rather than fitting cached answers. EMP-02 reads exact original OOXML, 16 records with 1008 cell observations and 232 errors; identifies 5 axial capacity differences, 4 combined denominator differences, 8 classification conflicts and 1 wrong vertical load. Recomputed recorded-area axial screen and exact unrounded moment; no invented plate geometry or overall capacity. New explicit rectangle-union geometry derives centroid/inertia and signed normal stress; 144 independent checks, 64 source arithmetic checks, 15 native test files and 17 isolated Chromium. Next source geometry/applicability audit, FEA paused. No merge.

## 1. Mission and engineering intent
Deliver actual preload/contact compatibility, not a fixed correction factor. Compare membrane versus local frame and eventually an independent nonlinear shell/solid solver. No hidden physical inputs, no gate or universal torque, no PU-A1 or PG-B2 inheritance, no merge. Keep private drawing variants and historical input provenance explicit. 
The two-dimensional local formulation uses an elastic frame and convex tension/compression spring energy, active contact, Newton steps and line search. Bolt axes have explicit radial eccentricity. Contact foundation stiffness is an explicit input, not a predicted pipe-shell constitutive model. Support arc is clamped; the closest mesh node is used if no node lies in the requested arc. Force-controlled installation checks moment equilibrium of an entirely free half; only a zero-energy rotational gauge is removed for balanced force targets, and gauge reaction is checked. Unbalanced prescribed tightening returns targets and warnings, not pressure. Service transverse loads are absolute band loads or prescribed displacements; installation centre is fixed. Independent bands do not enforce a common pipe deformation. Two-station distribution matches force and bending moment statically, not an elastic 3D compatibility solution.

## 2. Mission status
|Work item|Priority|Status|Stage|Evidence|
|---|---|---|---|---|
|CL-01B source import/reconciliation|P0|VALIDATED|B1|20 drawing rows, 52 OD records, 18 torque rows, 108/108 comparisons, explicit selection and provenance|
|CL-01B actual CL-S1/S2 assembly|P0|IN_PROGRESS|B1|20 drawing rows transcribed; referenced shoe drawings absent, installed bolt topology and torque basis unverified|
|CL-02B reduced membrane|P0|VALIDATED|2|9 initial groups executed; membrane regression replayed|
|CL-02B local curved frame|P0|IMPLEMENTED|3|8 local numerical checks passed; local frictionless radial foundation and asymmetric shortening|
|CL-03B load path|P0|VALIDATED|B4-C/D|Signed section cuts, explicit rigid-joint 3D member connection network with actual achieved station ports, support reactions and optional planar weld groups; actual CL-S1/S2 geometry not received|
|CL-03B independent historical structural reproduction|P0|VALIDATED|B1|9 legacy reconstructions, 126/126 comparisons; 16 modern invalid rows remain unresolved|
|Workspace UI, source import, pressure/deformation, save/export|P0|VALIDATED|B4-C/D|10/10 latest isolated Chromium checks incl. wall controls, explicit connection authoring and exact saved-case roundtrip; host route not executed|
|CL-02B shared beam and vector friction|P0|VALIDATED|B4-C/D|Signed service history, opposed-ear/bolt compatibility, optional continuous modal wall with axial warping; independent reduced-order numerical references, not field or full shell|
|CL-03B toe and ligament screens|P0|VALIDATED|B2|Opposed-ear and common unilateral toe stiffness in same equilibrium; historical local net section/bearing/tear-out screens retained; plate/hole stress outstanding|
|CL-04 independent nonlinear FEA|P1|NOT_STARTED|—|Independent 3D shell/solid contact and local pressure convergence|
|CL-05 physical/envelope|P1|NOT_STARTED|—|No physical tests available|

## 3. Engineering item register
|ID|Type|Priority|Status|Summary|Current PR?|
|---|---|---|---|---|---|
|DEC-001|Design|P0|IMPLEMENTED|Independent CL-A1 workspace and membrane reference|Yes|
|DEC-002|Design|P0|IMPLEMENTED|Elastic local curved-frame active contact as separate mode|Yes|
|DEC-003|Design|P0|IMPLEMENTED|Private browser import only; preserve nominal/historical variants and actual OD|Yes|
|ISS-001|Limitation|P0|IN_PROGRESS|Coupled service stick/slip and beam implemented; local pipe shell bending, installation friction and band axial deformation absent|Yes|
|ISS-002|Mechanics|P0|IMPLEMENTED|Balanced force targets solve; unbalanced free-half moment correctly unresolved without fictitious restraint|Yes|
|ISS-003|Limitation|P0|IN_PROGRESS|Toe support and nominal ligament/bearing/tear-out implemented; opposed-ear/bolt feedback, code interaction and plate buckling absent|Yes|
|RISK-001|Data|P0|IN_PROGRESS|Nine nominal hardware differences, 16 corrected-designation torque comparisons differ, two heading conflicts, historical group/per-bolt basis unresolved|Yes|
|RISK-002|Numerics|P0|IN_PROGRESS|Peak pressure remains mesh sensitive; integrated normal force converges more rapidly|Yes|
|RISK-003|Engineering|P1|DEFERRED|Temperature evolution and actual liner calibration absent|Yes|
|RISK-004|Validation|P0|IN_PROGRESS|Isolated Chromium actual workspace executed; deployed host unavailable due environment navigation policy|Yes|
|QST-001|Data|P0|INVESTIGATING|Actual CL-S1/S2 geometry, assembly restraints and hardware|Yes|
|DEBT-001|Delivery|P1|ACCEPTED|Root and docs runtime mirrored, no workflow changes|Yes|

## 4. Validation
Stage 2: 9/9 numerical groups passed in JS runtime. Stage 3 exact fetched/edited module replay: 14/14 checks passed, including 8 local contact, 3 structural/distribution, 2 integration and 1 membrane regression. Committed Node replay tests; actual Node test runner and Chromium UI NOT_RUN. Existing source data replay executed from actual private R01 HTML, not synthetic replacements. Source historical arithmetic is not field validation.

|ID|Status|Independent expectation / observation|
|---|---|---|
|LC01|PASS|Nonnegative pressure and zero gap-pressure product|
|LC02|PASS|Uneven fasteners in one split: 489.337 + 10489.337 N balances 10978.674 N other split|
|LC03|PASS|Y=1000 N, Z=-3000 N prescribed transverse forces reproduced; residual 2.715e-10 N equivalent|
|LC04|PASS|Zero closure and settlement-induced slack yield zero/negligible contact|
|LC05|PASS|10000/15000 N equal arms: 540000 Nmm free-half unbalanced moment, pressure unknown|
|LC06|PASS|Balanced prescribed 10000 N per split retained after locking with no artificial gauge reaction|
|LC-GF01|PASS|Global support + contact force balance|
|LC-GF02|PASS|Deterministic JSON replay|
|STR01|PASS|10000 N at 20 mm lever, 50×10 mm root: bending 240 MPa, shear 20 MPa, equivalent 242.487 MPa|
|STR02|PASS|Rectangular web Euler closed form 205616.758 N; compression stress 2 MPa|
|STR03|PASS|Stations -250/+250 mm: Y 300/700 N, Z -1000/-2000 N, exact resultant and moments|
|INT01|PASS|Local mode returns calculated grip and two ear screens|
|INT02|PASS|Integrated calculation exact JSON round-trip|
|REG01|PASS|Membrane reference N=2π×10000 N|
|SRC|PASS|20 drawing rows, 18/18 original arithmetic rows, nine cached legacy minima; actual radius and bolt inputs preserved upon selected width/thickness transfer|
|UI syntax|PASS|Exact workspace JS parsed in V8; seven root and Pages runtime file pairs identical at 1b0455e|
|Actual browser UI|NOT_RUN|No exact local file retrieval available|
|Nine historical structural calculation reproduction|NOT_RUN|Cached minima classified, no independent re-derivation|
|Actual field/physical benchmark|NOT_RUN|No physical data|

Mesh sensitivity — 12/24/36 elements per half:
|Elements|Integrated N (N)|Peak pressure (MPa)|
|---|---:|---:|
|12|40993.7835|2.46936|
|24|40559.3108|2.92751|
|36|40412.0170|3.04707|
Integrated normal coarse-to-fine change 1.42%; peak change 23.4% (not converged to 5% objective). Do not claim local peak pressure authority. Source arithmetic: 6 historical 225 MPa criterion exceedances; actual current materials and torque semantics not inferred. NPS 0.5/0.75 have no historical nominal match. DN40 and DN50 attachment governs among cached minima.

## 5. Recovery and next tasks
Production: converters/engineering-calculations/supports/cl-a1/ mechanics.mjs, local-contact.mjs, source-data.mjs, structural-local.mjs, distribution.mjs, workspace.mjs, index.html and identical docs mirror. New modules <300 lines. Tests/cl-a1-r02-*; source replay accepts private R01 HTML path. No PU-A1 or CI changes. 
1. CL-01B: actual CL-S1/S2 visual geometry and 20 size rows, verify UI source import / case roundtrip in Chromium.
2. CL-02B: tangential stick/slip and coupled axial station deformation, 20 size case calculations, explicit local foundation/pipe-shell comparison; retain asymmetric moment diagnostic.
3. CL-03B: nine historical structural cases independently recalculated; six directional loads, local lug bending/prying, net section and base checks.
4. CL-04: independent nonlinear 3D shell/solid contact, 3 meshes, 5 critical + 2 general falsifiers.
5. CL-05: directional capacity envelope and five physical benchmarks + two repeats when available.
No merge without Approved.

## 6. Stage 4 — implementation and evidence (14 Dec 2026)
Commit 1a4e71e: coupled-contact.mjs assembles two local curved-frame models and a three-node elastic pipe beam (axial, two bending planes and torsion). At each interface patch the tangential trial traction is projected onto the disk of radius mu*N; a symmetric fixed-cap tangent solves equilibrium, then outer iteration updates pressure-dependent caps. User enters shear modulus, tangential stiffness, load station, number of increments, numerical limits and relaxation. Friction history is path-dependent and advances only after a converged service increment. Load reference lies between stations. Both bands must describe the same pipe section. Axial movement of clamp bands is assumed restrained. Installation uses the existing radial model; tangential preload history is not solved. No claim of shell/solid contact or unlimited sliding.
Commit d29f824: workspace coupling and traction history views, actual retained fastener and frame response, ear toe and ligament checks. In coupled mode no independent friction limit is returned as a coupled capacity. For partial service, attained band results and full requested structural demand are distinguished. Toe model uses elastic cantilever flexibility with unilateral support: Q=max(0,(Cba*B-gap)/(Cbb+1/ktoe)); prescribed retained bolt force, not a two-ear compatibility solution. Bearing and tear-out use explicit in-plane demand, never inferred from bolt tension. Numerical residual display normalized moment terms by radius (report successor).
 
### Executed validation 
Exact authored kernel V8 replay: 8/8 checks (disk projection, elastic stick, zero cap, six-component equilibrium, positive contact, per-patch Coulomb inequality, zero wrench, station-order invariance). Exact integrated V8 replay: 9/9 checks, overlapping kernel check identified, not 17 independent physical validations.
|ID|Status|Oracle / result|
|---|---|---|
|CF1|PASS|Combined six-load wrench (3000,1000,-3000 N; 100000,250000,100000 Nmm); maximum force component residual 1.64e-11 N, moment 1.11e-9 Nmm|
|CF2|PASS|24 kN axial: full load achieved, seven sliding patches each band, Coulomb inequality within 1e-3 N numerical tolerance|
|CF3|PASS|35 kN axial: partial 0.5 reached, 0.75 failed Newton limit, no false ultimate|
|CF4|PASS|mu=0 axial demand: achieved factor zero, no invented friction|
|CF5|PASS|Toe hand formula with 10 kN bolt load: Q=2504.604 N, root moment=112338.858 Nmm, compression=.025046 mm|
|CF6|PASS|10 mm open toe: Q=0, root moment 200000 Nmm|
|CF7|PASS|Net area 380 mm², bearing area 120 mm², tear area 280 mm²; stresses 10.5263,10,4.2857 MPa|
|GF1|PASS|Actual coupled band forces drive local ear results, no independent fixed-contact capacity mixed in|
|GF2|PASS|Exact JSON deterministic replay|
|Root/Pages|PASS|9 runtime file pairs exact blob SHA equality at d29f824; final residual-display edit mirrored|
|Browser/Node process|NOT_RUN|Chromium and Node available but GitHub raw DNS fails; web retrieval also unavailable. JS exact module replay is not browser evidence.|
|Historical 20 size / nine independent structural cases|NOT_RUN|Source arithmetic replay Stage 3; actual CL-S1/S2 geometry and source load/model definitions not independently reconstructed|
 
### Mesh and increment sensitivity
Same six-load benchmark, 6/12/18 elements per half:
|Mesh|Total normal (N)|Peak band 1 / band 2 (MPa)|
|---|---:|---:|
|6|87592.349|1.7826 / 1.8685|
|12|87838.938|2.4349 / 2.4360|
|18|87225.574|2.7476 / 2.7487|
Total normal 6→18 change 0.419%; peak is NOT converged. Three mesh points not a physical proof. 24 kN sliding: four increments axial displacement .0162684711 mm, eight .0162678974 mm (0.00353%); seven sliding patches per band both. 
 
### Remaining engineering items
ISS-004: frictional installation history and sequential tightening absent. ISS-005: no pipe shell/liner radial compatibility beyond prescribed foundation; beam does not capture ovalization. ISS-006: no opposed-ear toe/bolt elongation feedback. RISK-005: load control near gross slip can become nonconvergent; last converged factor is not ultimate capacity. RISK-006: peak pressure mesh-sensitive. DEC-004: separate selectable coupled service mode; retain previous references. DEC-005: fixed tangential reference after radial installation, explicit restraint and tangent stiffness. 
Next five: (1) actual CL-S1/S2 geometry + 20 sizes and real Chromium import/export; (2) coupled ear/bolt toe feedback and sequential tightening friction; (3) independent nine historical structural cases + six directional loads, base uplift and local plate checks; (4) independent 3D shell/solid solver + three refined meshes and seven falsifiers; (5) directional envelopes with physical calibration, five measurements and two repeats if available. No merge, no PU-A1 changes.

## 7. Owner-approved Onboard-IR preparation (14 Dec 2026)
Owner authorized onboarding after gross PR additions exceeded 2,000 (includes mirrors/backups/report). Read Common onboard-ir SKILL, PROTOCOL, bridge, methodology, checklist and actual Stage 1/2 templates plus independent-review SKILL. Read-only, existing CL-A1 WBS, native return PR457, Owner reconciliation. Exact production code checkpoint 9fa01a224a42bf080a42c8ce004e3a19ffbc5299; onboarding commit changes only this work report. Separate Stage 1 neutral source-first packet and Stage 2 candidate packet created in Owner-designated Drive Supp std folder; readback verified. Stage 1 contains seven original-source identities plus prior analytical baseline, exact pre-R02 main SHA, no candidate PR/head/producer outcomes. Stage 2 contains exact code/diff paths, producer claims explicitly marked reported, three review levels, independent analytical and adversarial controls, 20 drawing/18 historical/9 structural targets and next five tasks. Source identifiers/digests are provider metadata only; recipient download/hash verification remains NOT_RECEIVED. No original source data or private links reproduced in this public repository.

|Event|Status|
|---|---|
|Owner authorization|RECORDED|
|Stage 1 packet|PREPARED / Drive content verified|
|Stage 2 packet|PREPARED / WITHHELD for Owner relay|
|Reviewer identity and authorship exposure|UNKNOWN — no non-author principal assigned in this chat|
|Reviewer receipt and original bytes|NOT_VERIFIED / NOT_RECEIVED|
|Stage 1 independent return|NOT_RUN|
|Stage 2 independent return|NOT_RUN|
|Owner reconciliation|NOT_RECONCILED|
|Merge/release|NOT_PERFORMED|

Seven packet checks passed: original source identity references, exact baseline, candidate binding, no candidate exposure in Stage 1, distinct documents, both readbacks and read-only native return contract. These are handoff checks, not engineering falsifiers or independent review. Folder has inherited link-reader permission; separation is methodological, not access-control enforcement. Owner must send Stage 1 link alone and avoid handing over candidate or updated roadmap until Stage-1 return. The current agent is the producer, not an independent reviewer. Do not claim dispatch or ACK from Drive creation. No changes to production, PU-A1, CI or merge state. Next action: Owner relays Stage 1; reviewer returns original-source derivation and five critical + two general falsifiers; coordinator posts sanitized dated return on PR457 and releases Stage 2, followed by bounded claim reconciliation. No new WBS or approval controller. Engineering work can proceed with warnings and preserve exact-head evidence; if candidate code changes, mark affected Stage 2 claims stale and send delta.

## 8. Stage 1 reviewer return received and reconciled — 15 December 2026 (Owner relay)
Owner supplied the source-first Stage 1 report as an attachment. Frozen exact original preserved in the Owner-designated Drive folder; uploaded bytes verified against local SHA-256. Source report and engineering data are not reproduced in this public repository. Reviewer self-identifies as GPT-6.2 AI reviewer, with prior related-domain exposure, and declares candidate not inspected. This supports recorded source-first return; distinct non-author principal and original download receipts are not independently authenticated here. Reviewer reports 7/7 original files hash verified, complete drawing/torque/legacy case census, 108/108 historical arithmetic comparisons, and selective baseline kernel execution. Browser and physical calibration NOT_RUN. These are reviewer-reported results; not candidate acceptance. The reported total-byte discrepancy is corrected in the return; local sum agrees with the corrected figure. Producer arithmetic spot-checks of the group/individual torque division, combined friction ellipse and biaxial stress sum agree with the reported conditional examples, not with an asserted field design rating.

### Reconciliation of reviewer issue IDs (namespace IR1; preserve original IDs without collision with producer register)
|Reviewer ID|Coordinator disposition|Current candidate evidence and remaining action|
|---|---|---|
|IR1-ISS-001|ACCEPT source-risk; INVESTIGATE candidate|source-data.mjs:11–29 nominal comparison and dimension-only import; mechanics.mjs:20–25 individual bolt torque input. Verify group/per-bolt provenance and all input/output paths, no automatic torque transfer.|
|IR1-ISS-002|ACCEPT historical applicability concern|Historical stress exceedances reported; candidate historical diagnostic not current material acceptance. Reconcile actual fastener properties and temperature before any field rating.|
|IR1-ISS-003|ACCEPT|membrane and local compatibility implemented, coupled-contact.mjs:39–80 uses prescribed local foundation and radial installation. Pipe/liner shell, ear feedback and sequential tightening incomplete; execute independent compatibility falsifier.|
|IR1-ISS-004|INVESTIGATE|Actual interface coefficients and liner conditions not fully mapped; explicit coefficient input avoids hidden calibration but does not establish validity.|
|IR1-ISS-005|ACCEPT|mechanics.mjs:79–86 common-radius ellipse; coupled-contact.mjs:17–24 vector projection. Challenge combined-load and zero-friction cases through UI and native export.|
|IR1-ISS-006|INVESTIGATE|Actual shoe-height and bracing geometry reconciliation remains open.|
|IR1-ISS-007|ACCEPT|Historical vs current materials/temperature/foil applicability unresolved. No inherited design allowable.|
|IR1-ISS-008|ACCEPT for historical-source validation; INVESTIGATE candidate|New reviewer-reported invalid primary-member bending cells and inconsistent geometry classifications. Keep source errors as error states; independently reconstruct load path and geometry, do not treat cached minima or compression/weld passes as complete verification.|
|IR1-ISS-009|ACCEPT conditional counterexample|mechanics.mjs:94–100 conservative combined normal-stress bound includes biaxial bending; not actual signed same-point section stress. Reproduce reviewer counterexample with correct section/load mapping and independently evaluate all nine structural cases.|
|IR1-ISS-010|ACCEPT baseline defect; INVESTIGATE candidate|mechanics.mjs:88–100 wrench transfer and combined screen, weld group; independent native replay must prove axial and torsional response, actual reference offset and no double counting.|

All 10 findings retained; none closed solely by producer source inspection. Reviewer's CF01–05 and GF01–02 frozen in private returned record; Stage 2 to execute against exact candidate, including independent expected reference, seeded negative control and real UI output where available. Reviewer's original architecture recommendation agrees with preserving historical reproduction, analytical reference and numerical contact; actual candidate modes remain selectable. No independent Stage-2 PASS, no field rating, no merge. Updated Stage 2 includes IR1 issue crosswalk, new source errors, source-derived counterexamples, and all mode-specific limitations. Continue feasible engineering work, with changed-code evidence scoped; next reviewer receives candidate only now that Stage 1 is returned. No claim of reviewer ACK for Stage 2.

## 9. Stage 2 reviewer return — producer reconciliation (15 December 2026)
Native independent return: https://github.com/reallakshman19/3D_Converters/pull/457#issuecomment-7718723383 . Reviewer bound to e72a6fa6b107e0813e1212801a631edec0680009; verified comparison with 9fa01a224a42bf080a42c8ce004e3a19ffbc5299 shows only prior work report changes. Private detailed return and ZIP metadata located in Owner Drive. Reviewer reports 47 original assertions, 0/6 detected mutants, 20 isolated Chromium workspace cases (3 retries), 418 analytical/equilibrium and 116 DOM comparisons, 12 mirrors; 20 preload and 24 structural fixtures; 24 contact cases (22 full, 2 partial); five local mesh levels. Full deployed host, original nine legacy structural reconstructions, independent nonlinear shell reference and field calibration not established. These are reviewer-returned execution claims; producer did not rerun full browser or private evidence bundle.
Disposition: accept reported core mechanism limitations and test coverage gap; preserve scope of independently supported analytical/conditional claims. No global engineering PASS or field capacity. Actual production code inspected to confirm source identity, downstream ear response, monotonic history, rigid beam cross-section and requested structural wrench.
|IR2 issue|Disposition and exact corrective batch|
|---|---|
|001,002|ACCEPT historical torque/criterion findings; retain explicit per-fastener input and separation; B1 provenance and source applicability|
|003,004|ACCEPT incomplete compatibility/liner basis; B1 source data, B2 joint compatibility, B4 liner/shell|
|005|ACCEPT bounded friction interaction support; B3 history and independent references|
|006,007,008|ACCEPT source geometry/material/formula deficiencies; B1 retain source errors and variants, B4 structural reconstruction|
|009,010|ACCEPT conditional stress/transfer support; B4 actual signed section and achieved/demand distinction|
|011|ACCEPT P0; integrate opposing ear/toe springs into same equilibrium B2, no empirical multiplier|
|012|ACCEPT P0; B2 sequence, B3 signed unload/reverse path; commit state only after convergence|
|013|ACCEPT P0; parent shell/liner deformation B4, not beam stress as local wall stress|
|014|ACCEPT P0; B3 physical pressure recovery and mesh study; do not infer peak convergence from integrated normal|
|015|ACCEPT P0; B1 actual OD + series + variant + revision identity, nominal only as search hint, distinguish source lookup OD from corrected candidate OD|
|016|ACCEPT P0; B2/B4 separate requested structural demand and recovered attained wrench, both useful and labelled|
|017|ACCEPT P1; B4 actual shoe/gusset/base assembly|
|018|ACCEPT P0; new targeted regression oracles below, rerun mutation controls in later batches|
|019|INVESTIGATE P1; B5 deployed host/browser/precision; isolated download retries not proven production defect|
 
### Immediate producer test-oracle improvement
Six generic numerical regression fixtures and reproducible temporary mutation runner added, no runtime changes. Exact authored test expressions executed in V8 on exact pinned production modules and temporary variants. Native Node runner written but not executed in producer environment. New fixtures intentionally generic; no restricted engineering source rows embedded.
|NC|Baseline|Mutant|Detection|
|---|---|---|---|
|01|290000 Nmm,14.5 MPa|0,0|PASS|
|02|127 MPa (generic concurrent fixture)|117 MPa|PASS|
|03|10000 N per bolt, 20000 N hoop|5000 N per bolt,10000 N hoop|PASS|
|04|-0.030 mm virtual closure|+0.006 mm|PASS|
|05|68 MPa|2 MPa|PASS|
|06|local traction reconstruction max residual 4.920579e-5 N|Error: ORACLE_REJECT NC06 {"maxError":115.22850190272639,"slipCount":24}|PASS|
NC06 first simple axial test failed to distinguish reset; replaced with combined axial/torsional path and independent prefix-state recurrence. These checks do not implement unloading/reversal or ear coupling. Harness checks unique mutation anchors, full baseline completion, actual intended assertion rejection rather than arbitrary crash. No production changes, no mutant committed. Reviewer original 0/6 remains the historical result, not overwritten.
### Five substantial reconciled batches
B1 (next): source authority and geometry 20 drawing,18 torque x6,16 invalid historical structural rows,9 legacy independent derivations where actual evidence permits. Separate immutable original, corrected interpretation, user-selected actual geometry, material series, OD, revision, variant, hardware and torque basis. Never infer current physical defaults or silently replace source errors. Explicit compare/provenance UI; no nominal-only join. Preserve originals.
B2: unified opposing ear/bolt/toe compatibility, 20 preload,12 sequences,12 settlement/opening,6 eccentric cases; distinguish requested vs attained reaction state. Reject downstream multiplier.
B3: persistent nonlinear friction loading history, 24 signed paths,3+ mesh resolutions,12 independent references; reject virgin-state reversal. 
B4: parent shell/liner and actual shoe structure,24 structural comparisons,12 independent shell benchmarks; actual signed same-point section and achieved/demand recovery. Retain reduced order references, full FEA independent/selective.
B5:20 deployed browser cases,10 negative controls (including six now addressed by producer checks),12 mirrors, UI/display precision and no PU-A1 contamination. No merge absent Approved. No physical calibration claim without source measurements. 


## B1 — source authority implementation (2026-12-15)
Parent d53bcc7c78905d3a6a16b74b4a2758a41f2eac5c; preserves independent Stage 2 findings and production checkpoint. Source content remains private in the owner's Drive; no owner data, source file identifiers or screenshots embedded in repository.

### Production functionality
- Source authority: distinct record IDs, source ID, original revision/locator/SHA-256, exact lookup linkage by series + actual OD + DN, nominal designation search-only. Duplicate nominal records are allowed; duplicate identity is not silently conflated. Explicit source geometry application does not overwrite fasteners, torque, material or stiffness. Material/OD/temperature mismatches warn; manual input values remain authoritative for conditional calculations.
- Source view: full source library persistence, separate applied provenance, source errors and original arithmetic, legacy reconstructed reference; existing R01 HTML imports and old cases still work. Historical torque basis and equal-sharing equivalent are separate; neither applied to installation automatically.
- Legacy reference: independent arithmetic using original workbook dimensions, loads, weld/attachment section geometry and historical formula basis. These reproduce historical arithmetic, not validation of a modern clamp capacity. No change to physical contact solver. Root/docs mirrors; four original files backed up.

### Actual source and validation
|Evidence|Result|
|---|---|
|Drawing source fields|20 rows, 300/300 visual transcription field checks|
|Material series|52 original schedule records; 2 historical nominal-heading conflicts; 9 OD differences against metallic series|
|Torque arithmetic|108/108 comparisons; 18/18 rows; 6 historical criterion exceedances|
|Legacy reference|9/9 geometry/load reconstructions; 126/126 historical comparisons|
|Invalid structural source|16/16 summary rows retained invalid; 232 original error cells preserved|
|Node|6/6 test files passed; previous R01 source replay passed|
|Critical falsifiers|5/5: same OD/different series, selective geometry, explicit OD override/warning, invalid source, group/per-bolt arithmetic|
|General falsifiers|2/2: JSON and stale-reference provenance, duplicate identity vs repeated nominal and conditional calculation|
|Chromium|11/11 isolated actual workspace journeys including import, explicit selection, no bolt overwrite, warnings, save/reopen/export, old case and R01 compatibility; no page errors|
|Deployed host|NOT_RUN: direct localhost navigation rejected by environment; isolated document ran actual HTML/module bytes with relative import URLs rewritten to local Blob URLs|
|Previous independent mutation suite|New B1 test did not rerun standalone Stage 2 mutation harness; old historical result retained|

### Issue reconciliation
IR2 ISS-015: source mapping corrected and producer-validated, independent B1 delta requested. ISS-001: original torque semantics exposed and automatic transfer prevented; actual installation torque basis unverified. ISS-002: 6 original criterion exceedances retained, not a current allowable. ISS-006/007: source geometry/material applicability exposed; referenced CL-S1/S2 shoe details and actual constitutive values still open. ISS-008: historical error rows preserved; legacy references reconstructed, modern structural model not repaired. ISS-009: historical combined-stress reference is conditional; actual signed recovery B4. ISS-011..014,016..017 remain open. ISS-018: new critical and general source checks added; six prior mutation oracles retained. ISS-019: isolated workspace now verified, full host not executed.

### Next substantial batches
B2 opposed ear/bolt/toe compatibility (20 preload,12 tightening sequences,12 settlement/opening,6 eccentric cases); B3 persistent signed history (24 paths,3+ meshes,12 independent references); B4 parent shell and actual structure (24 structural,12 shell references); B5 integrated deployed browser (20 cases,10 negative controls,15 runtime mirror pairs); B6 physical calibration if measurements supplied (5 cases + 2 repeats). B2 replaces downstream prying correction with coupled compatibility; source IDs first because wrong actual geometry corrupts stiffness. No merge.


## 11. B2 initialization — 15 December 2026
Owner authorized B2 and requested concept update before implementation. Existing roadmap revised and read back: https://docs.google.com/document/d/1RLm41vJCYBrLEzPujD0vbGr_0E6WBsUhowM8PrASlss/edit. Production baseline 1e912524a1cc48297de9622d9037661022608c4e. PR remains draft, unmerged. Frozen Stage 1 and Stage 2 retained. B1 changed-only return reported 288 independent arithmetic comparisons and 10/15 source challenges; not a new blind review. Reconcile IR2 ISS-020 historical lookup lineage, ISS-021 legacy/schema bypass, ISS-022 stale reference fields, ISS-023 overall drawing temperature limit, ISS-024 SS/DSS foil applicability. All five open at initialization. B2 design: sum opposed-ear flexibility matrices, common toe reaction, connector locked-shortening and signed gap, shared residual and service handoff, sequence with locked previous connectors, no downstream prying multiplier. Retain analytical and existing curved-frame references. Targets 20 preload + 12 tightening sequences + 12 settlement/opening + 6 eccentric checks; five B1 defect controls; 6 critical/2 general falsifiers. Physical and deployed proof outstanding. Existing baseline workflows include failures unrelated in name to CL-A1; causality not investigated. No production changes in this report-only initialization.


## 12. B2 — implementation and validation checkpoint
|Item|Status|Evidence|
|---|---|---|
|B2 opposed ears / toe / bolts|IMPLEMENTED, V8 VALIDATED|20 preload + 12 settlement/opening + 6 eccentric analytical cases|
|B2 radial tightening history|IMPLEMENTED, V8 VALIDATED|12 single-pass force-target sequences; prior bolt settings retained|
|B2 shared service equilibrium|IMPLEMENTED, V8 VALIDATED|Engaged/open toe normal force 24442.181579 / 15812.718527 N; six-wrench residual max force 1.51e-11 N and max moment 9.32e-10 Nmm in illustrative test|
|IR2 ISS-020 through ISS-024|IMPLEMENTED, V8 VALIDATED|Five defect controls; actual private source replay retained 18/18 lookups, 108/108 historical torque and 126/126 legacy checks, 232 error cells|
|General falsifiers|VALIDATED in V8|Equilibrium, deterministic JSON replay, station permutation; exact blob equality of all 8 changed root/docs runtime pairs|
|Existing mechanical regressions|VALIDATED in V8|8 + 8 + 9 + 5 + 9 = 39 prior checks; B1 source regression also passes|
|Native Node, full deployed browser, independent changed-only|NOT_RUN|Node test files committed; no native-process or deployed UI claim in this checkpoint|

**Implementation:** explicit elastic cantilever segments on both opposing sides at actual radial bolt and toe locations; band roots share their DOFs. The individual tension-only connectors and common unilateral toe springs are assembled in both radial and coupled service residuals. One-way prying is not added again in coupled mode. Ordered closure/force/torque radial installation locks each accepted connector; later connectors can redistribute earlier forces; unresolved step returns diagnostic history rather than a capacity. UI exposes optional ear geometry, sequence, initial and retained bolt forces, shared toe reaction, ear root moment and actual foil properties; native save/open/export uses the same case state. Source lineage compares VLOOKUP formula, locator, column, series and source identity; unverified R01 migration remains available, stripped v1 authority rejected on source import without preventing manual calculation. Full selected source row snapshots detect changes, not original-file authentication. Explicit 400 °C and SS/DSS foil applicability warnings. No PU-A1/PG-B2 changes, private records, workflow changes, hidden physical defaults or merge.

**Falsifiers:** preload compatibility, settlement/slack, eccentricity, sequential redistribution, toe pressure feedback, six-component service/Coulomb equilibrium; general equilibrium, serialization and station permutation. All executed in V8 using exact retrieved modules and reproducible committed test files with an assertion adapter; not native Node execution. Fixed-root beam benchmarks use illustrative inputs and are not actual assembly certification. Single-pass sequence only; repeated tightening and tangential installation history, thermal constitutive effects, shell ovalization, actual CL-S1/S2 and local plate/hole stress remain outstanding. Source snapshots are not cryptographic authentication. Baseline workflows 20 failure / 15 success; CL-A1-specific workflow not identified. B2 source review closures provisional pending independent changed-only review. Next: native/deployed B2 proof, B3 24 signed paths/3 meshes/12 independent references; B4 24 structural/12 shell; B5 20 browser/15 controls/15+ mirrors; B6 5 measurements/2 repeats. No merge.


## 13. B2 native validation and IR onboarding — 15 December 2026
Production SHA 13ec598720a03b1cff77d1586b5dc55d3021b7bb. Recovered 26/26 exact Git blobs (14 runtime, 12 test/helper); verified SHA-1 using Git blob header and bytes. Native Node v22.16.0: 9/9 test files passed including 50 analytical and five integrated/general B2 checks, five source controls, 39 earlier mechanics and old review oracles. Native mutation harness: 6/6 targeted defects detected. Original private JSON replay retains 18/18 linked historical, 108/108 torque,126/126 legacy,232 errors. Native Chromium: 12/12 isolated actual workspace journeys, zero page errors: init, engaged/open toe, sequence, slack, coupled, invalid order warning/export, temperature/foil, valid foil, save/reopen/export, old mode, mobile 390px. Direct localhost refused by environment; isolated actual HTML/module bytes with import URL rewrite only. Deployed host/iframe NOT_RUN. No D: volume. No physical field calibration. Evidence archive in private shared Drive verified SHA-256 029933ec3881742ecf5093ae0a86842b406f3afd1ae956165dea981981505abe, 653235 bytes. Owner authorized IR; Stage 1 replacement-only prompt, Stage 2 returning-reviewer changed-only prompt, exact-head code/test custody and evidence ZIP verified in Supp std folder. Concept/roadmap updated. Reviewer receipt and independent verdict NOT_RECEIVED; producer tests not represented as independent review. No production code changed in this checkpoint. No merge. Next B3 signed history (24 paths/3 meshes/12 references), reconcile independent findings as returned; B4 24/12, B5 20/15/15+, B6 5/2 when available.


## 14. B3 — persistent signed service history, 15 December 2026
Parent 470dfce832dc496c539d01d6113647dcc652567e; prior production B2 13ec598720a03b1cff77d1586b5dc55d3021b7bb. Owner authorized B3. Same curved-frame/beam/connector/Coulomb assembly and installed bolt settings; one ordered sequence of explicit six-component absolute wrench targets and per-leg increments. Apply prescribed settlement once at leg 0, then hold fixed. Commit displacement and signed patch tangential reference only on converged steps. Open/frictionless reset is distinct from frictional sliding; accumulated frictional slip and approximate end-step friction work are separately tracked. First resolved slip, progressive slip and all-active-frictional-patches sliding identified; not a gross-slip capacity proof. Failed step halts path without mutating accepted prefix. Single-ramp compatibility retained. UI editable signed legs (blank = legacy ramp), explicit steps, add/remove/clear, history/result and export. Saved inputs replay deterministic path; no claim of serialized mid-path restart. Requested final wrench, failed increment, achieved target/transferred wrench and requested/achieved elastic screening envelopes separated; old independent full-demand screen preserved. No new local structural rating. No hidden physical defaults, no PU-A1/PG-B2 changes, no merge.

|Evidence|Result|
|---|---|
|Signed paths|24/24 across 6,12,18 elements per half-band; 21 with resolved slip reversal; eight loading programs, both legacy and opposed-ear mode|
|Independent recurrence/wrench recovery|Maximum patch traction difference 0.009866868 N; history difference 6.954e-7 mm; reconstructed wrench residual 0.0432868 N-equivalent (moments divided by 100 mm)|
|Separate nonlinear numerical references|12/12 SciPy hybrid simultaneous residual/analytic nonsymmetric Jacobian, 204 increments; shared discrete K, geometry, initial state only, no production iteration/return-map used. Max patch normal 0.0064326 N, traction 0.0094647 N, history 4.9297e-7 mm, reference displacement 5.3203e-7 mm-equivalent; separate solver residual 5.4567e-6 N-equivalent|
|Rollback and demand|15 kN attained; subsequent 50 kN attempt unresolved, future zero target not reached; accepted prefix byte-identical. Requested/achieved stress envelope retained even when final zero. Zero-friction axial transfer unresolved with no artificial grip.|
|Native tests|10/10 files, original B1 private replay; 6/6 older and 3/3 new targeted negative controls (reset between legs, wrong achieved structural wrench, skipping failed step)|
|Chromium|8/8 isolated actual workspace checks including editable four-leg path, save/open/export exact, rollback with final zero, malformed path warning/export, clear path, mobile 390 px and no page errors. Deployed host NOT_RUN.|
|Scope/limits|0.01 N-equivalent explicit test tolerance; stricter 0.0001 and 0.001 N six-component examples stalled, no solver tolerance relaxation in production. Meshes evaluated, mesh-independent peak/slip/work convergence not established. Full shell, actual shoe/liner, multi-pass tangential installation, physical calibration and B2/B3 independent reviewer return remain outstanding.|

Critical falsifiers: vector return-map recurrence through signed reversal; independent simultaneous nonlinear residual; six-wrench recovery; failed step rollback; requested vs achieved structural demand; zero-friction and unilateral contact. General: station permutation and deterministic serialization; actual UI save/open/export. Source/test transport manifest in existing private shared folder, no private original data in repo. Next B4 parent shell deformation feedback, 24 structural comparisons +12 shell references; B5 20 deployed browser/15+ controls/15+ mirrors; B6 five measurements/two repeats. Continue warnings; no artificial application gates. Production modules max 176 lines in changed set.


## 15. B4 — circumferential pipe wall feedback and signed shoe cuts, 15 December 2026
Owner authorized substantial B4. Parent 2090ae2bdf4c73931eae4734e3c8bf641e60daf4. Two modular production additions: pipe-ring.mjs and shoe-cuts.mjs. Explicit optional effective-width ring strips per band: thick-cylinder mean plane-stress contraction, n>=2 independent radial and tangential harmonic pairs with extensional/bending stiffness; translation and uniform twist stay in existing beam. Wall DOFs assembled in radial installation and shared service residual, including traction virtual work and pressure feedback. Rigid reference retained. Actual interface stiffness should exclude wall flexibility in modal mode. No implicit effective width or stiffness calibration. Explicit rectangular cuts normal to global Z with actual entered centroid, dimensions, stress limit and resolution. Signed normal and transverse/torsion shear evaluated at same sampled point; rectangular Saint-Venant torsion series; precomputed spatial basis reused across signed service history. Whole-assembly requested and achieved envelopes separate; selected station achieved only, no invented requested allocation. Invalid cut retains contact results and warning. UI exposes wall, deformation, signed cut geometry, achieved/path stresses, save/reopen/export. No protected owner records committed, no PU-A1/PG-B2 changes, no merge.

|Evidence|Result|
|---|---|
|Ring analytical|12/12 mean contraction and harmonic radial/tangential/stress cases, t=2/5/10 mm, n=0/2/3/4, explicit illustrative small pressure|
|Independent FE reference|12/12 extensible circular beam comparisons at 90/180/360 segments (36 runs); max fine-mesh displacement difference 0.006372% vs analytical modal amplitude; independent SciPy sparse constrained equilibrium, not 3D shell FEA|
|Structural section|24/24 analytical axial, signed bending, transverse and combined stress comparisons; square torsion coefficient and rectangular integrated torsional wrench checks|
|Integrated contact|Illustrative 6-element/half case normal 42894.454 N rigid vs 37736.454 N modal per band at zero service; final n=2 diameter ovality 0.055544 mm; max modal equilibrium residual 2.433e-11 N over seven accepted signed states. Achieved whole-cut envelope 34.25 MPa. No universal multiplier or field rating.|
|Native|11/11 Node test files including 24 B3 signed paths, private B1 replay and previous oracles; 6 old + 3 B3 + 4 B4 targeted mutants rejected at intended assertion|
|Chromium|9/9 isolated exact workspace tests, no page errors; explicit modal input, cut geometry, per-station demand distinction, warnings/export, save/open/export equality, legacy and mobile 390px. Deployed host NOT_RUN.|

Critical falsifiers: CF1 modal analytic radial/tangential and stress; CF2 independent FE amplitude; CF3 radial feedback and signed modal equilibrium including traction; CF4 signed same-point section and torsion resultant; CF5 actual achieved station allocation not full demand; CF6 missing cut leaves mechanics intact and unavailable wall state diagnosed. General: station permutation and deterministic JSON/browser save/open/export. Four B4 negative controls detect disconnected radial feedback, omitted tangential coupling, reversed bending sign, whole-assembly wrench substituted at individual station. Historical 9 negative controls retained. Production/test manifest shared privately: https://drive.google.com/file/d/1oss9oqA7NoGc2Q7eW2RY48gr-0_NDGXY/view .

Issue register delta: DEC-B4-01 extensible circumferential strip instead of post-processed wall displacement; DEC-B4-02 explicit load-path cuts instead of inferred load sharing; ISS013 partial, actual axial shell/liner and local indentation still unresolved; ISS014 peak sampling and axial shell convergence still open; ISS016 achieved station and signed section path recovery improved; ISS017 actual CL-S1/S2 web/gusset/base/attachment and joint stiffness still unverified. RISK-B4-01 effective width is user input, independent strips lack axial coupling; RISK-B4-02 sampled rectangular beam cut is not plate buckling, shell/solid joint stress, or parallel load-path compatibility. B4 reduced-order scope validated, full B4 not claimed. Independent reviewer return not received. Next substantial batch: axial shell continuity and actual section/connection geometry if supplied, independent reference; then B5 deployed UI 20 cases/15+ controls/15+ mirrors, B6 physical calibration 5/2. Continue warnings; no hidden physical defaults, no merge.


## 16. B4-C/D — Axial continuity and explicit shoe connection model (15 December 2026)
Parent 64100a52cca00d21046c02e167b1df1a1232fa9b. Owner requested continuation of B4 axial shell/connection batch. Added continuous-wall.mjs, shoe-network.mjs and shoe-network-view.mjs, retaining membrane and independent strip reference modes. Continuous wall uses actual axial domain, explicit modal free/clamped end conditions and mesh; cubic Hermite radial fields, quadratic in-plane fields, linear thin-wall membrane/bending/twist energy, static condensation onto station radial/tangent/axial modes. Mean radial contraction uses thick-cylinder plane-stress constitutive compliance plus axial bending; mean axial/twist and n=1 remain in existing beam. Independent strip stiffness is removed before adding continuous wall. Axial warping participates in friction virtual work. Re-equilibrate locked connectors and wall with centered installation before resetting friction reference; force/torque sequence settings are still obtained from independent strips, not a cross-station tightening sequence. Service uses existing committed signed history, no new solver. Contact integrated at band centre, not through-width or through-wall indentation. No pressure stiffening or mean axial Poisson coupling to beam.
Explicit connection network: entered fixed/free nodes, oriented rectangular 3D Euler-Bernoulli members and whole or two achieved station load ports; six-component transform from common reference to each port, stiffness-driven parallel sharing, signed member end checks, support reaction and optional planar weld groups. Same requested/achieved separation, history peak and save/open/export. Missing geometry, invalid port allocation or mechanism returns warning and does not erase contact. Downstream shoe submodel does not feed joint compliance back into clamp support. Actual CL-S1/S2 source geometry not received; no inferred values or universal ratings.

|Evidence|Result|
|---|---|
|Continuous wall references|12 cases t=2/5/10 mm, n=0/2/3/4, free and clamped; three production axial meshes 4/8/16 per interval, 36 mesh runs. Separate quintic/quartic SciPy B-spline Galerkin solution of stated energy (16/24 reference spans), max fine displacement/energy discrepancy 0.3656653%, reference refinement max 0.000596372%. Coarse worst 19.186%; mesh selection explicit. Not full shell/solid verification.|
|Structural|24/24 oriented cantilever six-load comparisons, max displacement/rotation error 9.32e-14 in respective units; two-column reaction 1000/1000 N symmetric, 1032.106/967.894 N with one member width doubled. Offset, global wrench balance, signed root, per-port recovery and weld check.|
|Integrated|7 signed accepted states, wall generalized balance max 2.115e-11 N; strip installed 37661.788 N vs continuous 36991.801 N, final 37751.176 N and ovality 0.012353 mm for illustrative case; changing seed strip width 50→80 mm altered installed normal by -7.28e-12 N. Achieved network peak 27.873 MPa in this case; no universal physical load rating.|
|Native Node|12/12 test files; previous 24 B3 paths, B2 50 comparisons, B4 references retained; B1 private replay 108/108 torque,126/126 legacy,232 source errors.|
|Negative controls|20/20 total; 7 new controls detect absent axial transfer, absent warping projection, double wall stiffness, wrong installed friction reference, reversed member end sign, missing port offset and duplicated station demand. All 13 older controls detected.|
|Chromium|10/10 actual isolated workspace checks, no page errors; localhost HTTP navigation refused by environment, host/deployed iframe NOT_RUN. Controls, end restraints, explicit nodes/members/ports, save/open/export equality, warning-only invalid port or missing mesh, mobile 390px.|

Critical falsifiers: axial continuity and reciprocity; independent wall reference; generalized force equilibrium including warping and no double stiffness; installed friction reference and signed history; oriented member displacement/end wrench; actual load port allocation and reaction balance; general station permutation and serialization/browser roundtrip. Source data remains private; test cases illustrative, not mock engine. Evidence shared in existing Supp std folder: https://drive.google.com/file/d/1_EQ8B5qGanM-t8gsdNBd2UGzhYQcAQPq/view (SHA-256 11c4f6dd5507ff31919a36aedd72dc14f80e0e8f53c55ccd0f10fa02304e4fa7, 1455075 bytes, 62 files plus manifest). Exact candidate blob manifest: https://drive.google.com/file/d/1e1zHnhEGeVBVe51rbMTB9l3wcWIkkW1n/view . Separate IR return not received. No PU-A1/PG-B2, no merge.

Engineering item register delta: DEC-B4C-01 replace independent strip energy with continuous statically condensed modal wall; DEC-B4C-02 explicit end conditions and mesh; DEC-B4D-01 rigid-joint elastic connection submodel with actual achieved ports rather than assumed load division. ISS013 partial improvement: axial transmission now resolved within linear modal approximation, full 3D shell/indentation/through-width pressure remain open. ISS014 mesh sensitivity retained (coarse error 19.186%, fine 0.366% on selected modal references); no local peak stress convergence certification. ISS016 achieved path port allocation implemented and validated. ISS017 partial: actual geometry authoring and joint load sharing supported; source CL-S1/S2 absent, local plate/gusset buckling, weld/anchor/base flexibility and feedback not resolved. RISK-B4C-01 centered locked re-equilibration not global force/torque tightening sequence; RISK-B4D-01 rigid frame joints and fixed/free supports cannot certify actual joint behavior. No artificial application gates. Next B5 20 host journeys and exact mirrors, 20+ controls, B6 5 measurements/2 repeats when available.


## 17. B5 — Empirical reference integration and signed-path convergence diagnosis (15 December 2026)
Parent a0814885402390a286de45ed1c771f3f84c6bfff. Owner requested continue and empirical/FEA progress. Added empirical-comparison.mjs and optional per-band historical reference selection in existing workspace and result export. Explicit original source ID; normalize existing library, validate original OD lookup and applied source reference, compare OD/width/mu before computing numerical ratios. Preserve original pressure min/max, per-band normal and axial/torsion friction bounds and provenance, separate computed normal, mean pressure and frozen-state friction bounds from actual achieved axial wrench; last committed partial state marked. No auto-selected row or changed installation, no new preload law, no calibration factor, no private source rows committed. A numerical same-input ratio is not evidence of physical material/liner/temperature equivalence. Unknown source or unsolved mechanics warns with available data, no invented zero or capacity. Existing membrane/local/coupled paths preserved. This is an empirical reference comparator, not a new calibrated empirical solver.

|Evidence|Result|
|---|---|
|Historical actual-source replay|18/18 selected records, 90/90 direct formula/cache comparisons, 72/72 mismatch cases (OD, width, mu, stale source snapshot), 36 invalid/unknown, 18 unchanged mechanics and 18 deterministic roundtrip checks; actual overloaded coupled path recovered signed achieved axial at two stations and warned partial.|
|Native regression|13/13 Node test files; revised comparison test rerun passed.|
|Critical/general falsifiers|CF1 original formula and cached reference; CF2 geometry/provenance mismatch; CF3 no change to solved mechanics; CF4 missing/invalid source and unresolved mechanics; CF5 achieved signed partial not capacity; CF6 prior equilibrium/history regression; GF1 save/open/export; GF2 original exact root/docs pairs. Three targeted comparator mutants detected; all 20 prior mutants detected.|
|Mesh diagnostic|24/24 completed (8 signed programs × 6/12/18 half-band elements). Final-state 12 vs 18 mesh maximum percentage of larger magnitude: normal 1.276362%, area-weighted mean slip 13.650564%, end-step friction work 17.743222%, sampled peak pressure 12.869181%, sampled peak frame stress 6.379652%. Numerical mesh accuracy remains open; raw patch slip sum not used as mesh metric. No blanket convergence or capacity claim.|
|UI and integration|16/16 real isolated Chromium workspace checks incl. actual private source import, reference selection and mismatch, native download/reopen, invalid mechanics, source-free case no embedded library, mobile and no page errors. Actual host module exact source reviewed; localhost and routed HTTPS harness both denied ERR_BLOCKED_BY_ADMINISTRATOR; four host checks not run. No deployed proof.|
|Mirror custody|All 20 original runtime and three host pairs verified at parent; changed root/docs runtime pairs must match exact local tested blob hashes, including added module.|

Evidence ZIP https://drive.google.com/file/d/1yHlEPo6PGPoh35QiQ0eWVvExXtYIZkcb/view SHA-256 0606646b162dc2f9725b69a21bd1a39a77911d8c04ca53c2129fa7e70526d5bf (120556 bytes; 36 files plus manifest), candidate manifest https://drive.google.com/file/d/11b9jdqjyQXd5-z2AtuYSmBjfERcIYEWW/view . Original B1 108/108 torque and 126/126 legacy structural arithmetic, 16 invalid structural rows and 232 source errors retained. Six historical rounded-torque exceedances remain unresolved. Full physical calibration, actual CL-S1/S2 geometry, full 3D shell/solid, direct host and independent review outstanding. DEC-B5-01 explicit source-bound comparator rather than guessed empirical correction. ISS-B5-01 mesh sensitivity of work, slip, local pressure/stress; prioritize mesh/refinement consistency and regularized peak, no silent setting change. RISK-B5-02 ratio not physical calibration; RISK-B5-03 host inaccessible. B5 partial: source comparison and diagnosis implemented; deployed route and convergence remedy outstanding. Next substantial task: address mesh sensitivity and compare empirical pressure and contact mechanics for matched actual source records, then independent full shell/solid and physical calibration as source permits; no PU-A1/PG-B2 changes, no merge.


## 18. Owner scope correction — 2D FEA, not shell (15 December 2026)
Owner instruction: “FEA to be 2D not shell”. DEC-F2D-01 supersedes further shell/full 3D FEA as required deliverable. Preserve B2–B5 actual producer evidence and existing reference engines without relabelling them continuum FEA. Primary FEA is transverse plane-stress/plane-strain solid-element clamp/pipe section with explicit material, width, bolt preload, unilateral contact, circumferential signed slip and ear/toe/pipe stress recovery. Axial slip or combined wrench needs separate labelled out-of-plane interface law or analytical bound; not fully resolved by ordinary 2D in-plane DOFs. No assumed geometry, no hidden physical defaults, warnings rather than artificial gates. Actual CL-S1/S2 drawings and calibration remain outstanding. F2D-1 mesh/elastic kernel: 12 independent cases ×3 meshes. F2D-2 bolt/contact/history: 24 signed paths ×3 spatial and 3 increment refinements. F2D-3 local stress/empirical comparison: 18 actual source configurations where compatible, 24 independent stress/load checks. F2D-4 integrated UI: 20 browser journeys, 23+ negative controls. F2D-5 independent review: 6 critical and 2 general, physical 5 measurements/2 repeats if provided. Existing B5 mesh sensitivity preserved, no accuracy claim. Roadmap and both IR prompts updated. This is a scope-only report delta; no production code changed and no new engineering validation claimed. No merge.


## 19. EMP-01 — Complete empirical method first, original benchmark replay (15 December 2026)
Owner instruction: “first complete empirical. Validate with benchmarks”. DEC-EMP-01: supersede immediate F2D-1 start; 2D FEA remains future scope, paused. Add standalone empirical service mode to actual CL-A1 workspace. Explicit per-band radius, width, mu, min/max prescribed pressure and optional installation pressure; no FEA stiffness or mesh input required. Integrated normal = 2πRbp; pure friction limits μN and μNR; combined demand hypot(Fx,Mx/R) only for same radius, separate pure bounds otherwise; absent band makes aggregate unknown without erasing valid band results. Ideal symmetric membrane split force H=Rbp (two-split total=Dbp). Actual group count, individual stress area, diameter, nut factor, prevailing torque and allowable explicitly entered; optional reverse actual force or torque diagnostics, balance tolerance explicit, no inferred common pressure if unbalanced/missing tolerance. No automatic link from installed target/reverse estimate to retained service pressure. Source pressure applied only by explicit selection and verified OD lineage; no inferred actual fastener count or torque; source input edits disable match but preserve calculation. Historical Dbp group formula and workbook 5 Nm ceiling/10 MPa round-up kept separate from actual bolt target. Legacy shoe directional formula accepts editable historical inputs with explicit source apply; only matched source geometry/load values receive numerical comparison. Original modern structural errors remain as unknown, not zero or reconstructed authoritative answers. Current signed requested section/weld/web screens retained; no implied achieved contact or field rating. No PU-A1 dependency; no shell or FEA work in this batch.

|Evidence|Result|
|---|---|
|Original historical rows|18/18; 180/180 application checks against original source including normal/friction, group force/stress/exact torque and rounding; 6 historical criterion exceedances preserved|
|Original legacy structure|9/9; 126/126 application checks (3 unbraced, 6 braced), original section/weld/attachment and directional stresses; 45 source edit/stale provenance checks across both libraries|
|Original byte custody and independent arithmetic|5/5 original SHA-256, 342/342 historical raw XLSX cached/lookup cells and 252/252 original legacy BIFF input/output cells; 162/162 independently calculated historical formula checks directly against original XLSX cached values. 232 original source error cells retained; 16 modern structural rows invalid, not counted as benchmark passes.|
|Current empirical numerical checks|Explicit pressure, same-radius combined grip, torque target incl. prevailing, unequal actual fastener count, balanced measured-force/torque reverse, no common pressure for unequal splits, missing/invalid pressure and zero friction, mismatched radius, no invented sharing; same-input JSON and band permutation.|
|Native regression|14/14 native test files on final local candidate, original private source supplied.|
|Targeted negative controls|6/6 new detected at named assertions: half-circumference, doubled split force, omitted prevailing torque, false balanced pressure, missing combined torque demand, stale OD provenance. Prior regression files replayed; previous 23 mutation harnesses not rerun this batch.|
|Chromium|13/13 isolated native Chromium with exact module text and relative import URL rewrite; actual original source applied, independent mode, actual bolt edit, provenance mismatch, legacy 14 comparisons, export/reopen equality, invalid pressure warning, mode retention, 390px no horizontal scroll, no page errors. Actual deployed host NOT_RUN.|

Critical falsifiers CF1 original prescribed pressure normal/friction; CF2 original torque formula/rounding and actual split distinction; CF3 reverse torque/force and no fabricated common pressure; CF4 combined signed grip and radius; CF5 legacy original sections/actual edited inputs; CF6 original source lineage and invalid source retention. General GF1 deterministic JSON and band permutation; GF2 actual workspace source/apply/edit/save/open/export and mobile. All pass in stated scope. Exact original file hashes independently reverified, no raw protected workbook or source library committed. Evidence ZIP https://drive.google.com/file/d/1aQ2_gPPrTKbGmwBlj5fCYHCb816HczUO/view SHA256 4861de64e60eab353d487f6399361792e1b607163800e0488e6764a17bf7d28d (105710 bytes, 19 files + manifest); code candidate https://drive.google.com/file/d/1asFOqY45sHRz_JRKCNqEg2_-ha9XLb3N/view SHA256 c641ce670eddf6330cdfb330c7b33e9a3c426cf3e3d727879d0e34332ba73832.

Issue register delta: DEC-EMP-02 independent prescribed-pressure mode not FEA; DEC-EMP-03 separate source group formula from actual two-split per-bolt estimate; ISS015 source replay improved, all 27 usable original cases; ISS008 16 modern invalid rows/232 cached source errors unresolved; RISK-EMP-01 source OD series CuNi not actual material; historical torque grouping and actual CL-S1/S2 geometry not established; RISK-EMP-02 prescribed service pressure not predicted retained pressure; RISK-EMP-03 legacy directional capacity not simultaneous six-component limit; actual field calibration not performed. Proceed with warnings, no artificial application gate. Next empirical-only: independent changed-only review, 16 broken-row inputs/geometry source reconciliation, 20 actual material/drawing combinations where data permits, pressure/torque/legacy signed applicability, actual host 20 journeys; physical 5 measurements/2 repeats if supplied. F2D deferred until Owner directs. No merge.


## 20. EMP-02 — Independent technical correction of invalid modern workbook (15 December 2026)
Owner instruction: original XLSX may contain engineering errors; analyze mismatch and implement correct mechanics, not forced workbook match. DEC-EMP02-01 preserve raw source and corrected calculations separately. Verified original structural XLSX SHA-256; extracted 16 nominal-identity joins and 1008 cell observations with formulas/cached values/attributes. 232 original formula errors retained (37 #REF!, 195 #VALUE!). ISS-EMP02-01 invalid inertia formula references and placeholder text; ISS-EMP02-02 wrong nominal row in inertia and axial check; ISS-EMP02-03 length used instead of area for large-size axial denominator; ISS-EMP02-04 incorrect vertical demand in combined check; ISS-EMP02-05 conflicting shoe labels across tables, actual plate/stiffener/weld geometry unresolved; ISS-EMP02-06 rounded moments used in design formula; corrected exact lever-arm moment. Five source axial capacities differ from recorded-area × fy / gammaM0, four combined denominators differ, eight classification conflicts, one combined load mismatch. Recorded gross area is source evidence, not proof of actual net section, plate arrangement, buckling or field capacity. Original cached Safe and errors never promoted to acceptance. Actual source private, no owner workbook values in production code. Source extension modernAudit preserves original library data, uses explicit source identity and nominal row linkage; import revised private JSON via existing UI. No automatic inference of shoe geometry.
Production: empirical-section.mjs general union of explicitly entered axis-aligned rectangular plate cut areas, overlap counted once, exact area centroid Ix/Iy/Ixy, transform full signed wrench to centroid/cut Z, linear elastic normal stress extrema at actual material corners. Fully connected section assumption explicit. No arbitrary shear/torsion modulus, no code buckling or local stress inference. Existing weld and web checks separate. Invalid plate inputs warn without discarding prescribed-pressure grip or source audit. Legacy historical reference retained, labelled reconstruction, not design authority. Modern source axial correction and exact moment comparison displayed and exported. FEA remains paused (owner 2D not shell).
Evidence: 12 generic plate geometries at 3 scales, 72 exact raw-moment inclusion-exclusion comparisons and 72 independent recovered force/moment and reversal checks; 16 source cases ×4 independently derived SI arithmetic checks =64. Independent translation/permutation and saved JSON invariance; 6 new targeted mutants detected (overlap double count, reversed bending sign, missing cut offset, length-as-area, wrong source SHA, wrong geometry row). Native 15/15 test files including original 27 historical/legacy replays. 17/17 isolated Chromium journeys incl. corrected actual plate, source audit, no Safe promotion, exact save/reopen/export, mobile, no page errors; deployed host NOT_RUN. Critical falsifiers: section property derivation, signed equilibrium, exact centroid offset/reversal, recorded-area dimensional equation, source identity, wrong geometry linkage; general translation/order and roundtrip/noninterference. Private evidence https://drive.google.com/file/d/1YvCxbTwhC8yhcz4Q532SmohdhjP6sflY/view SHA256 7913f2c1c71e3125327e54eccdbf3ea66b3523b975891381ffeae23ffc32ee0a. Revised private import library https://drive.google.com/file/d/1d7jePr3okp_Fc66yyVLZ-DCstXeIABvl/view SHA256 bf02a00388c7d4ad313cdf97cf002fcf61676c68d36e0af4ae43c4663addc65c. Exact candidate manifest https://drive.google.com/file/d/1gUUBBXtWEYT2_fNeE9P16nYR5eI6FxYH/view. EMP-03 actual drawing/OD applicability, source geometry and corrected bending/weld benchmark as source permits; no fabricated geometry, continue with warnings, no merge.

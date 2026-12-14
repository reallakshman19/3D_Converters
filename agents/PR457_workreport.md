# CL-A1 R02 — PR457 work report

## 0. PR Mission Control
|Field|Current state|
|---|---|
|Mission|Independent clamp shoe installation, contact, structural mechanics and source reconciliation|
|Source|Owner-approved R02 audit; CL-A1 only, no PU-A1 dependency|
|PR|#457 draft, open; no merge|
|Branch|feat/cl-a1-coupled-mechanics-r02|
|Base|8a4207aa2a02eca79b338548432a60238e2952f3|
|Production checkpoint|1b0455e7154ac7419bb14958e6474898e8fae211 (report and warning wording successor follows)|
|Current stage|Stage 3 — coupled curved-frame contact, source import and structural integration|
|Last completed stage|Stage 2 — membrane reference and independent workspace|
|Engineering status|Conditional 2D curved-frame model implemented; 3D contact, actual shoe drawing reconciliation and physical correlation incomplete|
|EXACT_NEXT_ACTION|Run Chromium on exact HEAD with imported private R01, then inspect CL-S1/S2 actual drawings and implement tangential stick/slip with coupled two-band pipe deformation.|

**Handover in 60 seconds:** CL-A1 workspace in Engineering Calculations > Support. R02 membrane reference remains. New local mode uses two independent elastic half-band frames, unilateral radial contact, eccentric tension-only individual bolts, explicit foundation/clearance/shoe boundary conditions, locked shortening or force/torque installation and settlement. Band transverse force or displacement is solved; two-band static resultant distribution and global comparison provided. Private R01 HTML/JSON imported locally, no original source data committed. Lug-root and web Euler screening are elastic and conditional. Highest remaining engineering risk: frictionless radial foundation cannot resolve tangential force and moment transfer or pipe shell/axial coupling. Browser not run; code-mode exact module replay performed. Concept roadmap Drive updated and read back via second account.

## 1. Mission and engineering intent
Deliver actual preload/contact compatibility, not a fixed correction factor. Compare membrane versus local frame and eventually an independent nonlinear shell/solid solver. No hidden physical inputs, no gate or universal torque, no PU-A1 or PG-B2 inheritance, no merge. Keep private drawing variants and historical input provenance explicit. 
The two-dimensional local formulation uses an elastic frame and convex tension/compression spring energy, active contact, Newton steps and line search. Bolt axes have explicit radial eccentricity. Contact foundation stiffness is an explicit input, not a predicted pipe-shell constitutive model. Support arc is clamped; the closest mesh node is used if no node lies in the requested arc. Force-controlled installation checks moment equilibrium of an entirely free half; only a zero-energy rotational gauge is removed for balanced force targets, and gauge reaction is checked. Unbalanced prescribed tightening returns targets and warnings, not pressure. Service transverse loads are absolute band loads or prescribed displacements; installation centre is fixed. Independent bands do not enforce a common pipe deformation. Two-station distribution matches force and bending moment statically, not an elastic 3D compatibility solution.

## 2. Mission status
|Work item|Priority|Status|Stage|Evidence|
|---|---|---|---|---|
|CL-01B source import/reconciliation|P0|IMPLEMENTED|3|20 drawing, 18 historical arithmetic matches, nine cached capacities; selected width/thickness applied locally only|
|CL-01B actual CL-S1/S2 assembly|P0|IN_PROGRESS|3|Visual drawing dimensions and bolt-count/torque semantics remain unresolved|
|CL-02B reduced membrane|P0|VALIDATED|2|9 initial groups executed; membrane regression replayed|
|CL-02B local curved frame|P0|IMPLEMENTED|3|8 local numerical checks passed; local frictionless radial foundation and asymmetric shortening|
|CL-03B load path|P0|IMPLEMENTED|3|Wrench, two-station loads, elastic weld/section, lug-root, rectangular web Euler checks|
|CL-03B independent historical structural reproduction|P0|IN_PROGRESS|3|Nine cached minima classified, not independently re-derived|
|Workspace UI, source import, pressure/deformation, save/export|P0|IMPLEMENTED|3|Exact JS syntax parsed; browser runtime NOT_RUN|
|CL-04 independent nonlinear FEA|P1|NOT_STARTED|—|3D shell/solid contact, friction and mesh convergence|
|CL-05 physical/envelope|P1|NOT_STARTED|—|No physical tests available|

## 3. Engineering item register
|ID|Type|Priority|Status|Summary|Current PR?|
|---|---|---|---|---|---|
|DEC-001|Design|P0|IMPLEMENTED|Independent CL-A1 workspace and membrane reference|Yes|
|DEC-002|Design|P0|IMPLEMENTED|Elastic local curved-frame active contact as separate mode|Yes|
|DEC-003|Design|P0|IMPLEMENTED|Private browser import only; preserve nominal/historical variants and actual OD|Yes|
|ISS-001|Limitation|P0|IN_PROGRESS|Tangential stick/slip, local pipe shell bending and band axial coupling absent|Yes|
|ISS-002|Mechanics|P0|IMPLEMENTED|Balanced force targets solve; unbalanced free-half moment correctly unresolved without fictitious restraint|Yes|
|ISS-003|Limitation|P0|IN_PROGRESS|Ear cantilever screening omits prying contact, net section, tear-out, bearing; web Euler omits plate buckling/torsion|Yes|
|RISK-001|Data|P0|IN_PROGRESS|Nine nominal hardware diameter differences, all 18 matched numeric torque differences; group/per-bolt basis unknown|Yes|
|RISK-002|Numerics|P0|IN_PROGRESS|Peak pressure remains mesh sensitive; integrated normal force converges more rapidly|Yes|
|RISK-003|Engineering|P1|DEFERRED|Temperature evolution and actual liner calibration absent|Yes|
|RISK-004|Validation|P0|IN_PROGRESS|Chromium exact branch replay unavailable: container DNS cannot resolve GitHub, raw web retrieval inaccessible|Yes|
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

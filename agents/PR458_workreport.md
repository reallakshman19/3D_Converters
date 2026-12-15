# PR458 — PU-A1 combined failure-mechanism audit

## 0. PR Mission Control

| Item | State |
|---|---|
| Mission | Correct physical pickup-support mechanics and corresponding failure illustrations |
| Source | Owner: large pipe supports small pipe; two nuts below M1 per main U-bolt leg; small pipe vertical load only |
| PR | 458 — draft, unmerged |
| Branch | feat/pu-a1-integrated-failure-audit-b1 |
| Base | 187a28d137196b2aef28cafa04f327964729ea3f |
| Production checkpoint | 50e23ae7c28029aa0044fffdd663014e0a30a25b |
| Production blob | bba73294643ca6361d6325323dfa98e783e18f6b |
| Evidence checkpoint | d2f8f4c60c37e3a3872dcfa84f82157820eee3f0 |
| Current HEAD | Resolve live branch; report commit follows evidence checkpoint |
| Current stage | Stage 5 — B3 hardware screening and mesh refinement validated at kernel level |
| Last completed stage | Stage 4 — B2 coupled section action screens |
| Engineering status | Primary hardware nominal screens implemented; 48/96 rod mesh agreement under 2% for three selected cases; full plate contact and retention unverified |
| Exact next action | B4 carrier local shell and global bending/torsion using actual contact/load receipts, with explicit thickness, pressure and span/boundaries; 12 cases and 7 falsifiers |

### Handover in 60 seconds
B3 adds per-leg primary engagement bounded by entered and available length, external/internal stripping, supported annular mean pressure, projected hole bearing, longitudinal two-plane tear-out, full-perimeter punching and radial washer-strip bending. Locknut capacity zero, retention unverified. Optional washer stress limit and transverse seat stiffness inputs remain blank until entered; the rotational spring compatibility is a one-way sensitivity, checks full-contact pressure and does not feed back into planar contact or establish out-of-plane capacity. EQ08–12 schematics corrected. 18/18 actual paths, 829 increments; 5 critical + 4 general falsifiers passed. Three critical cases each at 24/48/96 crown divisions all complete; 48/96 maximum relative difference crown .76%, thread 1.64%. No broad convergence claim. Original low preload unresolved at 205–206 N. B4 next: actual carrier local shell and global piping stress, explicit inputs and no fictitious restraints. Highest risk: rigid carrier and one-plane support, true transverse plate/washer/rod contact unresolved. Browser source rendering not replayed. No merge/deployment.

## 1. Mission and engineering intent
Preserve actual carrier/supported roles and upward nut reaction path; no small-pipe restraint or automatic second-nut load capacity. Distinguish contact event, strength crossing, displacement, and numerical termination. Reuse the existing corotational beam/contact law, no third independent solver. Keep legacy empirical mode labeled historical. Source/concept note: https://docs.google.com/document/d/1yfOklOXZ0MHeP9NAMWXCVHBj31Qh1V1Wb4iHgBgc-hM/edit

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Axial nut seating | Critical | VALIDATED | B1/B1-R | Open and reclose in both kernels |
| Installation strip independence | Critical | VALIDATED | B1 | Physical bearing width; CF05 |
| EQ01–03/06 illustrations | High | IMPLEMENTED | B1 | Source correction; browser pending |
| Coupled finite rotation + flexible M1 | Critical | VALIDATED | B1-R | 12 paths at 2 kN/leg, 277 increments, 7 required falsifiers and extra checks; conditional planar model |
| Original fitted μ=.30 low preload | High | INVESTIGATING | B1-R | Small displacement nearly saturates at 247.49/247.55 N; coupled residual termination at 206.38/205.06 N |
| Actual section stress and flange/rod compatibility | Critical | IMPLEMENTED | B2 | 18 paths, hand screens and offset moment validated; true plate/washer compatibility pending B3 |
| Rod stress mesh convergence | High | VALIDATED | B3 | Three selected cases at 24/48/96; 48/96 crown max .76%, thread 1.64%; broader configurations pending |
| Hardware nominal checks | High | VALIDATED | B3 | 18 paths, 36 leg checks for each critical mechanism |
| EQ08–12 | High | IMPLEMENTED | B3 | Source diagrams; browser pending |
| Transverse plate/washer contact | Critical | IN_PROGRESS | B3 | Optional condensed stiffness sensitivity only; true feedback unresolved |
| EQ04/05/07/13/14 | High | IMPLEMENTED | B2 | Source SVG revised, browser pending |
| Carrier shell and global piping | Critical | NOT_STARTED | B4 | Not evaluated |
| Browser visual replay and full mechanism figure register | High | NOT_STARTED | B2–B5 | Chromium installed; GitHub DNS unavailable |

## 3. Engineering Item Register
| ID | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|
| ISS-001 | Critical | VALIDATED | Axial unilateral seating, no tensile bearing | Yes |
| ISS-002 | Critical | IMPLEMENTED | Friction arrows and actual assembly figures EQ01 | Yes |
| ISS-003 | Critical | IMPLEMENTED | EQ02/03 actual pickup boundary, EQ06 split opening events | Yes |
| ISS-004 | Critical | VALIDATED | Installation strip independent of future loading | Yes |
| ISS-005 | High | INVESTIGATING | Low-preload fitted saturation/termination, coupled force residual | Yes |
| RISK-001 | Critical | IN_PROGRESS | Flexible finite rotation now coupled at one carrier plane; lower single point plane and equivalent guide remain idealized | Yes |
| RISK-002 | High | ACCEPTED | No 3D bolt sharing or carrier wall compliance yet | Yes |
| DEC-001 | High | ACCEPTED | Retain legacy empirical spread only as sensitivity | Yes |
| DEC-002 | High | ACCEPTED | Existing RG corotational element forces reused for M1 with actual section A/I/Z/Av; optional mode keeps legacy rigid reference | Yes |
| IMP-001 | High | IN_PROGRESS | Actual computed M1 shape; common SVG and remaining mechanism diagrams pending | Yes |
| IMP-002 | Critical | NOT_STARTED | Carrier local shell/global piping, plate and hardware compatibility | Yes |
| RISK-003 | High | INVESTIGATING | Flexible installed-state replay identity includes active load nodes; actual replay via browser not checked | Yes |

| ISS-006 | Critical | VALIDATED | Offset force rotational virtual work omitted; corrected | Yes |
| ISS-007 | High | VALIDATED | Selected 48/96 mesh pairs crown <.76%, root <1.64%; wider configurations not proven | Yes |
| DEC-003 | High | ACCEPTED | Use actual per-leg reactions for strip screens; no inferred transverse moment or full annulus credit outside footprint | Yes |
| RISK-004 | Critical | IN_PROGRESS | True transverse plate/washer/rod coupling remains unmodeled; carry into B3 | Yes |

| DEC-004 | High | ACCEPTED | Primary-nut engagement only; no second-nut credit or truncated punching perimeter credit | Yes |
| DEC-005 | High | ACCEPTED | Washer strength and transverse rotational stiffness explicit optional inputs, no assumed default | Yes |
| RISK-005 | High | INVESTIGATING | Locking procedure/preload retention unverified; no calculated locknut contribution | Yes |

## 4. Validation
B1 evidence retained in agents/pu-a1-b1-falsifiers.mjs and agents/pu-a1-b1-evidence.json (140 states, 38 open, 10/12 paths). B1-R exact production evidence: agents/pu-a1-b1r-falsifiers.mjs and agents/pu-a1-b1r-evidence.json. All 12 new coupled paths at 2 kN initial force/leg, 0.3 kN payload, nominal/fitted, μ=.3/.6/1, 12/24 crown divisions and gravity converge; 277 accepted increments. Max independent force residual 0.000772257 N; max moment residual 0.031146631 Nmm. Five critical and three general assertions use coupled flexible kernel, plus HB01 independent actual deformed overhang section moment 28484.999928694 Nmm vs FE 28484.999928707 Nmm. CF05 compares installation gross M1 and rod stresses; earlier B1 CF05 verifies local strip. Two actual nut opening/reseating cycles at 1 and 2 kN preload. Installed state signature equivalent coincident load positions invariant, changed location invalidates. Original low-preload coupled paths remain unresolved, last states 206.375 and 205.057 N. Do not conflate 2 kN benchmark with original 0.97217 kN case. Small-displacement saturation receipt 99.9987/99.9995% at 247.489/247.551 N. Actual browser source not accessible from local runtime (GitHub DNS resolution failure); source scripts parsed and real kernels executed. No installed allowable or external validation asserted.

### B2 checkpoint
Production 828d769; evidence agents/pu-a1-b2-falsifiers.mjs and agents/pu-a1-b2-evidence.json. 18/18 equilibrium paths, 718 increments; force residual maximum .00883556 N and moment .0390903 Nmm. 36 per-leg strip hand comparisons, 18 each root, curved beam, net area and deformed overhang moment; 5 critical + 2 general assertions. Nine mesh pairs: flange max 0.0823%, net max 0.6408%, crown max 13.3877%, thread max 12.5926%; do not describe rod mesh convergence as validated. B1-R regression 12/12 and all nine assertions passed on B2 source (719 increments; elastic screen warnings cause additional event bracketing). Low-preload original geometry retested at configurable .001 N solver tolerance: 24/48 last payload 206.367/205.045 N, independent force residual maxima .00049467/.00004763 N. Numerical termination remains. B2 corrects actual offset force virtual work but does not add transverse structural DOFs; plate/washer tilt and extra out-of-plane rod moment remain unresolved. Net-section checks are elastic simplified with gross shear area; no rupture claim. Source SVG changes only; browser not replayed. No installed allowable or merge.

### B3 checkpoint
Production 50e23ae; evidence agents/pu-a1-b3-falsifiers.mjs and agents/pu-a1-b3-evidence.json. 18/18 actual flexible paths, 829 increments, max force residual .000698097 N, max moment .0112874 Nmm. 36 leg comparisons each for five critical falsifiers: engagement/stripping, annular pressure, hole/ligament, punching, condensed rotational equilibrium; four general checks: no locknut credit, invalid footprint no bearing/punching credit, blank inputs remain unassessed, open axial seat zero axial demand. Three sections × three mesh resolutions (24/48/96) all nine paths reached input payload. Maximum 48/96 rod stress differences using larger value denominator: crown .756%, thread 1.639%. Compare prior 12/24 >10% variation; use finer mesh for selected critical cases. Explicit optional rotational stiffness sensitivity is not a solved 3D joint; full-contact trial invalid on negative minimum pressure, no capacity credit. Nominal shear criteria not code rated joint capacities, washer bending is radial strip only, locking and actual local pressure unresolved. B2 original low-preload partial path not claimed solved. Source syntax parsed; Chromium UI replay not established.

## 5. Next five tasks
1. B4 — 12 carrier shell/global piping configurations, explicit OD/thickness/pressure/temperature/support boundaries; EQ23/24; 5 critical + 2 general falsifiers. Distinguish shell local screening from qualified resistance, carry over unresolved transverse compatibility.
2. B5 — 30 end-to-end configurations, all 22 original equation topics plus carrier mechanisms, browser UI/interop, integrated warning and export consistency; 7 falsifiers.
3. IR — independent three-level engineering assessment, original-source and hand benchmarks; owner confirmation before onboarding.
4. Findings reconciliation — all 20 original work packages, no unsupported closure, resolve or disclose unresolved transverse moment, preload retention and original low-preload path.
5. Release reconciliation — full regression, UI/exports and owner approval, no merge without explicit Approved.

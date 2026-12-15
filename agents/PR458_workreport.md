# PR458 — PU-A1 combined failure-mechanism audit

## 0. PR Mission Control

| Item | State |
|---|---|
| Mission | Correct physical pickup-support mechanics and corresponding failure illustrations |
| Source | Owner: large pipe supports small pipe; two nuts below M1 per main U-bolt leg; small pipe vertical load only |
| PR | 458 — draft, unmerged |
| Branch | feat/pu-a1-integrated-failure-audit-b1 |
| Base | 187a28d137196b2aef28cafa04f327964729ea3f |
| Production checkpoint | 0d511125e0cebfe9f01b5e61f76178721ce1f5a4 |
| Production blob | 1ecd11507ad1af8b0de87839216c97c9ec1ce022 |
| Evidence checkpoint | 5e02982cff55f1691dbe601fbf56d41040803eef |
| Current HEAD | Resolve live branch; report commit follows evidence checkpoint |
| Current stage | Stage 3 — B1-R coupled planar corotational member model implemented and source-kernel validated |
| Last completed stage | Stage 2 axial seating and installation-strip correction |
| Engineering status | Selectable flexible corotational M1 with single-plane rigid carrier and idealized washer/guide geometry; low-preload contact termination remains unresolved |
| Exact next action | B2: derive compatible section, flange/washer/rod stress and deformation checks from the coupled state; reconcile low-preload force residual, actual browser figures and scope limits in same batch |

### Handover in 60 seconds
In B1, the two flexible Clamp copies gained axial seat release/reclosure and physical installation strip width independent of future load positions. B1-R adds optional Flexible beam M1 to existing corotational RG and PL worker kernels: independent member nodes at both nut positions, centre, ends and active load positions, shared finite rotation, gravity loads, axial seating and guide equilibrium. New case defaults retain historical Rigid reference and the UI has an explicit selectable Flexible beam option; no silent change of previously saved model. M1 computed shape and elastic stress are returned. Installed-state replay now includes flexible M1 coordinates and active geometric load nodes in identity. Contact torque bound and applied torque exported by small-displacement Clamp. Most important open risk: original 0.97217 kN/leg fitted μ=.30 coupled paths stop near 205–206 N; 48 mesh maximum independent force residual .0650 N exceeds prior .05 N tolerance. Carrier rigidity, one plane, centre contact normal, pinned equivalent bolt end, no washer tilt/plate shell or longitudinal sharing still limit model. Do not use trial limit as allowable. No merge or deployment.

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
| Actual section stress and flange/rod compatibility | Critical | IN_PROGRESS | B2 | Gross section stress and actual moment now returned; plate/washer compatibility pending |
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

## 4. Validation
B1 evidence retained in agents/pu-a1-b1-falsifiers.mjs and agents/pu-a1-b1-evidence.json (140 states, 38 open, 10/12 paths). B1-R exact production evidence: agents/pu-a1-b1r-falsifiers.mjs and agents/pu-a1-b1r-evidence.json. All 12 new coupled paths at 2 kN initial force/leg, 0.3 kN payload, nominal/fitted, μ=.3/.6/1, 12/24 crown divisions and gravity converge; 277 accepted increments. Max independent force residual 0.000772257 N; max moment residual 0.031146631 Nmm. Five critical and three general assertions use coupled flexible kernel, plus HB01 independent actual deformed overhang section moment 28484.999928694 Nmm vs FE 28484.999928707 Nmm. CF05 compares installation gross M1 and rod stresses; earlier B1 CF05 verifies local strip. Two actual nut opening/reseating cycles at 1 and 2 kN preload. Installed state signature equivalent coincident load positions invariant, changed location invalidates. Original low-preload coupled paths remain unresolved, last states 206.375 and 205.057 N. Do not conflate 2 kN benchmark with original 0.97217 kN case. Small-displacement saturation receipt 99.9987/99.9995% at 247.489/247.551 N. Actual browser source not accessible from local runtime (GitHub DNS resolution failure); source scripts parsed and real kernels executed. No installed allowable or external validation asserted.

## 5. Next five tasks
1. B2 — 18 member/bolt/flange compatibility cases, resolve low-preload residual and stress accounting, update EQ04/05/07/13/14 plus actual deformation views. Reuse coupled state rather than adding an independent bolt load envelope.
2. B3 — 18 connection cases for stripping, washer, hole, punching and second-nut locking; revise EQ08–12.
3. B4 — 12 carrier shell/global piping configurations, explicit pressure/thickness/boundaries; EQ23/24.
4. B5 — 30 end-to-end configurations, all 22 original equation topics, browser UI/interop, 7 falsifiers on integrated assembly.
5. IR — independent three-level engineering review; reconcile remaining limitations and owner acceptance; no merge without Approved.

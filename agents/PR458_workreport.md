# PR458 — PU-A1 combined failure-mechanism audit

## 0. PR Mission Control

| Item | State |
|---|---|
| Mission | Correct the physical pickup-support load path and matching failure-mechanism explanations |
| Source | Owner: large pipe supports small pipe; two nuts below M1 per main U-bolt leg; small pipe vertical load only |
| PR | 458 — draft, unmerged |
| Branch | feat/pu-a1-integrated-failure-audit-b1 |
| Base | 187a28d137196b2aef28cafa04f327964729ea3f |
| Production checkpoint | 7505a638640919c168b2ffb5333933b46c40604f |
| Production blob | 93ee07778b91b8c122499751e2ed1925542933e7 |
| Evidence checkpoint | ab5a642731f79093746f4f20a02787706471b32a |
| Current HEAD | Resolve branch live; report and receipt commits follow production checkpoint |
| Current stage | Stage 2 — B1 partial implementation and kernel validation |
| Last completed | Stage 1 source audit |
| Engineering status | B1 axial seating and installation strip validated; finite-rotation coupling not established |
| Exact next action | Reconcile flexible beam and RG finite-rotation equations, resolve fitted 0.30 friction paths, browser replay and figure consistency |

### Handover in 60 seconds
The two existing worker/main flexible Clamp copies now use independent relative axial seat DOFs and active-set complementarity. Open nut carries zero axial reaction; unload reseats. Lower contact remains unilateral, ideal lateral guide unchanged. Present mode and installation-only strength screen use physical bearing footprint; historical empirical position-dependent spread retained as labeled sensitivity. Corrected EQ01/02/03/06 and common friction-arrow directions. Highest risk: small displacement and tied lateral guides cannot establish global finite-rotation slip or full multi-bolt capacity. Existing RG cases are rigid-member references, not integrated proof. No merge or deployment.

## 1. Mission and engineering intent
Avoid crediting the supported pipe as restraint. Retain primary bearing and second locking nut geometry. Separate serviceability, contact events, stress crossing, and numerical nonconvergence. Reuse flexible and RG engines; no artificial strength or certified capacity claim. Owner basis and full roadmap: https://docs.google.com/document/d/1yfOklOXZ0MHeP9NAMWXCVHBj31Qh1V1Wb4iHgBgc-hM/edit

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Axial nut seating | Critical | VALIDATED | B1 | CF04, 38 open states and reclosure |
| Installation strip independence | Critical | VALIDATED | B1/B2 | CF05 |
| EQ01–03/06 illustrations | High | IMPLEMENTED | B1 | Source corrected; browser pending |
| Finite-rotation flexible equilibrium | Critical | IN_PROGRESS | B1 | RG independent reference only |
| Fitted μ=.30 continuation | High | INVESTIGATING | B1 | 2 numerical unresolved paths at 250 N |
| Carrier wall and global loads | Critical | NOT_STARTED | B4 | No claimed capacity |
| Remaining member/hardware/figure work | High | NOT_STARTED | B2/B3/B5 | Owner combined register |

## 3. Engineering Item Register
| ID | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|
| ISS-001 | Critical | VALIDATED | Bilateral nut axial tie replaced by active-set unilateral axial seat | Yes |
| ISS-002 | Critical | IMPLEMENTED | Friction arrows corrected and actual assembly depicted | Yes |
| ISS-003 | Critical | IMPLEMENTED | Remove fictitious rigid wall and split contact opening figure | Yes |
| ISS-004 | Critical | VALIDATED | Present installation strip width independent of future positions | Yes |
| ISS-005 | High | INVESTIGATING | Fitted μ=.30 numerical termination | Yes |
| RISK-001 | Critical | IN_PROGRESS | Rigid RG and flexible small-displacement models not fully coupled | Yes |
| RISK-002 | High | ACCEPTED | Lateral guidance and equal bolt-plane sharing still idealized; results conditional | Yes |
| DEC-001 | High | ACCEPTED | Keep legacy empirical spread as historical sensitivity, not present stress resistance | Yes |
| IMP-001 | High | NOT_STARTED | Shared dynamic SVG generator and all remaining EQ diagrams | Yes |
| IMP-002 | Critical | NOT_STARTED | Carrier local shell and global piping stress, actual hardware/plate compatibility | Yes |

## 4. Validation
Executable: agents/pu-a1-b1-falsifiers.mjs; numerical receipt agents/pu-a1-b1-evidence.json. 12 paths (nominal/fitted × μ=.3,.6,1 × 24/48 arc divisions), 10 complete; 140 accepted equilibrium states, 38 with open nut, 102 seated. Maximum force residual 3.55249e-8 N, moment residual 2.18130e-6 Nmm. Both fitted μ=.3 paths unresolved at 250 N, not physical collapse. All five critical and two general falsifier assertions passed across the two actual kernels. CF01/02/03/GF01 used existing rigid RG; CF04/05/GF02 revised flexible solver. No combined finite-rotation proof. No Chromium UI replay: environment could not resolve raw.githubusercontent.com; source syntax parsed and actual worker functions executed. No actual installed allowable capacity asserted.

## 5. Remaining five batches
1. B1-R: finish coupled finite-rotation flexible load path, investigate two numerical paths, replay 12 paths and seven falsifiers on integrated model; browser evidence for EQ01/02/03/06.
2. B2: 18 member/bolt/flange stress compatibility cases and corresponding diagrams.
3. B3: 18 hardware, thread, bearing, punching and locknut cases.
4. B4: 12 carrier pipe shell/global piping cases.
5. B5: 30 end-to-end configurations, all 22 equation topics, 14 existing + two added carrier mechanisms, independent three-level review. Keep warnings, no merge without Approved.

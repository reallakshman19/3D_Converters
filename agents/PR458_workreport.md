# PR458 — PU-A1 combined failure-mechanism audit

## 0. PR Mission Control

| Item | State |
|---|---|
| Mission | Correct physical pickup-support mechanics and corresponding failure illustrations |
| Source | Owner: large pipe supports small pipe; two nuts below M1 per main U-bolt leg; small pipe vertical load only |
| PR | 458 — draft, unmerged |
| Branch | feat/pu-a1-integrated-failure-audit-b1 |
| Base | 187a28d137196b2aef28cafa04f327964729ea3f |
| Production checkpoint | 4e2bef861743790290bb089d80b489baa8ec81a4 |
| Production blob | 000d46a9323147662d7b57cb046c96f9ac531280 |
| Evidence checkpoint | a373c200b746ddd1a540e1e24fbf7ca587e66f27 |
| Current HEAD | Resolve live branch; report commit follows evidence checkpoint |
| Current stage | Stage 7 — B5 integrated validation complete within demonstrated scope |
| Last completed stage | Stage 6 — B4 carrier ring/span screens |
| Engineering status | B5-B actual browser 31/31 and 279/279, 48 captures; physical qualification and presentation findings open |
| Exact next action | Onboard IR after explicit owner confirmation; 20 WP reconciliation and consolidated corrections |

### Handover in 60 seconds
B4 transfers the equal-and-opposite solved contact force and torque to the carrier, separating net pipe loading from clamp compression. Explicit wall, effective axial width, harmonic count, temperature/material properties, pressure/end condition, spans, torsional restraints and signed baseline section actions. Local inextensional Fourier ring excludes n=1 and mean tangential rigid modes; pressure hoop from Lamé added, not pressure stiffening. Global simply supported span uses actual F and explicitly selected torque restraints, positive axial cut-face bending and baseline pressure/axial/biaxial/torsion. No restraint, thickness or material property inferred; missing checks remain unassessed. EQ23/24 added. 12/12 real flexible paths, 896 accepted increments, 5 critical + 4 general assertions. Independent diametral ring moment within .7752% at 128 harmonics, diameter closure within .000067%; 16–128 harmonic sensitivity recorded. All sample local utilization peaks >1 for assumed 40 mm width; 3 mm wall produces >5% ovalization, small-deformation invalid warning. No physical collapse prediction. Highest risk: rigid carrier feedback, unknown effective width, pressure-stiffened shell/indentation/buckling, and true transverse plate/washer/rod feedback remain unresolved. B5 next integrated UI/export and warning consistency. Chromium exists; current raw GitHub DNS still fails. No merge/deployment.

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
| Carrier shell and global piping | Critical | IMPLEMENTED | B4 | 12 paths, analytical ring/span screens; shell width and feedback not validated |
| EQ23–24 | High | IMPLEMENTED | B4 | Source diagrams and navigation added |
| Local carrier shell qualification | Critical | IN_PROGRESS | B4/B5/IR | One-way ring approximation; external shell benchmark and effective width pending |
| B5 source-kernel integration | Critical | VALIDATED | B5-A | 18 post-fix paths, 832 increments, 144 checks; prior B4 12 paths, 896 increments, 9 assertions |
| Pickup worker kernel replay | High | VALIDATED | B5-B | 8 paths, 333 increments, 64 checks |
| Browser visual replay and full mechanism figure register | High | VALIDATED | B5-B | 31/31, 279/279, 48 captures, 3 mode exports; ISS-010/011 open |
| Coupled preload and installed state transfer | High | VALIDATED | B5-B | 4 coupled paths, 4 transfer paths, 2 unknown cases and 2 scalar probes; actual source |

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
| IMP-002 | Critical | IN_PROGRESS | Carrier ring/span screens and hardware screens implemented; shell/plate compatibility remains | Yes |
| RISK-003 | High | INVESTIGATING | Flexible installed-state replay identity includes active load nodes; actual replay via browser not checked | Yes |

| ISS-006 | Critical | VALIDATED | Offset force rotational virtual work omitted; corrected | Yes |
| ISS-007 | High | VALIDATED | Selected 48/96 mesh pairs crown <.76%, root <1.64%; wider configurations not proven | Yes |
| DEC-003 | High | ACCEPTED | Use actual per-leg reactions for strip screens; no inferred transverse moment or full annulus credit outside footprint | Yes |
| RISK-004 | Critical | IN_PROGRESS | True transverse plate/washer/rod coupling remains unmodeled; carry into B3 | Yes |

| DEC-004 | High | ACCEPTED | Primary-nut engagement only; no second-nut credit or truncated punching perimeter credit | Yes |
| DEC-005 | High | ACCEPTED | Washer strength and transverse rotational stiffness explicit optional inputs, no assumed default | Yes |
| RISK-005 | High | INVESTIGATING | Locking procedure/preload retention unverified; no calculated locknut contribution | Yes |

| DEC-006 | High | ACCEPTED | Carrier pressure, effective ring width and restraint entered explicitly; no automatic nominal NPS properties or torsional restraint | Yes |
| RISK-006 | Critical | INVESTIGATING | One-way ring omits local 3D contact/pressure stiffening, indentation, buckling and shell feedback; small-deformation and thin-wall limits warned | Yes |
| DEC-007 | High | ACCEPTED | Global positive axial cut-face actions; pressure plus baseline section loads; transverse shear reported separately from nominal bending-extreme VM | Yes |

| ISS-008 | High | VALIDATED | Carrier warnings aggregated across all accepted steps with first stage and payload; corrected RG kernel replay; browser pending | Yes |

| ISS-009 | High | VALIDATED | Corrected hash/semantic readback; actual Chromium 31/31, 279/279 | Yes |
| ISS-010 | High | INVESTIGATING | EQ20 and EQ24 SVG label clipping; EQ04 force-body distinction needs clarity | Yes |
| ISS-011 | High | INVESTIGATING | Coupled preload warning labels rigid bracket for flexible M1; carrier applicability history not surfaced in PL steps | Yes |

## 4. Validation
B1 evidence retained in agents/pu-a1-b1-falsifiers.mjs and agents/pu-a1-b1-evidence.json (140 states, 38 open, 10/12 paths). B1-R exact production evidence: agents/pu-a1-b1r-falsifiers.mjs and agents/pu-a1-b1r-evidence.json. All 12 new coupled paths at 2 kN initial force/leg, 0.3 kN payload, nominal/fitted, μ=.3/.6/1, 12/24 crown divisions and gravity converge; 277 accepted increments. Max independent force residual 0.000772257 N; max moment residual 0.031146631 Nmm. Five critical and three general assertions use coupled flexible kernel, plus HB01 independent actual deformed overhang section moment 28484.999928694 Nmm vs FE 28484.999928707 Nmm. CF05 compares installation gross M1 and rod stresses; earlier B1 CF05 verifies local strip. Two actual nut opening/reseating cycles at 1 and 2 kN preload. Installed state signature equivalent coincident load positions invariant, changed location invalidates. Original low-preload coupled paths remain unresolved, last states 206.375 and 205.057 N. Do not conflate 2 kN benchmark with original 0.97217 kN case. Small-displacement saturation receipt 99.9987/99.9995% at 247.489/247.551 N. Actual browser source not accessible from local runtime (GitHub DNS resolution failure); source scripts parsed and real kernels executed. No installed allowable or external validation asserted.

### B2 checkpoint
Production 828d769; evidence agents/pu-a1-b2-falsifiers.mjs and agents/pu-a1-b2-evidence.json. 18/18 equilibrium paths, 718 increments; force residual maximum .00883556 N and moment .0390903 Nmm. 36 per-leg strip hand comparisons, 18 each root, curved beam, net area and deformed overhang moment; 5 critical + 2 general assertions. Nine mesh pairs: flange max 0.0823%, net max 0.6408%, crown max 13.3877%, thread max 12.5926%; do not describe rod mesh convergence as validated. B1-R regression 12/12 and all nine assertions passed on B2 source (719 increments; elastic screen warnings cause additional event bracketing). Low-preload original geometry retested at configurable .001 N solver tolerance: 24/48 last payload 206.367/205.045 N, independent force residual maxima .00049467/.00004763 N. Numerical termination remains. B2 corrects actual offset force virtual work but does not add transverse structural DOFs; plate/washer tilt and extra out-of-plane rod moment remain unresolved. Net-section checks are elastic simplified with gross shear area; no rupture claim. Source SVG changes only; browser not replayed. No installed allowable or merge.

### B3 checkpoint
Production 50e23ae; evidence agents/pu-a1-b3-falsifiers.mjs and agents/pu-a1-b3-evidence.json. 18/18 actual flexible paths, 829 increments, max force residual .000698097 N, max moment .0112874 Nmm. 36 leg comparisons each for five critical falsifiers: engagement/stripping, annular pressure, hole/ligament, punching, condensed rotational equilibrium; four general checks: no locknut credit, invalid footprint no bearing/punching credit, blank inputs remain unassessed, open axial seat zero axial demand. Three sections × three mesh resolutions (24/48/96) all nine paths reached input payload. Maximum 48/96 rod stress differences using larger value denominator: crown .756%, thread 1.639%. Compare prior 12/24 >10% variation; use finer mesh for selected critical cases. Explicit optional rotational stiffness sensitivity is not a solved 3D joint; full-contact trial invalid on negative minimum pressure, no capacity credit. Nominal shear criteria not code rated joint capacities, washer bending is radial strip only, locking and actual local pressure unresolved. B2 original low-preload partial path not claimed solved. Source syntax parsed; Chromium UI replay not established.

### B4 checkpoint
Production 824786e; evidence agents/pu-a1-b4-falsifiers.mjs and agents/pu-a1-b4-evidence.json. 12/12 actual flexible paths (3/5/8 mm wall × 0/2 MPa × left/both torsion restraint), 896 increments; max force residual .000575903 N, max moment .00968791 Nmm. 5 critical falsifiers: equal/opposite transferred carrier loads, Lamé pressure boundaries, span equilibrium/deflection, torque restraint balance, independent diametral ring. 4 general checks: width scaling, rotation symmetry, missing thickness/unrestrained torque remains unassessed, equal pressure hydrostatic closed-end stress. Ring analytical moment 17395.63528 Nmm vs 17260.78539 at 128 harmonics (.7752%); diametral closure .291401379 vs .291401185 mm (.00006644%). 16/32/64/128 harmonic sweep retained. Benchmark 114.3 mm OD, entered effective width 40 mm, 2 kN/leg, .15 kN payload; 3/5/8 mm walls at 2 MPa both-end torsion restraint give local hoop screens 962.52/347.91/136.53 MPa vs global nominal VM 34.08/20.82/13.38 MPa; ovalization 5.535/1.132/.254%. 3 mm case outside small-deformation range; thick 8 mm ring outside thin-strip approximation; no physical capacity claim. Global one-plane transfer only, baseline loads entered at section, no complete piping code or span-wide stress evaluation. No local-global multiaxial shell combination, pressure stiffness or compliant carrier. Browser replay attempted: Chromium installed, raw.githubusercontent.com DNS unresolved. No deployment or merge.


### B5-A integrated source-kernel checkpoint
Exact production unchanged: 824786ef036efa8cb677a06c08c311b02c4bdf42; blob 24898d07cf4eab759d0fc9d48b9084e248d16041. Independent B4 replay 12/12, 896 increments, all 9 assertions reproduced. Additional B5 exact-source 18/18 rigid/flexible and nominal/fitted paths, 832 increments; 5 critical and 2 general assertion families each passed 18/18 (126 checks). Combined 30/30 paths, 1,728 increments. All 24 EQ IDs present; source syntax parsed. JSON serialization and CSV field schema checked, not actual UI download/reopen. No browser replay: Chromium present, GitHub DNS resolution failed. Tests: agents/pu-a1-b5-falsifiers.mjs; receipt: agents/pu-a1-b5-evidence.json. ISS-008: showCarrierAudit displays detailed carrier warnings only from final state; earlier applicability warnings can be absent from the visible aggregate despite preserved per-step receipts. Fix and replay across both RG and pickup worker paths; no premature qualification. Low-preload termination, 3D shell/contact, joint compatibility and locknut retention remain open. B5-A source-kernel stage complete; B5-B browser, export/reopen and actual figure semantics still outstanding. No production change/merge/deployment in B5-A.


### B5-A warning correction and replay
Production 4e2bef861743790290bb089d80b489baa8ec81a4, blob 000d46a9323147662d7b57cb046c96f9ac531280. ISS-008 corrected in RG and pickup worker copies: aggregate distinct carrier warnings over accepted increments, including first stage and payload, in existing result warnings so the current UI and result JSON can consume them. No changes to mechanical equations or input defaults. Actual corrected RG source replay 18/18, 832 increments, 5 critical and 3 general families, 144/144 checks; all 18 configurations retained path-level carrier warnings. Previous B4 independent 12/12 replay at 824786e is separately identified in receipt; not a post-fix B4 run. All 24 equation IDs and script syntax checked. Pickup worker source parses but its runtime and UI not independently replayed. Browser/actual figures, JSON download and reopen, CSV download, partial paths and other solver modes still need actual execution. No merge or deployment.


### B5-B browser evidence preparation and actual pickup-kernel replay
Production unchanged: 4e2bef861743790290bb089d80b489baa8ec81a4 (blob 000d46a9323147662d7b57cb046c96f9ac531280). Exact pl-worker-source RGSolver independently executed on eight nominal/fitted × rigid/flexible × baseline/missing-wall cases, 333 accepted increments, 64/64 assertions (5 critical, 3 general families). Evidence agents/pu-a1-b5b-pickup-evidence.json; uses B5 falsifier harness with worker id changed to pl-worker-source and case kinds restricted to baseline/blank wall. This is worker-kernel evidence, not full PLCoupled UI execution. Source inspected: all 24 equation articles, 24 navigation buttons and 38 SVGs (EQ01–14 two each; EQ15–24 one each). Rendering and diagram semantics not certified by count. Original low-preload 0.9721716023621364 kN/leg, mu=.3, 24/48 divisions replayed at .001 N tolerance: 52/48 accepted increments, last payload 206.367184/205.045188 N, force residual .000494671/.000047633 N, moment residual .0283520/.1024932 Nmm. Both report partial equilibrium; termination residual .0057691/.0030437 N, not a physical limit. Actual browser runner agents/pu-a1-b5b-browser.py; branch-only non-gating workflow .github/workflows/pu-a1-pr458-browser-evidence.yml. Intended 30 RG configurations plus low-preload sensitivity, 48 desktop/mobile equation snapshots, actual JSON/CSV and reopen, empirical/present and scalar preload probes. Local Chromium cannot resolve GitHub DNS. Workflow state at this report: [{"id":49562550524,"name":"PU-A1 PR458 browser evidence (non-gating)","status":"completed","conclusion":"success"},{"id":49562784815,"name":"PU-A1 PR458 browser evidence (non-gating)","status":"completed","conclusion":"success"}]; no browser execution or screenshot claimed. Full coupled preload, manual figure review and evidence retrieval remain pending. No merge or deployment.


### B5-B browser runner environment reconciliation
Run 49562784815 job 152606774985: checkout and pip install succeeded, Playwright 1.51 dependency installation failed on Ubuntu 26.04, actual browser evidence step skipped and no artifact uploaded. Workflow-level success reflects non-gating continue-on-error, not browser success. Corrected workflow at 57435b8760a4c52214f87a01af55ad3ea0df335b pins Ubuntu 24.04 and waits for local HTTP server. New run 49562923811 in_progress null; check job logs/artifact before reporting results. No production source change.


### B5-B actual Chromium execution and preload transfer — evidence checkpoint
Production remains 4e2bef861743790290bb089d80b489baa8ec81a4, blob 000d46a9323147662d7b57cb046c96f9ac531280. Browser run 49562923811 job 152607273570 on Ubuntu 24.04 executed successfully and uploaded artifact 16892102667 (12,888,756 bytes, 84 files, SHA256 d2440c03993b85acc961b2465e7d0397a1a55e4db4373b18bd858b89ed47f8c6). Actual evidence: 48/48 desktop/mobile equation navigation/visible SVG captures, 3/3 additional modes (empirical, present, scalar preload) calculated and downloaded JSON, zero page errors. RG 0/31 passed because all timed out at the initial readback predicate before numerical checks; do not describe these as 31 solver failures. First failure screenshot shows case hash ca07ec8f, independently reproduced by applying the runner configuration to actual archived base-case.json and hashing JS JSON.stringify. This confirms first import accepted expected input; precise cause of predicate timeout not independently demonstrated. Corrected harness at 41687959e12ea3b7efd9f6b9e5190e34acfcb4ed uses string hash from serialized case, semantic Python dictionary readback, unique case IDs, result invalidation check and phase/hash diagnostics. Corrected run 49565230185 in progress when checked; actual RG calculation/download/reopen remains pending. Full archive copied to shared Drive: https://drive.google.com/file/d/1ebPZG78wWtXa8SJaZ9paSEzlO6SNnkaz/view . Reviewed diagram/top-content montages of all 48 images: panels render at both widths; EQ20 friction-moment label and EQ24 support-condition label run against/beyond SVG edge; EQ04 assembly load arrow appears in rod reaction explanation and needs clearer body attribution. No claim of full semantic or geometry correctness.
Exact coupled preload and transfer source checks: agents/pu-a1-b5b-preload-falsifiers.mjs and agents/pu-a1-b5b-preload-evidence.json at cb3a216b2f3756dc3d226f1531bb933d1efa8014. Four known-input coupled paths (36 increments): rigid/flexible 1 kN per leg to 1.5 kN inverse target, required angles 4.154652/4.237214 degrees; maximum target error <0.000001 N; zero turn preserves initial force. Two unknown starting force cases deliberately unassessed, no invented receipt. Four actual RG transfer paths (198 increments): matched state verified with unchanged node, friction, force, stress and contact; one installation record, no retightening; modified wall invalidates identity and uses new target-force installation (20 installation records each). Two scalar probes (known target and unknown input). 40 applicable assertions, six critical and five general families including scalar probes (24 known coupled + 2 unknown + 12 replay + 2 scalar). These are exact-source checks, not full coupled browser UI. PL coupled warning calls bracket rigid even when flexible M1 selected; record wording/coverage issue for consolidated correction, including installation carrier-screen warning history not yet surfaced in PL rows. No production change, no merge. Next: inspect corrected browser evidence; consolidate confirmed figure/PL presentation findings with IR review rather than repeated isolated production commits.


### B5-B corrected actual browser execution — completed within scope
Run 49565230185 job 152615486878 checked out 41687959e12ea3b7efd9f6b9e5190e34acfcb4ed; production blob 000d46a9323147662d7b57cb046c96f9ac531280 unchanged. Actual artifact 16892133184 downloaded and independently ZIP-inspected: 152 files, 27,657,792 bytes, SHA256 75c9c4b8d4ebd8bbc657681fb26db39817f644f9b4fb377a88c86f86fa0dcb55 matches CI. Shared Drive https://drive.google.com/file/d/1EoihHwAGNSlqe-DQ7qd2Zp0INFh1dNoo/view . Receipt: 31/31 browser cases, 1808 accepted increments, 30 completed selected paths and one retained partial diagnostic; 9 assertion families x31 =279/279; 48/48 desktop/mobile equation navigation/captures; 31 JSON result, 31 CSV, 31 saved cases and reopen verified; 3/3 additional mode JSON exports; zero page errors; 54 screenshots total. Low-preload last accepted payload 206.367183856 N, 80 increments, termination residual .0059390 N; not physical limit. ISS-009 harness correction validated, no production solver change. ISS-010/011 remain documented figure and PL scope/history corrections for consolidated review. Full coupled preload UI not replayed, source/transfer only. B5 integrated scope complete with stated limitations, next IR onboarding subject to owner confirmation, no capacity or merge claim.

## 5. Next five tasks
1. IR onboarding — prepare stage 1/2 independent review, concept/roadmap and evidence package after explicit owner confirmation.
2. IR — independent three-level assessment, independent shell/contact benchmark and original-source/hand calculations; owner confirmation before onboarding.
3. Findings reconciliation — map all 20 original work packages to evidence and unresolved limitations; prioritize true transverse contact, effective ring width/shell feedback, preload retention and low-preload path.
4. Targeted correction — consolidate IR-confirmed defects in substantial batch, rerun 30 configurations and critical falsifiers; do not claim unsupported capacity.
5. Release reconciliation — final cross-mode UI/exports/CI and owner decision. No merge without explicit Approved.


### Owner UI request — failure mechanism illustration and technical writeup audit
Production checkpoint 5c370134610b12fbcffa4841819a74ff2361a158; blob ed58e17b050e464e714dccec771be51c4f47ac0d. Replaced all 38 old equation-panel SVGs with 24 distinct audited vector diagrams and mechanism-specific explanations. Audit of three generated reference sheets (14 cases): wrong rod compression arrows, nut above M1 and reversed bearing/punching action, misleading locknut seating, M1 local/global deformation confusion and net-section crack attribution corrected; EQ20 and EQ24 label bounds resolved. Actual local Chromium set_content execution of full exact HTML, 48 desktop/mobile views, no clipped labels at viewBox boundaries, zero page errors; 8 critical and 5 general checks passed. All executable scripts and displayed formulas byte-identical; no capacity or calculated deformation claim. Other input-guide/method-only figures outside the 24 equation panels not comprehensively visually audited. Shared HTML https://drive.google.com/file/d/17V2ZEUKDqVs7oFPKmv9jaE4DNSuBzm6F/view and evidence https://drive.google.com/file/d/1WPUyx4cPTFcQCe6zrQc4ADPaGZmv2xoy/view?usp=drivesdk. ISS-010 addressed for equation panels. ISS-011 and physical carrier/contact qualification remain open. No merge. Next: IR on explicit owner confirmation; 12 reference configurations, 20 WP/14 mechanisms and ≥5% improvement rule.

# PU-A1 — EXT-B7–B9 mechanism benchmark

## 0. PR Mission Control
- PR460 draft, unmerged; branch feat/pu-a1-mechanism-benchmark-b7-b9; base fe86cd0e9e64758dd0b927da21e2b62d3fba2840; previous tested head 072b6038f625e6f7149f9b4c15ffc3a2639f7434.
- Current stage: owner-directed traceable record load/check UI and source replay; actual exact-production-head 57/57 Chromium CI and 59/59 computation assertions. Solver prefix unchanged. Next: obtain equivalent bare U-bolt preload/slip and nut-seat data; external independent review remains open.
- Handover: new conditional steel-ring strain comparisons with explicit nominal E, four genuine torque-slip observations, source limitations and three FEA domain comparisons. Highest risk: no equivalent full assembly experiment. Do not merge without Approved.

## 1. Engineering intent
Connect source observations to the actual production method. Three Castigliano thin-ring comparisons, three independent 4096-strip annular pressure integrations, three nominal straight/curved beam section action comparisons. All explicit analytical fixtures, not experimental cases or application defaults. Source reference: Roark circular-ring formulas, table 9.2; https://theorems.fr/en/tools/strength-of-materials-handbook/frames-arches-and-rings . Diameter spread = (pi/4-1/2) P Rm^3/EI. Iowa DOT original https://cdn-wordpress.webspec.cloud/intrans.iastate.edu/uploads/2019/06/U-bolt_connection_loads_in_overhead_sign_supports_w_cvr.pdf Figs 12–20, 27–30 and Table 1: Type A horizontal shear 36 kip (38 alternate), vertical one nut pull-out 25 kip, two nuts thread-region fracture 24 kip, Type B shear 35 kip. Approximate applied torque 30 lbf-ft per shank; retained force not measured. Crown strain 1250–1750 microstrain vs nominal yield strain 1241 microstrain (36 ksi / 29000 ksi). Elastic limit is not ultimate fracture. No curve digitization or inferred friction.

## 2. Mission status and failure mechanism links
| Mechanism | Production method / baseline lines | Status |
|---|---|---|
| C01 reference slip | frictionReference / empiricalCase 1145–1182 | 4 existing analytical filing comparisons, 2 configurations; physical slip pending |
| C01 nonlinear contact | evaluate 1545–1570 | no source-matched physical replay |
| C02 M1 | empiricalCase 1161–1173; sectionChecks 1511–1517 | measured M1 deflection pending |
| C03 crown/shank/root | sectionChecks 1504–1509 | 3 nominal stress comparisons; Iowa failure-location evidence only |
| Hardware stripping / seat | hardwareAudit 1403–1441; transverseSeat 1385–1401 | 3 numerical pressure comparisons; actual same-interface experiment pending |
| Carrier ovalization | carrierAudit 1456–1479 | 3 closed-form ring comparisons; no 3D shell capacity |
| Carrier pressure | carrierAudit 1442–1455 | existing 5 FEA results |

## 3. Item register
RISK-001 Iowa ultimate failure is not an elastic criterion. RISK-002 C01 physical rotational-slip source still unmatched. RISK-003 reduced ring not actual 3D shell indentation/collapse. RISK-004 numerical annular pressure does not verify contact stiffness or stripping. DEC-001 preserve production solver, explicit fixtures, no new defaults, no merge.

## 4. Validation
38/38 actual checks using extracted production functions and independent formula/quadrature, 9 new analytical rows, original 15 published comparisons separate. Not a browser rerun or physical assembly validation. Replay: node converters/engineering-calculations/supports/pu-a1-external/mechanism-verification.cjs. Receipt: converters/engineering-calculations/supports/pu-a1-external/mechanism-verification-results.json.

## 5. Next five tasks
EXT-B7: three measured elastic curves and measured retained load. EXT-B8: four true torque-slip configurations. EXT-B9: three physical local shell and three actual nut-seat profiles. EXT-B10: three-level independent review, five critical and two general falsifiers. EXT-B11: app tab integration, desktop/mobile and exports. No merge without Approved.

## 6. Consolidated B7–B11 continuation
- Prior HEAD a4192b1e9ef8142cef5600e41b181ebe04e17c20; production solver prefix exactly preserved in string comparison; only additive benchmark suffix changed.
- B7: Iowa original narrative: installation crown 1250–1750/1750/1250 µε, Type B BH5 significant plastic deformation ≈10 kip, ultimate ≈35 kip; no retained force; screenshot access failed; no measured elastic curve replay. B8: grouted clamp §3.4 measured axial slip 32/36/44 kN at 11/13/15 Nm, not rotational; no inferred friction. B9: Cornell 3 actual composite ring stiffness rows with independently reported supplier E=451 ksi, physical width 2 in, mean/outer diameter and width interpretation retained; no fitted Table 8 modulus; conditional only. Three numerical annular profiles already verified; Sheffield plate interface not same seat. B10: actual M1 small displacement beam law vs hand calc, 3 new action checks; three-level internal review (UI/export integration, evidence schema, computation); independent reviewer and physical assembly still outstanding. B11: new methods links, observations and comparisons in existing tab, JSON/CSV parity tests and scoped CI configured; no new defaults, no merge. CI execution pending actual job receipt.
- Actual kernel test 53/53; 15 mechanism comparisons (12 analytical, 3 conditional physical), plus existing 15 published rows. Ten observation/lead records no prediction. Conditional discrepancies are not passes. Source PDFs screenshots attempted and inaccessible. New script is shared by Node replay and browser worker.
- Cornell: CORNELL-1 measured 172 vs model 291.792 lbf/in (69.65%); CORNELL-2 measured 220 vs model 341.081 lbf/in (55.04%); CORNELL-3 measured 237 vs model 375.240 lbf/in (58.33%).
- RISK-005 source width and radius ambiguity, composite thickness nonuniform; conditional physical comparison, no transfer to steel shell. RISK-006 axial clamp slip not rotational. RISK-007 no browser receipt until actual workflow job verified. DEC-002 retain source mismatch instead of calibrating. DEC-003 shared worker and no production solver edits.
- Next five: (1) exact-head desktop/mobile CI, 55 expected assertions; (2) source matched elastic U-bolt 3 curves, independently measured retained force; (3) 4 true torque-slip configurations; (4) 3 local steel shell cases and 3 same-interface nut-seat profiles; (5) independent three-level review and closure. No merge without Approved.

## 7. Next-five consolidation — source and exact-head review
1. Exact prior browser run 49716229977 job 153148512285 succeeded: 55/55, 40 CSV records, no page errors, desktop/mobile numerical identity. Downloaded archive CRC and SHA-256 d7ff0a2c79caf8c7b3b8d26f2acfba5544521354b2e7506e8f0a9dcaf78afed5 verified, JSON exports equal; screenshots 1440×4050 and 390×9406. Drive copy https://drive.google.com/file/d/1D97w8HO1SNzyMOM4ta4rre30eLXVYhZQ/view.
2. Iowa direct source confirms 10 uniaxial gauges per Type A, 5 Type B; shank gauges 1.5 in above saddle; ~30 lbf-ft manually estimated torque, no retained leg load. Both vertical-test curves are only single-nut first test; second double-nut has ultimate result only. NCSU SMiRT21 paper 696 has 8 calibrated straight studs and direct preload, not U-bolt strain; numeric table images not available. No synthetic curves.
3. Four real torsional slip observations for 22 mm SUS304 shaft with 7 Nm screw tightening: untreated 9.39±0.10, A80 7.65±0.30, WA46 5.70±0.18, A24 8.33±0.46 Nm. Surface roughness depths 3.40,13.60,24.27,29.74 µm. Band clamp normal force/friction not independently measured; no mapped PU-A1 prediction.
4. Twelve actual steel-ring readings from two rings, three measurement points at 12/16 kN. Source 545 mm inside radius, 55 mm wall, 200 mm width, nominal E=200 GPa. Actual kernel read-only instrumentation captures signed inner hoop at load axis; equality of all original outputs proved. Predicted 107.581767/143.442356 µε; measured range 88–96/118–128. Source reports FEA 144 µε vs analytical 152 at 16 kN using same nominal E; source later fits effective moduli, not reused. Conditional discrepancy retained, no 3D saddle or fracture validation. DOE shell FEA source now records 44/119% beam stress discrepancy and 1.6 width factor, not comparable app output. No actual nut-seat pressure profiles found; Archer 2010 secondary lead retained.
5. Three-level internal review: UI visual desktop evidence and mobile assertions/export; data source links and exact specimen/loads; computation read-only instrument output equivalence, no inferred friction or fitted E. Independent reviewer not completed. Numerical checks 59/59, 42 comparisons, 19 physical observations/leads. New candidate browser assertions expected 57; actual receipt pending. No new defaults. Solver prefix byte-equivalent in source construction. Screenshot tool failed for external PDFs; no digitized chart claims.

### Engineering item register additions
- ISS-005: stale mission-control wording corrected. 
- RISK-008: band clamp torque cannot be translated from screw torque to PU-A1 normal resultant.
- RISK-009: steel-ring gauge bridge and nominal modulus cause conditional mismatch; preserve raw readings.
- RISK-010: global shell distortion and axial/local discontinuity stress outside ring screen.
- RISK-011: measured same-interface nut-seat profiles and U-bolt retained force missing.
- DEC-004: observe production inner hoop at load axis only inside benchmark copy; demonstrate exact original output equivalence.
- DEC-005: separate independent source comparison, scope comparison, and observation-only.

### Next five tasks
1. Verify exact new CI (57 expected browser assertions, 61 CSV rows) and archive receipts.
2. Obtain three bare U-bolt elastic curves with retained leg force; independently measured friction and four applicable torque-slip fixtures.
3. Investigate signed strain vs source three-dimensional gauge response and coupon E; no fit; three steel shell cases.
4. Recover three actual nut-seat profiles or commission instrumented test with explicit load and tilt; source gaps remain transparent.
5. Independent three-level review with min five critical and two general falsifiers; candidate closure without merge.

## 8. Exact candidate browser verification and three-level reviewer handover
Production checkpoint 2103a20f25368225429b5fb3732771d2dfefd792. Run 49717720985, job 153153438966, artifact 16962656486. Actual scoped job completed success, bundle consistency and real Chromium step passed. Downloaded ZIP CRC and SHA-256 79d96d8cef722b0ca1f0fb58594e705b84dfe947eb81b910c5520a80b80fff93 verified against GitHub artifact digest. 57/57 browser assertions; 59/59 component assertions; 42 numerical comparisons (15 previous reference rows, 12 additional analytical, 3 conditional composite, 12 conditional steel), 19 observation-only entries; 61 exported CSV rows and exactly 19 blanks in app column. Exported JSON identical to execution results; desktop/mobile parity and zero page errors. Screenshots desktop 1440×5577, mobile 390×13351. Drive copy verified SHA-256 identical: https://drive.google.com/file/d/18eENQgLeoveKxFLsTZ0Vf1i0iNTBZ2Na/view. Reviewed desktop screenshot; mobile browser assertions pass, but long vertical table content remains a usability improvement (not evidence of defect in mechanics).

### Living status and issue register
| Item | Status | Evidence |
|---|---|---|
| Exact-head browser, data exports | VALIDATED | 57/57; CRC, SHA-256 and desktop/mobile parity |
| Core engineering method observation | VALIDATED | 59/59 checks, signed inner stress observation exactly preserves original function outputs |
| Iowa curved U-bolt physical replay | INVESTIGATING | Retained leg force absent; double-nut specimen has no strain series |
| Rotational slip experiments | IN_PROGRESS | 4 torsional measurements, non-equivalent band clamp; no normal force or independent friction |
| Steel ring physical benchmark | VALIDATED comparison only | 12 conditional readings, model overpredicts 12.06–22.25%; ≈0.39% below source nominal ANSYS strain; no fitted modulus |
| Nut-seat contact profiles | INVESTIGATING | Same-interface measured profiles not recovered |
| Independent third-party review | NOT_STARTED | Internal three-level source/code/evidence audit done; reviewer packet below |

### Independent reviewer assignment (read-only, no merge authorization)
Reconcile against production checkpoint 2103a20f25368225429b5fb3732771d2dfefd792 and exact CI artifact, not a newer untested candidate. Read main solver and benchmark adapter; open source Table 2 in 2024 steel-ring calibration paper and Table I in torque-slip study. Level 1: independently exercise desktop and 390 px mobile, keyboard, methods links, observation-only rows and JSON/CSV roundtrip. Level 2: independently reconcile all 42 numerical records and 19 observation records, confirm source identities, units, six paired torque/preload interpretations, 12 steel readings from only two rings/two load levels, missing normal force/retained preload and no silently fitted inputs. Level 3: independently derive Lamé, ring-force Fourier model and measured hoop strain projection, annular seat pressure and C01/C02/C03 action equations; verify that the read-only instrument captures the actual inner fibre and leaves all original outputs unchanged. Distinguish nominal E=200 GPa and source effective E derived from calibration. Reconcile 0.39% nominal FEA difference with 12–22% measured discrepancies; challenge sign, force convention, gauge conversion, axial strain, finite contact patch, shell dimensionality and width. Check at least five critical falsifiers (source equivalence, no circular calibration, load-path identity, solver invariance, failure-vs-observation semantics) and two general falsifiers (browser/export parity, provenance/unique identities). Report disagreements, independently calculated evidence and recommended priority; do not claim full-assembly capacity or merge. 

### Reconciled next five work packages
1. Source-matched curved U-bolt elastic replay: 3 curves, independently retained preload, gauge coordinates and geometry; contact source authors if owner authorizes or prepare actual fixture protocol.
2. Bare U-bolt rotation: 4 applicable configurations with independent normal resultant, friction and measured onset/rotation; do not use band-clamp screw torque as U-bolt force.
3. Steel ring/shell: resolve signed hoop/bridge/E sensitivity; 3 independent matched steel shell cases; report pressure, width, contact and axial effects separately.
4. Nut-seat mechanics: 3 measured same-interface pressure profiles with force and tilt; distinguish full/partial contact and elastic seat stiffness.
5. Independent three-level review of actual candidate and evidence; minimum five critical and two general falsifier families, report residual physical uncertainty, candidate closure only when evidence supports it; never merge without Approved.

## 9. Owner-requested traceability / load and check
Owner direction: validated record should be traceable, load and check option and explanative. Decision DEC-006: load immutable, tested record into isolated component inspector rather than overwriting incomplete design geometry. All 61 records available before bulk execution: 42 calculation records and 19 observations. 42 baseline app values extracted from verified CI artifact 16962656486 at 2103a20f25368225429b5fb3732771d2dfefd792; SHA-256 79d96d8cef722b0ca1f0fb58594e705b84dfe947eb81b910c5520a80b80fff93; mechanism values independently reconciled to committed receipt. Each numeric record exposes source location, pinned production method, original exact inputs with units, reference and formula, signed discrepancy and fresh runtime result, separate recorded value and rerun difference. No fabricated prediction for observations. Dedicated single replay for preload, slip and pressure; actual mechanism suite rerun then exact row selected (no cached output). Strict exact numerical reproduction and input identity; no engineering acceptance threshold added. Export individual record receipt (including current result when checked), and extend CSV with stable record IDs, source URL/locator, production method link, archived value and tested commit. Design workspace remains untouched. Original solver prefix unchanged. New browser checks cover all 61 loads, 42 numerical reruns, 19 observation-only controls, stale selection reset, source links, CSV identity, individual export, mobile check, existing 57 checks. Status IMPLEMENTED; exact new Chromium CI pending. RISK-012: mechanism replay runs full small suite; no false claim of per-case kernel dispatch. RISK-013: exact recorded float equality is a reproducibility check, not physical acceptance. Independent physical reviewer and source-matched experiments remain pending.

- Packaging refinement: embed exact serialized validated-record snapshot bytes (avoid JS/Python floating-point serialization mismatch); show full numeric precision, recorded signed discrepancy before rerun, exact machine-readable fixture, original input file and tested commit links. Observation records also link to relevant source methods where identifiable, with no prediction. No solver changes.

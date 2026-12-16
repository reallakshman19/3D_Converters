# PU-A1 — EXT-B7–B9 mechanism benchmark

## 0. Mission control
Base fe86cd0e9e64758dd0b927da21e2b62d3fba2840; branch feat/pu-a1-mechanism-benchmark-b7-b9; PR460 — draft, unmerged. Verification-only, production HTML unchanged. PR459 already merged. Production verification checkpoint aff77372aa4018a8ac94b4df3b2887bdf02e8d4c. Current stage: analytical mechanism verification; physical specimen replay incomplete. Next action: match actual experimental fixtures, not more arithmetic identities.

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

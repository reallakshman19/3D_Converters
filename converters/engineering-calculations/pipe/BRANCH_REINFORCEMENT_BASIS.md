# Welded branch reinforcement: method basis

Calculation `PIPE.BRANCH.REINFORCEMENT`, kernel `pipe/branch-reinforcement.js`. State: BENCHMARK_ONLY, not Code or design authority.

## Source

- Method: ASME B31.3 para. 304.3.3, reinforcement of welded branch connections (area replacement), Fig. 304.3.3. The Code text is
  not on file in this repository, so the calculation stays benchmark-only.
- Implementation reproduced: controlled workbook PEC-EN-VSS-L-3478 Rev 0, "Branch Pipe Connection Reinforcement Calculation as per
  ASME B31.3" (CRF-4-1, `Stress tool box/Branch Pipe Reinforcement/PEC-EN-VSS-L-3478(1).xlsx`, sheet "Appendix 1. Calculation").
  Its data sheet states the scope (304.3.3, internal pressure only) and the assumptions listed below.
- Public cross-check of the equation forms: [projectmaterials, Reinforcement pad sizing](https://blog.projectmaterials.com/quick-answers/pipes/reinforcement-pad-sizing/)
  (A1 = th·d1·(2 − sinβ), A2 = (2d2 − d1)(Th − th − c), L4 = lesser of 2.5Th or 2.5Tb + Tr; it omits /sinβ in A3 and c in d2,
  which the workbook includes). The stress-ratio reduction of reinforcement area follows the same rule as B31.1 104.3.1(D)
  ([Wisconsin SPS 341 adoption of B31.1](https://docs.legis.wisconsin.gov/code/admin_code/sps/safety_and_buildings_and_environment/326_360/341_d/_149?up=1):
  "shall be reduced in the ratio of the allowable stress being applied to the reinforcement area").

## Equations

| Item | Equation | Workbook cell |
|---|---|---|
| Pressure design thickness | t = P·D / (2(S·E·W + P·Y)), header and branch (304.1.2 Eq. 3a) | T, U |
| Minimum wall | T = T̄(1 − tol%) or T̄ − tol (pad: Tr the same way) | V, W, X |
| Zone height | L4 = min(2.5(Th − ch), 2.5(Tb − cb) + Tr) | Y |
| Opening | d1 = (Db − 2(Tb − cb)) / sinβ | Z |
| Zone half-width | d2 = max(d1, (Tb − cb) + (Th − ch) + d1/2), not more than Dh | AA |
| Required | A1 = th·d1·(2 − sinβ) | AK |
| Run excess | A2 = (2d2 − d1)(Th − th − ch) | AL |
| Branch excess | A3 = 2·L4·(Tb − tb − cb)/sinβ, taken as MIN(A3, A3·Sb/Sh) | AM |
| Pad | min(Tr, L4)·(min(Dr, 2d2) − Db/sinβ) × min(1, Sr/Sh) | AF (workbook has Sr = Sh) |
| Branch weld | 45° fillets, throat tc: 2·tc², less (top − L4)² where the leg top Tr + tc√2 passes L4, 0 if Tr ≥ L4 | AG, AH |
| Pad weld | throat tr: 2·tr², less (edge − d2)² where Dr/2 + tr√2 passes d2, 0 if Dr/2 ≥ d2 | AI, AJ |
| Verdict | adequate when A2 + A3 + A4 ≥ A1 | O |

Code-minimum weld throats (Fig. 328.5.4D): tc = lesser of 0.7T̄b or 6 mm; pad weld 0.5T̄r (nominal thicknesses), as the workbook.

The branch weld is cut only at L4 and the pad weld only at d2, as in the workbook. In a separate recalculation that cuts both
welds at both zone limits (27 Dec 2026, 786 random code-minimum cases with sound walls), 3 cases differed, by 0.76 % of the
available area at most and with no verdict change. With entered throats 40 of 718 differed, some by a large margin, because a
large typed throat can reach past the zone. The verdict covers area only: it can pass, with a warning, while a pipe wall is
below its pressure design thickness.

## Choices that differ from the workbook (all user-controlled, none defaulted)

| Workbook | This calculation |
|---|---|
| Pad stress assumed equal to header (data sheet 6.6) | Pad stress Sr entered; area reduced by Sr/Sh when lower. Enter Sr = Sh to match the workbook. |
| Pad mill tolerance taken from the header (6.7) | Pad tolerance entered. Enter the header value to match. |
| Weld sizes assumed at the Code minimum (6.9) | Basis chosen: Code minimum, entered throats, or excluded. |
| No guard on 304.3.1(b) scope (6.3 to 6.5 are notes only) | Refused outside Dh/Th < 100 with Db/Dh ≤ 1, or Dh/Th ≥ 100 with Db/Dh < 0.5, or β outside 45° to 90°. Also refused outside the 304.1.2 envelope (t < D/6, P/SE ≤ 0.385). |
| ksi converted as ksi/145×1000 | Stress entered in MPa (or any unit the engine converts exactly). |

## Not covered

Multiple or closely spaced openings (304.3.3(d)), extruded outlets (304.3.4), branch fittings and 304.3.2 exemptions, external
pressure, sustained or occasional loads on the branch, and elongated or saddle pad shapes for angled branches.

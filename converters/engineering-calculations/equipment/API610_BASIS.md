# API 610 pump nozzle loads — basis note (`EQUIP.API610.NOZZLE_LOADS`)

Status: **BENCHMARK_ONLY**, unchanged until the responsible engineer signs the review. The owner supplied extracts of
API 610 12th edition (2021) and 11th edition (2010), Table 5 and Annex F, on 26 Dec 2026; they are not kept in this
public repository (registry reason `PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE` stays). No API 610 workbook or project
calculation was found in CRF-4-1 or the project Drive. The values and method are also cross-checked against a public USC
Table 5 and worked example (below). Not Code or design authority.

## Source of the allowables

CRF-4-1 `misc calc update/viewer/calc/master/api-610-master-data.js` (tables `tblAPI610_Suction`,
`tblAPI610_Discharge`, 72 rows each: 8 pump set-ups × 9 sizes). Every row is a permutation of one base set per size, so
the kernel stores only the base set (`equipment/api610.js`, `BASE`). The test checks all 144 rows.

| NPS | Forces N (axial, middle, smallest) | Moments N·m (MX, MZ, MY) |
|---|---|---|
| 2 | 890, 710, 580 | 460, 350, 230 |
| 3 | 1330, 1070, 890 | 950, 720, 470 |
| 4 | 1780, 1420, 1160 | 1330, 1000, 680 |
| 6 | 3110, 2490, 2050 | 2300, 1760, 1180 |
| 8 | 4890, 3780, 3110 | 3530, 2580, 1760 |
| 10 | 6670, 5340, 4450 | 5020, 3800, 2440 |
| 12 | 8000, 6670, 5340 | 6100, 4610, 2980 |
| 14 | 8900, 7120, 5780 | 6370, 4750, 3120 |
| 16 | 10230, 8450, 6670 | 7320, 5420, 3660 |

Edition: the CRF tables carry no edition label. All SI values above were checked against the SI Table 5 of the 12th edition
(2021); the 11th edition (2010) has the same SI values. The midstreamcalculator.com guide below also cites the 12th edition;
the SI values here convert to its USC values within 0.4 % (forces) and 1 % (moments), which is the SI/USC rounding.
Table 5 applies to steel and alloy-steel casings; for other casing materials, and for nozzles above NPS 16, the pump vendor
gives the allowable loads (clause 6.5).

## Axes and nozzle rows

API 610 pump axes: X along the shaft, Z vertical, Y horizontal across the shaft (shaft = FX, vertical = FZ, radial = FY,
as listed in the public PASS/START-PROF help page "Loads on Nozzles and Equipment").

| Nozzle | Centerline | FX | FY | FZ |
|---|---|---|---|---|
| Top | Z | middle | smallest | axial |
| Side | Y | middle | axial | smallest |
| End | X | axial | middle | smallest |

Moments are the same for every nozzle. The calc picks the row from each nozzle's centerline in model axes.
Vertical in-line pumps: Z along the vertical shaft, Y along the nozzle centerline, side-nozzle row, as API 610 Figure 21
shows (12th edition). The earlier axis-assumption warning is removed.

## Checks

Per nozzle: |FX|, |FY|, |FZ|, FR, |MX|, |MY|, |MZ|, MR ≤ k × Table 5, with k the user-entered multiplier (no default).
FR and MR allowables are the root-sum-square of the tabulated components (the CRF kernel does the same); they are up to
0.34 % above the 12th edition's printed FR and MR. This is unchanged.

A multiplier above 1 gives a warning. For horizontal pumps it points to Annex F; for vertical in-line pumps it points to
clause 6.5, which allows twice the side-nozzle values only when the pump supports are not anchored to the foundation.

## Annex F (optional, `annexFCheck`)

Run only when the user chooses it (`equipment/api610-annex-f.js`). Loads above Table 5 need the purchaser's approval and can
give up to 50 % more misalignment (clause 6.5); the calc says so in a warning and does not give that approval. Annex F adds
its own checks and three outputs.

Overall result (review, 26 Dec 2026): with a multiplier above 1 the loads are above Table 5 and hold only if the chosen
Annex F check holds, so a failed Annex F check makes the result FAIL (`API610_ANNEX_F_CHECK_FAILED`, `allChecksPass`
false), and a pass gives `WITHIN_MULTIPLIED_TABLE5_AND_ANNEX_F`. At a multiplier of 1.0 a Table 5 pass stands on its own
under the standard, so the result stays PASS and the Annex F result is shown beside it. Without Annex F the result is
exactly as before.

- `F1_2_HORIZONTAL` (F.1.2): a) each force and moment component on each nozzle ≤ 2 × Table 5; b) on each nozzle
  FR / (1.5 FR) + MR / (1.5 MR) ≤ 2 (F.1, F.2); c) suction and discharge loads moved to the pump centre:
  FRC ≤ 1.5 (FR S + FR D), |MYC| ≤ 2.0 (MY S + MY D), MRC ≤ 1.5 (MR S + MR D) (F.3 to F.5). The nozzles need a role
  (SUCTION, DISCHARGE) and the flange position from the pump centre in mm. Moments at the centre are M + r × F/1000 in
  right-handed model axes, which is the same as F.5.1.1 to F.5.1.3 with the SI constant 1000 (test written out with the
  API terms).
- `F2_INLINE_PIPING_SUPPORTED` (F.2): vertical in-line pumps supported only by the attached piping. Principal stress in
  each nozzle ≤ 41 MPa, with the nozzle taken as Schedule 40 pipe of its size (from the repo pipe table, ASME B36.10M).
  SI equations F.6 to F.8; a test checks they agree with the USC form F.9 to F.11 within 0.5 %. FY is positive in tension,
  so the nozzle's centerline axis takes a sign for the direction from the pump to the piping.

## CRF axis-match finding (not ported)

The CRF kernel compares model components through `tblAPI610_AxisMatch` with the axis letters taken literally. Checked against
the API axis convention above (test `CRF axis-match is right only for shaft-X types 2, 3 and 5, and only if the model is Z-up`):

- Types 2, 3, 5 (shaft X): correct only in a Z-up model. In a Y-up model (CAESAR II default) they swap the vertical and across
  limits (36 of 108 values match).
- Types 1, 4, 6 (shaft Z) and 7, 8 (vertical in-line, shaft Y): impossible in a Z-up model, and in a Y-up model 0 to 36 of 108
  values match.

So the kernel uses an explicit frame (model vertical axis, shaft axis, nozzle centerline) instead. Where the CRF set-up is
right (types 2, 3, 5 in a Z-up model), the engine reproduces the CRF kernel exactly (18 load cases, factors 1 and 2).

## Public benchmark

midstreamcalculator.com, "API 610 Nozzle Loads Guide" (read 20 Dec 2026):
https://midstreamcalculator.com/engineering/pumps/api610-nozzle-loads-fundamentals.html

- USC Table 5 for NPS 2 to 16, top/side/end forces, moments, FR and MR. Test: every SI value here converts to the published USC
  value within 0.4 % (forces) and 1 % (moments); the root-sum-square FR and MR are within 1.6 % of the published FR and MR.
- Worked example, 6 NPS top nozzle (FX 300, FY 200, FZ 400 lbf; MX 1000, MY 500, MZ 800 ft·lbf): PASS, FR 538.5 lbf and
  MR 1374.8 ft·lbf reproduced; with FX 900 lbf it fails on FX only, as published.
- The same page labels FY as vertical and FZ as across. Its own table contradicts that label: the largest force sits on FZ for
  top nozzles, FY for side nozzles and FX for end nozzles, which is each nozzle's centerline only if Z is vertical. The CRF rows
  for types 2, 3, 5 and the START-PROF help page agree with Z vertical, so the kernel keeps Z vertical.
- Other pages checked and not used: knowpipingfield.com (example arithmetic does not add up), reynoldsbauhm.co.uk (values do not
  match Table 5 and are not split by nozzle orientation), littlepeng.com (input data only).

## Not covered

Annex F unless chosen, F.1.3 (purchaser and vendor approval beyond F.1.2), the USC table, sizes outside NPS 2 to 16,
casings other than steel and alloy steel, vertical suspended pumps, manufacturer limits.

## Regenerating the CRF fixture

`node scripts/api610-crf-parity-fixture.mjs <CRF-4-1 checkout> > tests/fixtures/api610-crf-parity-cases.json`

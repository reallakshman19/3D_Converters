# Known issues and pending items: EI and miscellaneous calculations

Owner decision, 28 Dec 2026: reference data that is not on file is **manual input**. The user types it, with its source, and
the work goes on without waiting for it. This page lists what is typed, what each calculation does not do, what waits for the
engineer's signature, and the questions still open. State of the code: main `057ecaef` (pull request 584).

**How to use the IDs.** `M` manual input, `K` known issue or limit, `S` waiting for sign-off, `T` test checks, `Q` open question.
An ID is never reused: close an entry by changing its status, not by deleting it. `D-` and `R` numbers are the roadmap's.

Every calculation here stays benchmark-only or screening. Nothing on this page changes a status or a result, except the two new
typed fields marked **new** in section 1, which leave results unchanged while blank.

## 1. Data entered by hand

A blank required field is refused. An optional blank is refused where the chosen method needs it, or the result says what was
used instead. The field help names the few method constants used when blank, such as the gas constant in surge. Catalog pickers may fill some fields and show their source; typing over a filled field replaces it.
`tests/engineering-manual-input-fields.test.mjs` checks that every field named below exists and has no default.

| ID | Value | Calculation | Fields (unit) | Take it from | Roadmap |
|---|---|---|---|---|---|
| M-01 | Pipe allowable stress and factors S, E, W, Y | `PIPE.B313.THICKNESS` | `allowableStress` (MPa), `qualityFactorE`, `weldStrengthReductionW`, `coefficientY` | B31.3 Tables A-1, A-1A or A-1B, 302.3.5(e) and 304.1.1, project edition | D-01 |
| M-02 | The same factors at a temperature the material table does not hold (**new**) | `PIPE.B313.MATERIAL_DESIGN` | `allowableStress` (MPa), `qualityFactorE`, `weldStrengthReductionW`, `coefficientY`, `typedFactorSource` (text) | As M-01. State the source in the last field | D-01 |
| M-03 | Header, branch and pad stresses and factors | `PIPE.BRANCH.REINFORCEMENT` | `headerAllowableStress` (MPa), `headerQualityFactor`, `headerWeldStrengthFactor`, `headerCoefficientY`, `branchAllowableStress` (MPa), `branchQualityFactor`, `branchWeldStrengthFactor`, `branchCoefficientY`, `padAllowableStress` (MPa) | As M-01 | D-01 |
| M-04 | Factor A and Factor B read from the charts | `PIPE.EXTERNAL_PRESSURE.CHECK` | `factorA`, `factorB` (MPa) | ASME II-D Subpart 3, Fig. G and the material chart | D-02 |
| M-05 | Stress, yield, tensile strength and modulus at design temperature | `PIPE.EXTERNAL_PRESSURE.CHECK` | `allowableStress` (MPa), `yieldStress` (MPa), `tensileStrength` (MPa), `elasticModulus` (MPa) | II-D Tables Y-1 and U and the modulus tables, or B31.3 Table A-1 for the B31.3 rule | D-01 |
| M-06 | Flange yield at temperature, bolting allowable, rated pressure | `FLANGE.LEAKAGE.CHECK` | `flangeYieldStrength` (MPa), `boltingAllowableAt38C` (MPa), `ratedPressure` (MPa) | II-D Table Y-1, the bolting allowable at 38 °C, and B16.5 for the material group | D-07 |
| M-07 | Bolt circle and root area where the bolting picker has no row | `FLANGE.LEAKAGE.CHECK` | `boltCircleDiameter` (mm), `boltCount`, `boltRootArea` (mm²), `totalBoltRootArea` (mm²) | Flange standard and thread root area, not the tensile stress area | D-03 |
| M-08 | Rating, gasket diameter and moment factor, large flanges included | `FLANGE.RATED_LOAD.UG44B` | `ratedPressure` (Pa, MPa, bar), `gasketReactionDiameter` (m, mm), `momentFactor` | B16.5 or B16.47 for the material group, the gasket drawing, and Table UG-44-1 | D-03 |
| M-09 | GRE flange rating, qualified-pressure and part factors | `FLANGE.GRE.CHECK` | `flangeRating` (Pa, MPa, bar), `qualifiedPressureMultiplier`, `basePartFactor`, `designCategoryMultiplier`, `sustainedCategoryMultiplier`, `hydrotestCategoryMultiplier`, `meanGasketDiameter` (m, mm) | The GRE maker's rating sheet and the project basis | D-06 |
| M-10 | Gas properties of the relieving gas or mixture | `RELIEF.GAS.REACTION_FORCE` | `molecularWeight`, `specificHeatRatio`, `dynamicLoadFactor` | Process data at relieving conditions | D-04 |
| M-11 | Compressibility Z for the closed-system force (**new**) | `RELIEF.GAS.REACTION_FORCE` | `compressibilityFactor`, `compressibilitySource` (text) | Process data at set pressure and relieving temperature. Blank uses Z = 1 and the result says so | D-04 |
| M-12 | Liquid density, mixtures included | `RELIEF.LIQUID.REACTION_FORCE` | `density` (kg/m³), `dynamicLoadFactor` | Process data and project basis | D-04 |
| M-13 | Gas density, viscosity and sound speed at line conditions | `VIB.DEADLEG.PULSATION` | `gasDensityKgM3` (kg/m³), `dynamicViscosityPaS` (Pa·s), `speedOfSoundMs` (m/s) | Process data. Sound speed can also be worked out from MW, k and temperature | D-04 |
| M-14 | Fluid density and gas viscosity | `VIB.FIV.FLOW_TURBULENCE` | `density` (kg/m³), `gasDensity` (kg/m³), `liquidDensity` (kg/m³), `gasDynamicViscosity` (Pa·s) | Process data | D-04 |
| M-15 | Vapour pressure of a mixture or unlisted liquid, and the valve FL | `VIB.CAVITATION.FLASHING` | `vapourPressurePa` (Pa, absolute), `liquidPressureRecoveryFactor` | Process data with basis `ENTERED`, and the valve datasheet | D-08 |
| M-16 | Valve closing time and pump shut-in pressure | `VIB.SURGE.MOMENTUM` | `closureTimeS` (s), `pumpShutInPressurePa` (Pa) | Valve list and pump curve | D-09 |
| M-17 | Slug velocity, length, density and span frequency | `VIB.SLUG.TIME_HISTORY` | `initialSlugVelocityMS` (m/s), `slugLengthM` (m), `slugDensityKgM3` (kg/m³), `naturalFrequencyHz` (Hz) | Flow assurance study and span calculation | D-10 |
| M-18 | Blast pressures, load factor and drag coefficient | `HAZARD.BLAST.SCREENING` | `overpressureBar` (bar), `dragPressureBar` (bar), `fdlf`, `dragCoefficient` | Project blast study. The list offers 1.0 for piping; choose Other to type a value for other shapes | D-11 |
| M-19 | Thermowell factors and limits | `PIPE.THERMOWELL.STRESS` | `fatigueLimitMPa` (MPa), `environmentFactor`, `dampingRatio`, `strouhalNumber`, `steadyDragCoefficient`, `cyclicDragCoefficient`, `liftCoefficient`, `hf`, `haFluid`, `haSensor`, `hc`, `gsp`, `kt`, `shankPressureRatingMPa` (MPa), `tipPressureRatingMPa` (MPa) | ASME PTC 19.3 TW, licensed copy | D-16 |
| M-20 | Shoe stiffener plate thickness, NPS 6 to 24 | CL-A1 page, All inputs | Plate thickness b (mm), with the gusset geometry | The shoe fabricator or the drawing's owner. **Fill from R50** puts the shoe web there, and now lists the stiffener as a value to enter | D-15 |
| M-21 | Molecular weight and process data of the AIV sources | AIV page, source rows | Flow, pressures, temperature, molecular weight | Process data. Gas mixtures have no table entry | D-04 |
| M-22 | Clamp installation basis | CL-A1 page, Design | Interface friction coefficient, minimum and maximum prescribed service pressure (MPa), installation pressure target (MPa), nut factor, bolt stress limit (MPa) | Your clamp calculation; none is built in. **Load R50 data** fills them from your own file, which stays in your browser. A check without its value is reported as not run | R10.14 |

## 2. Known issues and limits

### B31.3 pipe

| ID | Calculation | Issue or limit | What to do | Roadmap |
|---|---|---|---|---|
| K-01 | Thickness and material design | The built-in S, E, W, Y table covers six materials at 20, 80, 120, 300 and 420 °C. It is the owner's 2016/2018 basis and is not checked against B31.3-2024. S is within 1.2 % of the 2022 table; E, W and Y were not compared with any Code edition. | Keep the rider with the result, or type the factors (M-01, M-02) | D-01, R10.18 |
| K-02 | Thickness | The 2022 picker fills S only, at printed temperatures. E, W and Y stay as they were. | Check that all four suit the same material and temperature | D-01 |
| K-03 | Thickness and material design | Nothing is interpolated between table temperatures. Material design accepts only the six materials, even with typed factors. | Use the thickness calculation for any other material | D-01 |
| K-04 | Thickness | Results print edition 2024, but the text of 304.1.2 is not on file. Refused when t ≥ D/6 or P/(S·E) > 0.385. | See S-02 | D-01 |
| K-05 | Branch reinforcement | Typed weld throats can credit weld metal outside the reinforcement zone, because the branch weld is cut only at L4 and the pad weld only at d2. With code-minimum throats the largest difference found was 0.76 % of the available area. | Use code-minimum or excluded welds, or check that a typed throat lies inside the zone | R4.2 |
| K-06 | Branch reinforcement | The verdict covers area only. It can pass, with a warning, while the header or branch wall is below its pressure design thickness. | Run the thickness check for both pipes | R4.2 |
| K-07 | Branch reinforcement | One opening, internal pressure, 45° to 90°. No closely spaced openings, extruded outlets, branch fittings or branch loads. | Assess these outside the app | R4.2 |

### External pressure (UG-28)

| ID | Issue or limit | What to do | Roadmap |
|---|---|---|---|
| K-08 | Factor A by formula was compared with 140 Table G points for Do/t 150 to 1000 (−5.1 % to +0.3 %). Below Do/t 150 only six public values are on file, and the formula is 0 to 10 % below them. | Type A from Fig. G for design below Do/t 150 | D-02 |
| K-09 | For Do/t below 10 the B31.3 rule limits S to 1.5 times the Table A-1 stress. The 1.5 was read on a public page, not in the Code. With no rule chosen the VIII-1 rule (2 times) applies and the result says so. | Choose the rule. The engineer confirms the 1.5 (Q-01) | R4.2 |
| K-10 | The Factor B estimate is safe only with yield and tensile strength at design temperature. Room-temperature yield can put it well above the chart. | Type B from the chart, or the strengths at temperature (M-05) | D-02 |
| K-11 | No stiffening rings, cones, heads or search for a required thickness. | Assess these outside the app | R4.2 |
| K-12 | The stored method name is still `WINDENBURG_TRILLING_EQUATION`, although A is now the lower of two formulas. Kept so saved cases open. | None | R4.2 |

### Flanges

| ID | Calculation | Issue or limit | What to do | Roadmap |
|---|---|---|---|---|
| K-13 | Flange leakage (NC-3658.3) | Design and Levels A and B only. Level B pressure is held to the full rating, without the higher allowance, which is on the safe side. The Level C and D equation is not in the app. | Assess Levels C and D outside the app | D-07 |
| K-14 | Flange leakage | Bolting below 20,000 psi (137.895 MPa) at 38 °C is refused. Axial force, shear and gasket type are not part of the rule. B16.5 flanges, bolting and gaskets only; the app cannot tell from the numbers. | Check the joint is within the rule before use | D-07 |
| K-15 | UG-44(b) | Benchmark of the Rev.3 workbook. Large flange ratings and gasket sizes are not held; only B16.47 bolting is. | Type them (M-08) | D-03 |
| K-16 | GRE flange | The memo that sets the workbook's factors is not on file, so the factors have no Code or maker basis here. | Type the maker's values (M-09) | D-06 |

### Equipment nozzles

| ID | Calculation | Issue or limit | What to do | Roadmap |
|---|---|---|---|---|
| K-17 | API 610 | Table 5, NPS 2 to 16, steel and alloy steel casings. Other sizes are refused. The app does not ask for the casing material, has no vertically suspended pump, and does not check lower maker's limits. | Take other limits from the pump maker | D-05, R10.16 |
| K-18 | API 610 | A multiplier above 1.0 gives a warning but can still pass if the Annex F check is not chosen. | Use 1.0, or choose Annex F and get the purchaser's approval | D-05, R10.16 |
| K-19 | NEMA SM 23 and API 617 | The standards are not on file. Both reproduce workbook constants. A user multiplier applies on top. | Use 1.0 unless the maker allows more | R4.2 |

### Relief, vibration, blast and thermowells

| ID | Calculation | Issue or limit | What to do | Roadmap |
|---|---|---|---|---|
| K-20 | Gas relief | Z enters the closed-system force only. The open-system and pop forces follow the API 520 equations, which have no Z. Two-phase flow is not covered. | Type Z for a real gas (M-11) | D-04 |
| K-21 | Liquid relief | A workbook method: API 520 gives no liquid reaction force equation. Non-flashing liquid only. | Assess flashing outside the app | D-04 |
| K-22 | Cavitation (EI T2.9) | No published worked example was found, so the benchmarks are hand cases. The vapour pressure table holds pure liquids only. | Type Pv for a mixture (M-15) | D-08 |
| K-23 | FIT | Outside diameters of 60 to 762 mm only. Between 219.1 and 273 mm a medium or flexible support is refused, because the method gives no support family there. | Assess outside the app | R3 |
| K-24 | AIV | The line and case result is a candidate only, even with every welded discontinuity entered. | Engineer reviews the line | R10.12 |
| K-25 | Surge (EI T2.8) | Liquid valve closure holds for closing times up to 30 s and upstream lengths up to 100 m. | Use a transient study outside this range | D-09 |
| K-26 | Deadleg (EI T2.6) | One operating point per run, gas lines only. EI asks for the whole range of flow, pressure, temperature and molecular weight. | Run the range | R6.3 |
| K-27 | Blast | Loads only. The one-third drag option is a workbook convention, not the DNV table. No drag list for non-circular members. | Choose the drag basis on purpose, and type Cd for other shapes (M-18) | D-11 |
| K-28 | Thermowell stress | No frequency verdict at or above a ratio of 0.4: the result is indeterminate. The higher bands need the standard's Scruton-number rules, so a typed limit alone would not be safe and none is offered. | Use a full PTC 19.3 TW calculation above 0.4 | D-16 |

### Clamp shoe CL-A1

Values, sources and assumptions are in `converters/engineering-calculations/supports/cl-a1/INPUT_BASIS.md`.

| ID | Issue or limit | What to do | Roadmap |
|---|---|---|---|
| K-29 | NPS 12 with the drawing's M12 bolt: the clamp strip check in the ear fill failed with the owner's installation values. The page now needs those values typed (M-22) before it runs. The drawing's torque is shown for reference only. | Settle the bolt with the drawing's owner (Q-02) | R10.14 |
| K-30 | Shoe stiffener thickness for NPS 6 to 24 is not on shoe drawings CL-S1 and CL-S2. | Type it (M-20) | D-15 |
| K-31 | Contact stiffness is for bare steel on steel, not the stainless foil used on SS and DSS lines. Several other fill values are trial values, marked as such on the page. | Replace trial values before relying on a check | R10.14 |
| K-32 | Some slip checks do not fully converge. The page marks them with an amber warning. | Do not use a result with that mark | R10.13 |
| K-33 | Loads must be entered at the pipe axis. The page says so; it cannot detect loads taken elsewhere. | Check the load point | R10.13 |
| K-34 | The bolt force acts across the ear thickness, so the flat perforated-ear model leaves its loads blank. | Type loads that act in the ear plane | R10.14 |

### Pages

| ID | Issue or limit | What to do | Roadmap |
|---|---|---|---|
| K-35 | At about 1,000 px window width the drawing and nozzle table can run past the right edge of the card, so the page scrolls sideways. Seen on the API 610 page, 27 Dec 2026. | Use a wider window | R10.13 |
| K-36 | Only M-02, M-11 and the small-bore main line LOF have a field for where a typed value comes from. Elsewhere the exported record shows a typed value without its source. | Keep the source beside the calculation in the project file | R4.1 |

## 3. Waiting for sign-off

Each review pack is ready and private, and waits for the owner's responsible engineer. A signature changes nothing by itself: the
status changes later in a separate pull request that the owner approves.

| ID | Calculation | Suggested scope of the signature | Status |
|---|---|---|---|
| S-01 | API 610 nozzle loads | Table 5 at multiplier 1.0. Annex F left out | Waiting |
| S-02 | B31.3 thickness | Equation 3a, its range, and the 2022 S values. The older S, E, W, Y table left out | Waiting |
| S-03 | Branch reinforcement | Code-minimum or excluded welds, with a thickness check of both pipes | Waiting |
| S-04 | External pressure (UG-28) | A from Fig. G at any size, or by formula for Do/t of 150 or more; B from the chart | Waiting |
| S-05 | Flange leakage (NC-3658.3) | Design and Levels A and B, where the project names the rule | Waiting |

## 4. Test checks that used to fail on every pull request

These 18 checks failed on pull requests 581, 582 and 584 alike. They belong to the XML-CII programme, not to these calculations.
Pull request 583 repaired 17 of them on 28 Dec 2026. Only `c06-final` still fails, on any pull request that adds a work report,
because it compares main with one old commit. Any other check that fails now needs a look, whichever part of the repo it covers.

| ID | Checks | What failed | Status |
|---|---|---|---|
| T-01 | `focused-regressions`, `worker-line-list`, `c05-ledger-mirror`, `c05-current-node`, `c05-6-node-contracts`, `consumer-authority-contracts`, `persistence-status-retry`, `scale-contracts` | XML-CII source files differ from their `docs/` copies, or a file chain they expect has moved on | Closed by PR 583 |
| T-02 | `c05-1-baseline`, `c05-5-4-final`, `c06-final` | They test the file scope of one earlier pull request, so any other one fails | First two closed by PR 583. `c06-final` is open |
| T-03 | `p0-applicable`, `p0-custody` | XML-CII B31.3 live preview row check | Closed by PR 583 |
| T-04 | `independent-js-cii-mass-check (22)`, `independent-js-cii-mass-check (24)`, `native-python-source-transfer` | XML229 native mass and piping class regressions | Closed by PR 583 |
| T-05 | `browser-worker-scale`, `screenshot-acceptance` | XML-CII weight worker browser check, and a cache label missing from `index.html` | Closed by PR 583 |

## 5. Open questions

| ID | Question | Who answers | Holds up |
|---|---|---|---|
| Q-01 | Do 304.1.2, 304.1.3 (the 1.5 times limit) and 304.3.3 in the licensed B31.3 match the app? | Responsible engineer | S-02, S-03, S-04, K-09 |
| Q-02 | Which bolt size, length and torque apply to the clamp, NPS 12 above all? | Drawing owner. Not asked yet | K-29 |
| Q-03 | Do UG-28 and NC-3658.3 in the licensed Code match the app? | Responsible engineer | S-04, S-05 |
| Q-04 | Which editions do the projects use? The app prints 2024 for B31.3 thickness and none for branch, UG-28 and NC-3658.3 | Responsible engineer | S-02 to S-05 |

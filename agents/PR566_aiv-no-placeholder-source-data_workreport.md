# Work report: AIV, no placeholder for source data, distance or units (PR 566, follow-up to PR 565)

## Assignment
After PR 565, accepting the AIV missing-data profile still filled blank source
cells with placeholders (10 kg/s, 5 MPa to 1 MPa, 300 K, MW 20), the path
distance with 0.8 m, and a blank sonic state with NON_SONIC (SFF 0 dB where a
sonic source takes 6 dB, EI Flowchart T2-5). Ask for those by table, row and
column, check every other source-side default for one that could lower the
LOF without the user choosing it, and keep the D.2.3 example loading.

## Changes
- `converters/vibration/aiv/aiv-assumption-profile.js`:
  - Blank defaults: mass flow, upstream and downstream pressure, upstream
    temperature, molecular weight, physical distance, and the units of all of
    these and of the main and branch geometry (a guessed unit can lower the LOF:
    a temperature typed in degC read as K lowers the sound power; a main ID typed
    in inches read as mm raises the attenuation; a distance in ft read as m does
    the same).
  - The 30 dB low-noise-trim reduction is no longer filled when the trim state
    is MANUFACTURER_REDUCTION; readiness already asks for the vendor value.
  - Sonic state defaults to UNRESOLVED; readiness already stops on it.
  - `requiredInputs` (replaces PR 565's `lineDataRequired`) lists every blank
    source quantity, assessment geometry (branch OD for a weldolet or tee) and
    path distance, each with its unit. A link marked NOT_APPLICABLE needs no
    distance.
  - Profile validation: these fields left the required list; a value the user
    types into the profile must still be a number.
- `tabs/vibration-aiv-execution.js`: `assertAivRequiredInputsEntered` stops
  Check readiness with AIV_REQUIRED_INPUT_BLANK and names each blank cell as
  "Sources row 1 Mass Flow", "Assessments row 1 Main Wall Thickness Unit",
  "Source-assessment links row 1 Physical Distance".
- `tabs/vibration-aiv-assumption-view.js`: section titles say which fields are
  never assumed.

## Defaults kept, and why
| Default | Why it stays |
|---|---|
| Source device type RELIEF_VALVE | A label; the calculation does not use it. |
| Source state ACTIVE | Keeps the source in the screen; CLOSED would drop it. Cannot lower the LOF. |
| Phase GAS | The only phase the method screens; any other phase is reported as a method gap with no result. Cannot lower a result, but it does assume the method applies. |
| Pressure basis ABSOLUTE | Reading a gauge value as absolute lowers P1, which raises (P1-P2)/P1 and the sound power. Cannot lower the LOF. |
| Reference pressure 1 bar | Used only for gauge pressures. 1 bar is below the standard 1.01325 bar, which keeps P1 slightly low and the sound power slightly high. |
| Low-noise trim state NONE | No reduction is taken. Cannot lower the LOF. |
| Assessment type WELDOLET | FLM2 applies only to weldolets and cuts the allowed cycles, so a weldolet gives a higher LOF than a tee; it also makes the branch OD required. (EI's FLM1 for a support with no branch is still open, as reported in PR 564.) |
| Material label CARBON_STEEL_ASSUMED | A label; the duplex state (asked for since PR 565) decides FLM3. |
| Applicability APPLICABLE | Keeps the path in the screen. |
| Simultaneous source group ASSUMED_GROUP_1 | One group means contributions are energy-summed as simultaneous, the higher result. |
| Identity prefixes, provenance labels | Record names only. |

## Tests
| Check | Result |
|---|---|
| tests/vibration-aiv-flare-network-readiness.test.mjs (network carries its own source data; new tests: blank source data asked for by row and column, blank sonic state makes readiness ask) | PASS |
| tests/vibration-aiv-assumption-profile.test.mjs (blank source data, distance, units and UNRESOLVED sonic state expected; required list checked per table) | PASS |
| tests/vibration-aiv-screening-release.test.mjs (rows carry their own data; assumed cells 51 to 34, the 17 cells now entered) | PASS |
| tests/aiv-no-example-line-data.test.mjs (source and distance defaults blank, sonic UNRESOLVED) | PASS |
| Every test file that mentions AIV, one at a time | PASS |
| Loaded D.2.3 example through resolver and readiness | PASS: 1 row ready, 1 assumed cell (simultaneous group) |
| Engineering, vibration and CI-list set | PASS: 2,420 pass, 0 fail, 3 skipped |
| VIB.AIV.ACOUSTIC validation records rebuilt | PASS: no change |
| Import and docs mirror check | PASS: 0 missing, 0 mirror diffs |
| Opened in a browser | NOT_RUN |

Changed tests encoded the old placeholders; they now enter their own data. No
tolerance was loosened.

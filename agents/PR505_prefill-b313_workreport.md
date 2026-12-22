# PR 505 work report: R4.2 B31.3 prefill

Assignment: roadmap R4.2. Give PIPE.B313.THICKNESS and PIPE.B313.MATERIAL_DESIGN a database prefill that fills only after the user picks a pipe size or a material, with a named source per field.

## Changes
- `converters/engineering-calculations/catalog/b313-prefill.js` (new, 78 lines): `listB313PrefillSelectors`, `resolveB313Prefill`, `B313_PREFILL_CALC_IDS`.
- `catalog/prefill-presets.js`: routes the two ids; pipe-catalog import put on one line (295 lines).
- `tabs/engineering-console-datasheet-bar.js`: hides the header/branch select when `roleSelect === false`.
- docs/ mirrors for the three files.
- `tests/engineering-b313-prefill.test.mjs` (new, 7 tests).

## Sources
- OD and wall: project pipe master `docs/Masters/NPS_OD_BORE_SCHEDULE_MASTER.tsv` (B36.10M / B36.19M).
- S, E, W, Y: governed B31.3 material master via `resolveB313UiPrefill` (Table A-1 and 302.3 values held in the repo).
- 12.5 % under-tolerance: `MILL_TOLERANCE_SOURCE` (ASTM A106 / A53 / A333), same as branch reinforcement and UG-28.

## Not filled (user inputs)
Design pressure, the four allowances, and for thickness the design temperature basis (the picker temperature is the user's pick).

## Results
| Check | Result |
| --- | --- |
| tests/engineering-b313-prefill.test.mjs | PASS 7/7 |
| engineering-basis-prefill-contract + engineering-console-prefill | PASS 15/15 |
| Nearby console tests | 4 FAIL, all fail on main (assessment-presentation, console-model 37/38) |
| Full engineering subset | NOT_RUN locally; eng-calc-test-set workflow runs it on this PR |
| Browser check | NOT_RUN |

## Observation
Material design returns B313_FACTOR_DATA_INCOMPLETE in strict mode because the material master holds screening-level factors. It runs in screening mode. Not changed here.

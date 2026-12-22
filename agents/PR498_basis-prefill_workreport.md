# Work report: basis-to-database prefill contract (R4.1, first R4.3 item)

## Recovery first
- Branch `feat/eng-calc-basis-prefill`, stacked on PR 497 (feat/eng-calc-validation-records), which is stacked on PR 496. Merge order 496, 497, 498.
- Roadmap: Claude Doc "Roadmap and professional rework of EI and misc calcs", R4.1 (contract) and R4.3 (EI calcs). Next: R3.1 surge on this contract.
- Merge waits for the owner's explicit yes.

## Done
- `converters/engineering-calculations/catalog/basis-prefill.js`: contract (pick a basis; catalog fills only what follows, each value with its source; typing over a value makes it the user's; nothing from a guess).
- Every resolver in `prefill-presets.js` and the example seeds now return `fieldSources` per filled key. Pipe sizes name the project pipe master TSV they come from; the 12.5 % under-tolerance names ASTM A106 / A53 / A333; catalog fluid values without a recorded source say so.
- Removed a guessed value: a gas fluid preset no longer fills the relieving temperature.
- Draft keeps `fieldSources`; the form shows "Filled from: ..." under each filled field; typing clears it.
- FIT gets a pipe-size selector (OD and wall only).
- Contract written up as section 28 of `docs/APIEngineeringCalcContracts.md`.

## Checks
- PASS: `tests/engineering-basis-prefill-contract.test.mjs` 6/6 (every selector of every available calc is fully sourced; relieving-temperature falsifier; form shows and drops the source).
- PASS: engineering/vibration/hazard/app subset, 87 failures identical to main, 0 new.
- NOT_RUN: real-browser check (no Chromium here).

## Findings for later (not changed here)
- The project pipe master rounds OD (NPS 6 = 168 mm, NPS 10 = 273 mm; B36.10M gives 168.3 and 273.1).
- Relief gas and liquid fluid presets (k, MW, density) have no recorded source; covered by data item D-04.
- `PIPE.B313.THICKNESS` fills corrosion, erosion and other allowances with 0 when left blank (`engineeringDefault: 0`).

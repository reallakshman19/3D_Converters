# Work report: R10.5 database pickers on the pages without one

## Assignment
Add database pickers to small bore, deadleg, cavitation, mechanical, AIV and both thermowell pages (ADV/FEA review item 7).
Owner's bar (22 Dec): fill only via dropdowns where data exists. No other branch or open PR did this.

## What each page got
| Page | Picker added | Why |
|---|---|---|
| Deadleg pulsation | Main line pipe size, sidebranch pipe size (bore = OD - 2t from the pipe master), gas and temperature (gas viscosity) | The two bores and the viscosity were typed |
| Thermowell stress | Fluid and temperature (liquid density and viscosity, gas viscosity), elastic modulus by material and temperature (in GPa) | Typed before |
| Small bore connection | None | Every input except lengths and the main line LOF is already a dropdown from EI tables |
| Mechanical excitation | None | Machine types, location and analysis are already dropdowns; the rest are site distances |
| Cavitation and flashing | None | Liquid (pure-liquid vapour pressure table) and valve type (EI FL) are already dropdowns |
| Thermowell scope | None | Its inputs are the thermowell's own dimensions; no thermowell size table is in the repository |
| AIV | None | Inputs are the source, assessment and relationship tables of its own topology view, not form fields |

No value is filled without a named source: pipe master, CoolProp 8.1.0 fluid table, ORNL/NIST modulus table.
Gas density stays the user's on both pages (it needs line pressure).

## Files
- `catalog/prefill-presets.js` (deadleg selectors and bore resolver), `catalog/fluid-prefill.js` (two calc maps,
  optional picker label), `catalog/modulus-prefill.js` (thermowell field, written in GPa). Docs mirrors copied.
- Tests: new `tests/r10-5-db-pickers.test.mjs`; `engineering-fluid-prefill` and `engineering-modulus-prefill` list
  the new calcs and check their values (their calc-list assertions named only the earlier calcs).

## Results
- New test 5 of 5 PASS; fluid and modulus picker tests 25 of 25 PASS.
- Engineering and prefill tests (309 files): 2012 tests, 2011 pass, 0 fail, 1 skipped.
- Browser: NOT_RUN.

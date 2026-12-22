# Work report: R9.2 sourced fluid property table and pickers

Assignment: roadmap R9.2, PR 514 (draft). Base: main. Written on PR 507 (c3cf7f4); main at 7886f18, which holds PRs 496 to 508 and 513, is merged in.
Criticality: ENGINEERING_CRITICAL (fluid properties feed FIT, surge, slug and relief inputs). No calc kernel, unit rule or tolerance is changed.

## What changes
- `scripts/data/build-fluid-property-table.py`: builds both tables from CoolProp 8.1.0 (pinned; Bell et al. 2014, doi:10.1021/ie4033999). Re-running gives byte-identical files.
- `catalog/fluid-liquid-data.js`: 28 liquids; density, speed of sound, viscosity on a 5 °C grid, at 101.325 kPa abs, or at saturation pressure where that is higher.
- `catalog/fluid-gas-data.js`: 19 gases; cp/cv, molecular weight, viscosity on a 10 °C grid at 101.325 kPa abs.
- `catalog/fluid-properties.js`: lookup. Refuses a blank fluid, a blank temperature or a temperature outside the table; it never extrapolates. Worst interpolation error 0.27 % (n-nonane). Gas constant from CODATA 2018 (doi:10.1103/RevModPhys.93.025010).
- `catalog/fluid-prefill.js`, `tabs/engineering-console-fluid-control.js`: the picker, registered in `selector-hub.js`.
- `tabs/vibration-integrity-fluid-fill.js`: the FIT page does not use the shared picker bar, so it gets its own picker. It writes to the case's own table cells and the change goes to the audit log.
- `RELIEF_GAS_PRESETS` and `RELIEF_LIQUID_PRESETS` are removed: their values had no recorded source.
- A new pick clears what the last pick from the same picker filled. Typed values stay.
- Shared CSS, one line: unit boxes no longer overlap the next column. Seen on the relief page.

| Page | Liquid pick fills | Gas pick fills |
| --- | --- | --- |
| FIT | density (LIQUID case) | gas viscosity (GAS case) |
| Surge | density, bulk modulus | cp/cv, molecular weight, gas constant |
| Slug | slug density, elbow slug density | not offered |
| Relief, gas | not offered | cp/cv, molecular weight |
| Relief, liquid | density | not offered |

Water uses IAPWS-95. Bulk modulus is isentropic, K = density x speed of sound squared, and the page says so. Pressures, flows and temperatures are never filled.

## Validation
| Check | Status | Basis |
| --- | --- | --- |
| Water and steam against `iapws` 1.5.5, 10 states | PASS, to the last stored digit | Independent code, same IAPWS-95 formulation |
| Density, 27 liquids over the table range, Perry's 8th ed. Table 2-32 | PASS within 1 %; worst 0.98 % (n-nonane) | Independent correlation |
| Density, VDI Heat Atlas D3.1, 169 points | PASS within 1 %, except four fluids below | Partly the same reference equations, so weaker evidence |
| cp/cv at 25 °C against CRC ideal-gas Cp, 14 gases | PASS, 0 to 1.5 % above ideal (real gas at 1 atm) | Independent |
| Molecular weight, cp/cv and gas viscosity (0 and 50 °C) against EI AVIFF Appendix B | PASS; viscosity band 2 % | Independent, already in the repo |
| tests/engineering-fluid-prefill.test.mjs (new) | PASS 16/16 | |
| Prefill contract, console, B31.3, piping class, exact OD, relief suites | PASS | |
| Console, validation, FIT workspace, weight, surge and slug tests, after merging main | 10 FAIL, the same 10 fail on main 7886f18 | Compared in a separate checkout |
| Validation records, all 16 calcs | PASS; regenerated files match except the revision stamp, so none are committed | |
| Browser, five pages with a pick applied | PASS: pick, source line, result and drawing | Headless Chromium, screenshots below |
| `scripts/validate-engineering-benchmark-apps-browser.mjs` | FAIL at its first step, before any calc page: it opens the 3D tabs, which load three.js from unpkg.com, and this session's network settings refuse that host | |
| NIST WebBook: gas viscosity (methane, nitrogen, CO2), liquid water, five molecular weights | PASS; worst 0.27 % gas viscosity, 0.09 % water. Values taken from the owner's CFDEI repo (commit 16b6b9b), since this session cannot reach NIST | Mostly the same reference equations, so weaker evidence |
| eng-calc-test-set workflow | See the PR checks | |

The cross-check bands (1 %, 2 %) are agreement limits between two sources, not kernel benchmarks. No expected value comes from CoolProp or the app.

## Where sources disagree
- n-Decane, ethylbenzene, o-xylene, m-xylene: VDI density differs from the table by 1 to 3 %. Perry agrees with the table, so the table is kept.
- Liquid viscosity of n-pentane, isopentane and propylene differs from Perry and VDI by up to 38 %, so it is left blank. No calc uses liquid viscosity today.
- EI Appendix B gas viscosity runs below the table when hot: 1 to 6 % for most gases and 10 % for helium at 450 °C. FIT takes the square root of viscosity, so its factor moves by at most 5 %.
- Acetone, carbon monoxide and sulfur dioxide have no viscosity correlation in CoolProp. The field stays typed.

## Data gaps
- D-04 partly closed: cp/cv and molecular weight for 19 pure gases, density for 28 pure liquids. Still open: compressibility Z, gas density at line pressure, and mixtures.
- D-08 stays open. This table has no vapour pressure; that is the cavitation work.
- No sourced replacement for four removed presets: light hydrocarbon gas (k 1.29, MW 18), hydrogen-rich gas (k 1.36, MW 6.52), crude/gas oil (850 kg/m3), light naphtha (720 kg/m3). Type these from process data.

## Findings, not changed here
- The piping class picker (PR 506) lists FIT, but the FIT page does not show the shared picker bar, so it cannot be reached there.
- On screening-only pages, changing Qualification does not enable Calculate until the page redraws.
- The relief drawing cuts off the start of "Reaction Thrust F". Fixing it rewrites the relief record PDFs.

## Screenshots
FIT, D2 recycle suction with methane at 40 °C:
![FIT](screenshots/R9.2/fit.png)
Surge, water at 30 °C:
![Surge](screenshots/R9.2/surge.png)
Relief gas, nitrogen at 17 °C:
![Relief gas](screenshots/R9.2/relief-gas.png)
Relief liquid, toluene at 40 °C:
![Relief liquid](screenshots/R9.2/relief-liquid.png)
Slug, n-hexane at 40 °C:
![Slug](screenshots/R9.2/slug.png)

## Handover
EXACT_NEXT_ACTION: owner review of this PR. Next assignment: R9.6 bolt tables, stacked on this branch.

# Work report: R9.3 elastic modulus by material and temperature

Assignment: roadmap R9.3, PR 518 (draft). Base: PR 517 (R9.6, `claude/r96-bolt-tables`). Main 32b085d is merged in.
Criticality: ENGINEERING_CRITICAL (the modulus feeds wave speed and buckling). No calc kernel, unit rule or tolerance is changed.
Source decision: the owner chose NIST and ORNL, with an import for ASME B31.3 as the other path.

## What changes
- `catalog/elastic-modulus-data.js`: the NIST equation constants and four ORNL tables, as printed.
- `catalog/elastic-modulus.js`: lookup, straight line between rows, refusal outside the range.
- `catalog/elastic-modulus-import.js`: reads the user's CSV and says why a file is refused.
- `catalog/modulus-prefill.js`, `tabs/engineering-console-modulus-control.js`: the picker and the import buttons, registered in `selector-hub.js`.
- `tests/engineering-fluid-prefill.test.mjs`: one line. The fluid picker is no longer last on surge, so the test checks that it is present.

| Page | A pick fills |
| --- | --- |
| Surge | pipe material Young's modulus |
| UG-28 external pressure | Young's modulus at design temperature |

The four UG-28 material presets stay: they also fill the material class and stresses.

## Sources (public)
| Material | Source | Range |
| --- | --- | --- |
| Carbon steel | NIST TN 1907 (2016) eq. 2.2, table 2-2, ordinary structural steel, https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.1907.pdf | 20 to 600 °C; the report compares the curve with ASME 2004 only up to 600 °C |
| 2-1/4Cr-1Mo | ORNL-5377 table 6, static (LVDT), https://www.osti.gov/servlets/purl/6216499 | 24 to 732 °C |
| Type 304 | ORNL-5377 table 7, static (LVDT) | 24 to 871 °C |
| Type 316, Alloy 800H | ORNL-5377 tables 8 and 9, dynamic; the report has no static values | 24 to 871 °C, 24 to 899 °C |

Each ORNL table is one heat. Dynamic values run about 2 % above static for type 304 at room temperature.

## Import file
CSV, one row per material and one column per temperature. The file must name its source, temperature unit (C or F) and modulus unit (GPa, MPa, ksi, Msi, psi). A blank cell means no value and is allowed only at the ends of a row. One bad row refuses the whole file. The file is kept in the browser's own storage until removed. Values that read below 1 or above 1000 GPa are refused as a unit mistake; that is a reading check, not a design limit.

## Validation
| Check | Status | Basis |
| --- | --- | --- |
| 124 ORNL rows against the psi column of the same tables | PASS for 122; two misprints named below | Published, second column typed separately |
| Static tables against the report's own equation (table 4) | PASS within 0.06 GPa, all 59 rows | Published |
| NIST equation at 20 and 400 °C | PASS | HAND: the report prints no value table |
| tests/engineering-modulus-prefill.test.mjs (new) | PASS 9/9 | |
| Fluid, bolt, prefill, console, FIT, surge, slug and external pressure tests | 10 FAIL, the same 10 fail on main 32b085d | Compared in a separate checkout |
| Validation records for surge and UG-28 regenerated | PASS, no file changes | |
| Browser: surge, UG-28, UG-28 with an imported table | PASS: pick, source line, result, no page errors | Headless Chromium, screenshots below |
| Built-in values against ASME BPVC II-D (Metric) 2021 tables TM-1 and TM-4, 25 to 400 °C | Carbon steel 0 to 1.8 % higher; 2-1/4Cr -1.2 to -0.1 %; 304 -3.1 to +0.6 %; 316 -0.9 to +1.7 %; 800H -4.0 to -0.9 % | Owner's extract, supplied 2026-12-22, kept out of this repository. At 500 °C the largest gap is -4.5 % (800H) |
| Import of that extract, 11 materials | PASS in the browser and in the reader | Carbon steel at 180 °C reads 193,200 MPa; the workbook preset has 192,805 |
| Values against ASME B31.3 Table C-6 | NOT_RUN: not available here | |
| eng-calc-test-set workflow | See the PR checks | |

Misprints in ORNL-5377. The picker keeps the printed GPa values.
- Type 304 at 1550 °F: prints 17.79 x 10^6 psi. The report's own equation gives 17.97, so two digits look swapped.
- Alloy 800H at 600 °F: prints 174.6 GPa and 25.31 x 10^6 psi (174.5 GPa), 0.06 % apart.
- Table 4 says its coefficients take °C. The static ones only reproduce tables 6 and 7 with °F. The picker uses the tables, not the equation.

## Effect on results
For A333 Gr 6 at 180 °C the picker gives 195,719 MPa and the workbook preset 192,805 MPa. A higher modulus raises the allowable external pressure: 0.2 % for NPS 6 Sch 40, 1.5 % for 42 in x 9.525 mm. That is the less safe direction, so the page says the values are not an ASME code table.

## Data gaps
- Does not touch D-04 or D-08; both stay as PR 514 leaves them.
- Duplex, 5Cr, 9Cr, nickel alloys other than 800H, and anything below 20 °C: no value found in the two sources. Type it or import it.

## Findings, not changed here
- The UG-28 drawing shows "Pa 0.00 MPa" when the result is 3.40 MPa, and its diameter and wall labels overlap.

## Screenshots
Surge, type 304 at 30 °C:
![Surge](screenshots/R9.3/surge-304-30C.png)
UG-28, carbon steel at 180 °C:
![UG-28](screenshots/R9.3/ug28-carbon-180C.png)
UG-28 with an imported table of made-up test values:
![UG-28 import](screenshots/R9.3/ug28-imported-table.png)

## Handover
EXACT_NEXT_ACTION: owner reviews and decides on the merge, after PR 517.

# R4.2: flange bolting picker on the NC-3658.3 page

## Assignment
Owner, 24 Dec 2026: "Merge + build bolting". Add a class and NPS picker to the flange leakage page (FLANGE.LEAKAGE.CHECK, ASME III NC-3658.3) that fills the bolt circle, bolt count and bolt root area, from the B16.5 table in reallakshman19/advanced_analysis. The owner OK'd reusing that vendor software file here.

## Source and what was brought over
- File: `docs/flange-source-data/pvelite-data/ANSIFlangeDimensions.txt` in reallakshman19/advanced_analysis, commit 7bbf0f5 (PV Elite data file, inches).
- Columns brought over: NPS, series (0 = B16.5, 1 = B16.47 Series A, 2 = B16.47 Series B), bolt circle, number of bolts, bolt diameter. Flange OD, thicknesses, hub, bore and gasket columns are not used by NC-3658.3 and were left out. The PN tables were left out.
- The file rounds to 0.01 in (2-3/8 in reads 2.38). Values are kept as the file has them.
- The file holds spiral wound gasket sizes only (the flat gasket columns have a header but no data). NC-3658.3 does not use the gasket, so no gasket field was added.

## Check against published values (24 Dec 2026)
Rule: bolt circle within 0.01 in, same bolt count, bolt diameter within 0.01 in. Texas Flange prints hole diameter; bolt diameter taken as hole minus 1/8 in, per its own footnote.

| Rows | Published source | Rows checked | Agree | Differ |
|---|---|---|---|---|
| B16.5 Class 150, 300, 400, 600, 900, 1500, 2500 | Engineering ToolBox, ASME/ANSI B16.5 Flanges and Bolt Dimensions | 135 | 127 | 8 |
| B16.47 Series A Class 150, 300 | API International flange dimension tables | 36 | 36 | 0 |
| B16.47 Series A Class 400, 600, 900 | Texas Flange tables | 48 | 48 | 0 |
| B16.47 Series B Class 75, 150, 300, 400, 600, 900 | Texas Flange tables | 72 | 72 | 0 |

Every row of the file for classes 75 to 2500 was checked. The 8 rows that differ are left out and are not offered:
- Class 150 NPS 2-1/2: file bolt circle 5.00 in, published 5.50 in.
- Class 300, 400 and 600 NPS 1-1/4: file bolt 1/2 in, published 5/8 in.
- Class 400 and 600 NPS 3-1/2: file bolt circle 7.00 in, published 7.25 in.
- Class 900 NPS 3: file bolt circle 8.00 in, published 7.50 in.
- Class 900 NPS 16: file bolt circle 24.25 in, published 24.50 in.
275 rows are offered.

## Root area of one bolt
- The user picks the thread series: UNC for all sizes, or 8UN for 1 in and larger with UNC below 1 in. There is no default.
- Root area = pi/4 (D - 1.299038/n)^2, threads per inch from the repo's H28 1969 tables (bolt-thread-data.js).
- Check: reproduces PV Elite BoltData.txt UNC and TEMA root areas (same commit) within 0.001 in2 for every size from 1/2 in to 4 in, and the workbook root areas of the built-in presets (0.302, 0.693, 4.62 in2).
- UNC has no 1-5/8, 1-7/8 in size; for those the page asks for 8UN or a typed root area.

## Page behaviour
- New picker above the four built-in joints: one list of class and NPS (grouped by class, each row naming B16.5 or B16.47 Series A/B, bolt count, bolt size and bolt circle), one thread list, Apply.
- Fills boltCircleDiameter (mm), boltCount and boltRootArea (mm2), each with its source; switches bolt entry to count x area. Every filled value stays editable.
- B16.47 rows carry a note that NC-3658.3 is written for B16.5 flanges.
- The four built-in joints and their values are unchanged.

## Files
- New: converters/engineering-calculations/catalog/flange-bolting-data.js, flange-bolting.js, tabs/engineering-console-flange-bolting-control.js, tests/r4-2-flange-bolting-picker.test.mjs (+ docs copies).
- Changed: catalog/prefill-presets.js, catalog/selector-hub.js, tabs/engineering-console-datasheet-bar.js, tabs/engineering-console-actions.js (+ docs copies), scripts/ci/eng-calc-extra-test-files.txt.

## Results
- tests/r4-2-flange-bolting-picker.test.mjs: 8 PASS (presets unchanged, benchmark cases still run, 275 rows, 8 rows absent, series labels, spot rows, root areas, fill and required thread, picker vs NPS 6 Class 300 preset allowable within 1e-5, control HTML).
- Engineering, flange, prefill, console and CI list tests: 957 PASS, 0 FAIL, 2 skipped.
- Import check: 223 files, 0 missing, 0 mirror diffs.
- Browser: NOT_RUN (no browser here).

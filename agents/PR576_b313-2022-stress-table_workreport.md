# Work report: built-in ASME B31.3-2022 allowable stress table (S only)

Roadmap: R10 data table, D-01 (B31.3). Assignment: the B31.3-2022 table draft for the six picker materials, as the owner chose ("Built in", Dec 26).

## What changed
- `converters/b313-material-factors/b313-2022-allowable-stress.js` (new): S from ASME B31.3-2022 Table A-1M in MPa for A106 B, A333 6, A312 TP304, A312 TP316, A790 S31803 and A790 S32760. Every printed column from "minimum to 40 °C" up to the material's maximum use temperature; the column above the maximum is left out (A106 B / A333 6 stop at 575 °C, max 593; TP304 / TP316 at 800 °C, max 816; the two duplex grades at 300 °C, max 316). Each column records whether it is set by tensile strength, yield strength or the creep range, as the print shows (TP304 and TP316 138 MPa columns are yield-controlled). The Code notes that apply (3, 25, 26, 28, 57) are written in our own words; note 3 is cut off in the extract on file.
- Lookup takes an exact printed column only. A temperature between columns, above the maximum or for another material is refused with the reason. Nothing is interpolated: the extract on file holds no interpolation wording, so none is used.
- `PIPE.B313.THICKNESS` gets a fourth prefill picker, "ASME B31.3-2022 Table A-1M allowable stress", that fills S only, with its source. E, W and Y are left for the user. `PIPE.B313.MATERIAL_DESIGN` does not get it.
- New picker file `tabs/engineering-console-b313-stress-control.js`; wiring in the prefill bar and the console actions. docs/ mirror updated, byte for byte.

## What did not change
- The existing material picker, the owner's screening basis (S, E, W, Y at 20/80/120/300/420 °C) and every benchmark result. No solver default changes.

## E, W and Y
They are not in this data (the package has Table A-1 / A-1M only; E is Table A-1A / A-1B, W is 302.3.5, Y is Table 304.1.1). This blocks:
- an S, E, W and Y fill at any 2022 column for the thickness calc (only S fills; the user types E, W, Y);
- `PIPE.B313.MATERIAL_DESIGN`, which takes factors from the material master and needs all four;
- branch reinforcement and the XML to CII wall update, which use the same master.

## Checked values (read from the PDF page images, not the text layer)
| Material | Temperatures checked (°C: MPa) |
|---|---|
| A106 B | 40: 138, 250: 132, 400: 95.1, 575: 9.40 |
| A333 6 | 40: 138, 300: 126, 425: 79.5 |
| A312 TP304 | 40: 138, 175: 134, 500: 99.1, 800: 11.2 |
| A312 TP316 | 40: 138, 200: 134, 575: 97.8, 800: 10.4 |
| A790 S31803 | 40: 207, 125: 204, 300: 186 |
| A790 S32760 | 40: 250, 100: 248, 300: 233 |

## Tests
- `tests/engineering-b313-2022-stress.test.mjs` (new, 6 tests): PASS.
- `tests/engineering-b313-prefill.test.mjs`: PASS. One expectation changed: the thickness calc's picker list now ends with `b313Stress2022`; material design's list is unchanged.
- Full `node --test tests/*.test.mjs`: the only failures are the ones main has. NOT_RUN: Playwright pages (no browser here).
- Import and mirror check from `tabs/engineering-calculations-tab.js`: 558 files, none missing, no mirror differences.

## Limits kept
No PDF, page extract or copied note text in the repo. The 2024 edition is still missing.

# Work report: PR 536, R6.1 thermowell geometry scope (ASME PTC 19.3 TW-2016)

Owner's ask (23 Dec 2026): fix the free sources pack from web sources; owner then said to decide small steps without
asking. The pack's thermowell skeleton was not reused: its drawing file had a syntax error (tests 0 of 1 loaded),
its scope check omitted tip, taper and bore limits and the bore diameter range, and its "support collar above 127 mm"
rule is not in WIKA IN 00.15 (which says collars are outside the PTC 19.3 TW scope, p. 4).

## Source
WIKA data sheet IN 00.15, edition 08/2025, p. 8, "Design specifications in accordance with ASME PTC 19.3 TW-2016,
Table 4-1-1, 4-2-1"; note 1 allows L above 609.6 mm for one-piece designs. Read 23 Dec 2026:
https://www.wika.com/media/Technical-information/English/ds_in0015_en_co.pdf

## What the calc does and does not do
- Does: every geometry limit for tapered, straight and stepped shanks, with PASS / FAIL (or INDETERMINATE when L is
  above 609.6 mm and one-piece is not stated).
- Does not: the PTC 19.3 TW frequency, steady stress, dynamic stress or pressure checks; they are NOT_EVALUATED until the
  owner supplies the standard (data gap D-16).

## Results
| Check | Result |
| --- | --- |
| tests/vibration-thermowell-scope.test.mjs (new) | PASS 5/5 |
| tests/engineering-calculation-validation-reports.test.mjs (suite added, 15 cases) | PASS 25/25 |
| 32 engineering calc, console, schematic and vibration test files | 15 failures, the same 15 as main |
| Validation records | 15/15 cases pass, written by scripts/build-validation-records.mjs |
| Drawing | checked in the generated record PDFs |
| Browser | NOT_RUN |

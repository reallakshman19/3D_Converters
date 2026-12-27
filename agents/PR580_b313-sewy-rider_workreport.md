# Work report: rider on the owner's 2016/2018 B31.3 S, E, W, Y table (R10.18)

Display and report text only. No factor value, calculation, default, status or lookup rule changes.

## Assignment
Owner, 27 Dec 2026, answering that the built-in table is their 2016/2018 basis and not checked against
the 2024 edition: "its ok use it, add rider". The table stays in use; every place it supplies values shows
a rider in plain words.

## The table
Screening basis `OWNER-B313-SEWY-2026-08-11` in `converters/b313-material-factors/default-b313-material-factor-data.js`
(generated from `docs/Masters/b313-material-factor-master.json`). Its own `editionBasis`: "2016/2018
user-supplied basis; not independently verified against project edition 2024". Six materials at 20, 80,
120, 300 and 420 °C. The A106 B benchmark records (S at 0 to 340 °C, E/W/Y at 0 °C) and the 2022 Table
A-1M S picker have their own sources and get no rider.

## What changed
- `converters/b313-material-factors/owner-basis-rider.js` (new, 36 lines): the rider text, a short form,
  a source-reference token, and `usesOwnerSewyBasis(factorSources)`, which looks for the basis id (or its
  source authority on stored evidence).
- Thickness page pick (`catalog/pipe-catalog.js`, `catalog/b313-prefill.js`): the "Filled from" line under
  S, E, W and Y now names the owner's 2016/2018 basis instead of "ASME B31.3 Table A-1 and 302.3", and the
  Prefilled notice ends with the rider. Same for the material design pick. Values unchanged.
- Material design result (`adapters/b313.js`): warning `B313_OWNER_2016_2018_BASIS` with the rider, shown as
  a banner on the Results tab and carried in the exported audit record, which already carries the factor
  sources with their basis id.
- Page note above both B31.3 calcs (`tabs/engineering-console-plain-labels.js`): states the rider in
  place of "confirm them before use", and that the A106 B 0 °C entry is a separate benchmark.
- B31.3 Material Factors tab (`tabs/b313-material-factors-tab.js`): rider banner on the Coverage and factor
  views, saying the master's "edition 2024" label is the project edition, not the edition of these values;
  each owner row is marked in its Source authority cell.
- XML to CII preview fallback seed (`xml-cii2019-core/b313-preview-fallback-seed.js` and the auto-basis view):
  a seed from the owner table carries the rider and the token
  `BASIS=OWNER_B313_2016_2018_NOT_CHECKED_AGAINST_2024` in its source reference, which an accepted fallback
  keeps; the seed summary shows the short rider. Its strict path accepts only VERIFIED or PROJECT_APPROVED
  records, so it never takes values from this table.
- Thickness calc export: the field sources are not part of its exported record, so there is nothing to add.
- docs/ mirrors updated byte for byte. `scripts/ci/eng-calc-extra-test-files.txt` lists the new test file and
  `tests/plain-labels.test.mjs`, which was not in the CI list.

## Tests
`tests/b313-owner-basis-rider.test.mjs` (8 tests): rider matches the master's editionBasis; only owner rows
use the basis (A106 B 0 °C benchmark does not); thickness pick values unchanged with the rider on all four
field sources; 0 °C benchmark and 2022 S pick get none; material design warning with unchanged S; page note;
CII fallback seed rider, token and basis id; Material Factors tab banner and one mark per owner S row.

`tests/plain-labels.test.mjs`: the B31.3 note test (first head expected the old wording and failed; found in
review) now asserts the table source, the 1.2 % S comparison, that E, W and Y were not compared with a Code
edition, and the rider.

| Check | Result |
| --- | --- |
| New tests (8) | PASS |
| tests/plain-labels.test.mjs (16 tests) | PASS (FAIL at the first head 22e1e746, corrected) |
| All 74 test files that import a changed module, branch against main | Same failure count file by file; 2 xml-cii files fail 1 test each on main too |
| Engineering test set (393 files, 2,602 tests, CI list with the new file) | PASS: 2,599 pass, 0 fail, 3 skipped |
| Every b313 and xml-cii test file, branch against main | Same failure count file by file; all failures also fail on main |
| Import check from the console and the CII tab | 0 missing; one mirror difference (branch-format-extraction.js) is on main already |
| Browser check of the changed pages | NOT_RUN until merged and deployed |

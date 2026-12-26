# Work report: third page-fixes pass (R10.13)

Display changes plus one count on the AIV master panel. No calculation, default, status
contract or exported field changes.

## Fixed
- AIV readiness (follow-up to R10.15b): the summary card said "Method gap" while the table said
  "No method"; both now say No method. The readiness-clear banner no longer shows NOT_READY or
  METHOD_GAP, the assumption banner reads in plain words with the right plural, and the
  accepted badge reads Accepted. Test: tests/vibration-aiv-readiness-words.test.mjs (also covers
  the four table words, which had no test).
- R10.13.3 AIV blank-cell message: it told the user to pick a pipe size and schedule, but the
  working tables have no such picker. It now asks for the line's own data in the working tables,
  with units, and still names each blank cell.
- R10.13.4 AIV "Unresolved geometry 1" after loading D.2.3: the master panel counted a row as
  unresolved whenever the master had no matching pipe size, even when the row already held its
  own main OD and wall. It now counts only rows that still lack them. Tests in
  tests/vibration-aiv-master-db.test.mjs.
- R10.13.12 rounding:
  - AIV D.2.3 T2-6 detail: log10(N), Dext/dext and Lf to three decimals, N and N after FLM2 to
    three figures (7.99 × 10^9); hover keeps full precision. Test:
    tests/vibration-aiv-t26-detail-rounding.test.mjs.
  - Console Checks tab (API 610 and every calc): actual, allowable and utilization to six figures,
    full value on hover.
  - API 610 nozzle schedule: force and moment cells shown to six figures; the stored row keeps the
    full value until that cell is edited. Test: tests/engineering-console-check-rounding.test.mjs.
  - CL-A1 All inputs: Fill from R50 put values such as 13335.000000000002 in the boxes; they now
    read 13335, full value on hover, stored value unchanged. Test:
    tests/engineering-cl-a1-master-value-format.test.mjs.
- R10.13.9 CL-A1 card spacing and launcher: long Results notes span the whole row in plain weight
  instead of being squeezed into 150 px columns; the CL-A1 and PU-A1 launcher cards in the
  engineering console get padding and a button-style link (the product-card class removes all
  padding). Test: tests/engineering-cl-a1-result-cards.test.mjs.

## Checked live and left
- R10.13.7 (fea-core table stale after a new Fill): on the live page at 781262d3, with the fea-core
  comparison on, NPS 10 ear filled and all checks solved, then NPS 14 filled, every row of both
  tables went back to Not solved. Each check's port clears its result on apply, and the comparison
  table drops a row whose result is cleared. It no longer happens, so nothing changed.
- Amber warning mark (PR 577): same live run, NPS 10 ear: Twist slip showed ⚠ and "Solved with a
  warning: the solver did not fully converge"; fea-core converged on that case and CL-A1 stopped
  at 4 of 5 steps.

## Tests
- Engineering test set as CI selects it (390 files): all pass.
- Import and mirror check from the engineering tab and the CL-A1 page: none missing, no mirror
  differences.

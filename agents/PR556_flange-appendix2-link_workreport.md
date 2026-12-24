# Work report: R10.4 (ADV/FEA-15) link the Appendix 2 flange check from 3D_Converters

## Assignment
Make the Appendix 2 flange check reachable from 3D_Converters by linking (not porting), so one engine is maintained.
Stacked on PR 555 (R10.3), which adds the banner links this entry uses. No other branch or open PR did this.

## Change
- New `converters/engineering-calculations/linked-definitions.js` (73 lines): catalogue entries for calculations that run
  in another of the owner's apps. One entry, `FLANGE.APPENDIX2.DESIGN`, family FLANGE, blocked here, no inputs or outputs,
  `ui.externalCalculator` pointing at the Advanced_Analysis flange page and its validation record
  (`docs/validation/flange-appendix2/index.md` at `7bbf0f5c`, 9 of 9 published cases PASS there).
- Registered in `default-registry.js` (DEFAULT list) and exported from `index.js`. Docs mirrors copied byte-identical.
- New test `tests/flange-appendix2-link.test.mjs`.
- Page address: Advanced_Analysis deploys `flange.html` to its Pages site under `/Advanced_Analysis/`
  (`.github/workflows/deploy.yml`, `scripts/site-add-flange.mjs`). Not opened in a browser from here.

## Results
- `tests/flange-appendix2-link.test.mjs`: PASS 4 of 4.
- Engineering, flange and registry tests (336 files): 2333 tests, 2331 pass, 1 fail, 1 skipped. The failure,
  `node-history-registry-operations-adversarial` "pre-existing candidate and rollback roots remain byte-identical",
  fails the same way without this change.
- Browser: NOT_RUN.

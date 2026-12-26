# Work report: second page-fixes pass (R10.13, R10.15b)

Display changes only. No calculation, default, status contract or exported field changes.

## Fixed
- API 610 step-by-step view: the Table 5 line now follows the Table 5 utilization, so a case where only Annex F fails no longer reads "Exceeded Table 5 limit". When Annex F is chosen, a third line shows its result and governing check. Test added in `tests/api610-annex-f.test.mjs`.
- CL-A1 Results (R10.13.13): the assembly grip rows showed raw keys (`demand`, `minUtilization`, `maxUtilization`). They now read as plain labels, with the demand formula √(Fx² + (Mx/R)²).
- CL-A1 FEA checks table (R10.13.6): a check whose load steps did not all converge got a green tick. Its tab now shows an amber warning mark, and the table row says the solver did not fully converge. This covers checks that report result.converged and the joint check's pin contact (result.pinContact.converged); test in tests/engineering-cl-a1-fea-check-state.test.mjs.
- AIV and FIT wording (R10.15b): card purpose lines ("production-authorized", "assessment-level screening", "custody"), the AIV editor subtitle ("TABLE_DRIVEN · working tables are engineering authority") and the readiness wording now read in plain words. The readiness table shows Ready, Not ready, No method and Not applicable; the stored state names are unchanged.
- B31.3 thickness page: after a 2022 stress fill, the line under it named "the project masters"; it now names Table A-1M and asks for E, W and Y for the same material and temperature.

## Checked and left
- Fault 15 (duplicate fluid names on surge): the names repeat only between the Liquids and Gases groups of the list, which are labelled, so nothing changed.

## Not in this PR (needs the live pages open again)
- R10.13.3 AIV blank-cell message, R10.13.4 AIV "Unresolved geometry 1" after D.2.3, R10.13.7 fea-core table after Fill, R10.13.9 CL-A1 card spacing and launcher style, rest of R10.13.12 (unrounded API 610, nozzle table and AIV T2-T6 numbers).

## Tests
- Related sets (B31.3, API 610, ledger, plain labels, vibration AIV/FIT): PASS.
- Full `node --test tests/*.test.mjs`: 85 failing files on the branch and the same 85 on main (environment: missing paths, Playwright, Python). No new failure.
- Import and mirror check from the engineering tab and the CL-A1 page: none missing, no mirror differences.

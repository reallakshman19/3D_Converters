# Work report: R9.7 main-line LOF from FIT or AIV into SBC

Assignment: roadmap R9.7. Draft PR 510 on `claude/amazing-lovelace-3faxwa` (PR 509). Owner merges only.

## Change
- `tabs/main-line-lof-session.js` (new): in-memory list of FIT and AIV LOFs run in this session. Filled from the audit event the FIT page already writes (one line in `vibration-integrity-actions.js`) and from the AIV session module (two lines). It copies results; it never picks or combines them.
- `tabs/engineering-console-main-line-lof-control.js` (new): the control on the SBC page. One line each in the datasheet bar and the click handler. It is not in `selector-hub.js`, because these are session results, not database values.
- Fills `mainLineLof`, `endIMainLineLof` or both, plus `mainLineSourceRef`, only after a pick and Apply.
- Typing over a picked LOF clears the picked source text.
- `engineering-console-plain-result.js`: result sentence for SBC.
- Fix in `engineering-calculations-tab.js`: choosing the run mode now enables or disables Calculate straight away.

## Engineering boundary
EI T3.1 needs the main-line assessment LOF, the highest of all the main-line mechanisms. A FIT or AIV LOF is one mechanism. The control therefore never sets `mainLineStatus`, and the existing refusal of FIT_LOF_ONLY is untouched. AIV lists each welded discontinuity, because the AIV line summary is not authorised for screening.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-sbc-main-line-lof.test.mjs (new) | PASS 12/12 |
| Engineering, vibration, bolt, weight, hazard and app tests, against PR 507 | Same 87 failures before and after, none new |
| docs/ mirrors | PASS, byte-identical |
| Headless Chromium: FIT and AIV D.2 examples run, AIV LOF 0.29 picked, SBC calculated | PASS, no page errors; SBC LOF 0.412 = 0.29 x 1.42 |
| eng-calc-test-set on the PR | See the PR checks |
| SBC suite and records | No change: no kernel, case or record input changed |

The FIT hook cannot run in Node here (its page module needs xlsx), so the test checks the line in the source and the browser run exercises it. cdn.sheetjs.com is blocked here, so the browser used the npm `xlsx` 0.18.5 module in its place.

## After merging main (7886f18)
| Check | Result |
| --- | --- |
| tests/engineering-sbc-main-line-lof.test.mjs | PASS 12/12 |
| Engineering, vibration, bolt, weight, hazard and app tests, against main 7886f18 | Same 87 failures as main, none new |
| Headless Chromium on the top of the stack (PR 512): FIT and AIV run, AIV picked, SBC calculated | PASS, LOF 0.412, no page errors |

## Screenshots
![SBC page with a pick applied](evidence/PR510-r97/sbc-page.png)
![SBC result](evidence/PR510-r97/sbc-result.png)

## Data gaps and limits
- Results live in memory only: a page reload clears the list.
- No other main-line mechanism (surge, mechanical excitation, pulsation) feeds the list; the item names FIT and AIV only.

## Next action
R9.4 dropdowns on top of this branch.

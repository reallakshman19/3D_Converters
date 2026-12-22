# Work report: R9.4 dropdowns for inputs with a standard set

Assignment: roadmap R9.4. Draft PR 512 on `claude/amazing-lovelace-3faxwa-r97` (PR 510). Owner merges only.

## Change
- `catalog/standard-choices.js` (new): the lists, each with its source.
- `tabs/engineering-console-choice-field.js` (new): a dropdown in front of the existing typed field. "Other" clears the value and opens the typed field.
- One import and one call each in `engineering-calculation-console-sections.js` and `engineering-console-actions.js`; one export line in `catalog/index.js`; one CSS line.
- Slug page: one-sentence result, and the elbow drawing shows "Incomplete" while inputs are missing.
- No adapter, kernel, default or unit changed. The calc still receives a plain number or text.

## Changed fields
| Page | Field | Choices | Source |
| --- | --- | --- | --- |
| Slug | Elbow angle | 45, 90, 180, Other | ASME B16.9 elbows and returns |
| B31.3 thickness, material design | Negative mill tolerance | 12.5 %, Other (JSON) | ASTM A106 / A53 / A333, the source the pipe size picker already cites |
| Material design | Material ID | 6 materials | B31.3 material master |
| Material design | Material family | CS, LTCS, SS, DSS, SDSS | B31.3 material master |
| Material design | Manufacturing route | Seamless and three EFW routes | B31.3 material master |
| Material design | Dimension standard | ASME B36.10M, B36.19M | Pipe master |

## Survey: other inputs with a small set, not changed
| Page | Field | Proposed list | Why left |
| --- | --- | --- | --- |
| Blast | Drag coefficient Cd | From the R9.2 sourced list | Owner: stays typed until that list is merged |
| Empirical weight | Type, rating, size | From the weight model | Done in PR 508 |
| Detailed bolt friction | Thread half-angle | 30 (ISO metric and Unified, 60 degree thread), Other | Belongs with the bolt thread tables, R9.6 |
| Bolt calcs | Diameter, pitch, stress area, grade stress | Bolt size and grade | R9.6 |
| Branch reinforcement, external pressure | Mill tolerance percent | 12.5 %, Other | The pipe size picker already fills it with its source |
| B31.3 Chapter IX pages | Minus tolerance percent | By pipe specification | No source in the repo for Chapter IX pipe |
| B31.3 thickness, branch | E and Y | E by Table A-1B, Y 0.4 / 0.5 / 0.7 by Table 304.1.1 | The material picker fills them. Both depend on material, and Y on temperature, so a bare list invites a wrong pick |
| Branch reinforcement | Branch angle | 90, 45, Other | Line-specific; B31.3 304.3.3 allows any angle from 45 to 90 |
| API 610, API 617, NEMA SM 23 | Allowable multiplier | 1.0 as written, Other | One value only. API 610 Annex F 2.0 needs checks this page does not do |
| UG-44 flange | Moment factor FM | By class and size, Table UG-44-1 | The flange picker fills it |
| GRE flange | Part factors | Workbook values | From a project workbook, not a named standard |
| Relief gas and liquid | Dynamic load factor | None | Engineer's choice; the help text gives the workbook value |
| Relief liquid | Reaction angle | None | Line-specific |
| Relief gas | Atmospheric pressure | 101.325 kPa, Other | Depends on site altitude |
| Surge | Gas constant R | None | A physical constant; blank already uses 8314 as in EI D.2.5 |
| Slug | Dynamic factor, damping ratio | None | Left to the engineer by the method |
| Pressure class, SBC schedule and size, surge valve type | | | Already dropdowns |

## Results
| Check | Result |
| --- | --- |
| tests/engineering-standard-choices.test.mjs (new) | PASS 10/10 |
| ITHACA 78 degree case | PASS, same outputs from the page as from the direct call; expected values untouched |
| Slug suite and records | PASS 11/11, regenerate byte-identical |
| SBC suite and records | PASS 11/11, regenerate byte-identical |
| Engineering, vibration, bolt, weight, hazard and app tests, against PR 507 | Same 87 failures before and after, none new |
| docs/ mirrors | PASS, byte-identical |
| Headless Chromium: 90 picked (97.97 kN), 78 typed (87.19 kN), both B31.3 pages with picks | PASS, no page errors |
| eng-calc-test-set on the PR | See the PR checks |

## After merging main (7886f18)
| Check | Result |
| --- | --- |
| tests/engineering-standard-choices.test.mjs | PASS 10/10 |
| Engineering, vibration, bolt, weight, hazard and app tests, against main 7886f18 | Same 87 failures as main, none new |
| Headless Chromium: slug 90 and 78 degrees, both B31.3 pages, weight picker, SBC | PASS, same results as before the merge, no page errors |

The two B31.3 screenshots below were retaken after the merge, because main now requires the four allowances.

## Screenshots
![Slug page, 90 degrees picked](evidence/PR512-r94/slug-page-90.png)
![Angle blank](evidence/PR512-r94/slug-angle-blank.png)
![Angle 90](evidence/PR512-r94/slug-angle-90.png)
![Angle Other, 78 typed](evidence/PR512-r94/slug-angle-other-78.png)
![B31.3 thickness](evidence/PR512-r94/b313-thickness.png)
![B31.3 material design](evidence/PR512-r94/b313-material-design.png)

## Data gaps
- Blast drag coefficient (R9.2), bolt tables (R9.6), pipe tolerance for Chapter IX pipe.
- B31.3 material master: 6 materials only.
- Slug bends are still a JSON list; a bend table with an angle dropdown per row would need its own item.

## Next action
Owner decides on merging PRs 509, 510 and 512, in that order, after PR 507 and the stack below it.

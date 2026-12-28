# Work report: manual input for missing data, and the known issues page (PR 584)

Not related to the older reports numbered 584. No result changes while the new fields are blank. Calculation statuses stay as they are.

## Assignment
Owner, 28 Dec 2026: "others will be manual input. add a document known issues/ pending items and proceed".
Base: main eea0749a (PR 582 merged). Roadmap: R4.4, D-01, D-04, D-15.

## What changes
1. **Known issues page** (`docs/engineering-calculations/KNOWN_ISSUES_AND_PENDING_ITEMS.md`, new): manual inputs, known limits,
   sign-offs, checks that fail on every pull request, open questions. Every entry has an ID and, where one exists, a roadmap ID.
2. **Gas relief** (`relief/gas-reaction.js`, `adapters/relief-gas-reaction.js`): optional typed Z and its source. Z enters the
   closed-system force only, W²ZRT/(M·Ps·A). Blank keeps Z = 1 and says so.
3. **B31.3 material design** (`adapters/b313-typed-factors.js`, new; `adapters/b313.js`): optional typed S, E, W, Y and their
   source. The step table names typed factors, the refusal says what to type, and a factor given twice is refused.
4. **CL-A1** (`supports/cl-a1/fea-master-r50.mjs`): the R50 fill lists the shoe stiffener thickness as a value to enter, NPS 6 to 24.

## Example
| Case | Blank | Typed |
|---|---|---|
| Gas relief, 2 kg/s air, 300 K, 1 MPa abs, 0.001 m² | 344.4 N | 292.7 N with Z 0.85 |
| S31803, 168.3 mm, 5 MPa, 50 °C | Refused, no table value | t 2.446 mm with S 170, E 1, W 1, Y 0.4 |

## Validation
| Check | Result |
|---|---|
| Calc test set, 395 files, run locally | PASS after one expected count was updated for the three new benchmark cases |
| Validation records: gas relief 5 cases, material design 10 cases | PASS, rebuilt |
| Browser: gas relief, material design, CL-A1 fill at NPS 6 and 30 | PASS |
| `docs/` copies match the source | PASS |
| The same tests on main for comparison | NOT_RUN locally, no failure to compare; the calc test set workflow does it |

## Left out, because the method is not on file
Thermowell verdicts at a frequency ratio of 0.4 or more, and flange leakage Levels C and D (K-28, K-13).

## Exact next action
Owner review. Do not merge without the owner's explicit yes on this PR.

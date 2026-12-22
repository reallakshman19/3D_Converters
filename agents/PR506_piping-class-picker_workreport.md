# Work report: R9.1 piping class picker

Assignment: roadmap R9.1, from the user's quality bar of 22 Dec (inputs from dropdowns backed by a full database, with a named source for every filled value).

## Changes
- `catalog/piping-class-prefill.js` (new): indexes `docs/Masters/Piping_class_master.json` (590 classes, 10,691 usable rows), lists classes, resolves a class and size into each calc's own input keys.
- `catalog/selector-hub.js` (new): puts the class picker first on the eight pipe calcs and routes `{ pipingClass, nps }` picks to it. `catalog/index.js` now exports from the hub.
- `tabs/engineering-console-piping-class-control.js` (new): load button, class and size dropdowns, header/branch choice for branch reinforcement, on-demand loader.
- Datasheet bar and actions wired; docs/ mirrors updated.
- Tests: `tests/engineering-piping-class-prefill.test.mjs` (9). Two existing selector-list assertions updated for the new first selector.

## Calcs covered
B31.3 thickness, B31.3 material design, branch reinforcement, external pressure (UG-28), FIT, surge, slug, blast.

## Rules kept
- Nothing fills until the user picks a class and a size. Pressure, temperature and the other process values stay the user's.
- The 12.5 % under-tolerance fills only for seamless A106, A53 and A333 (the scope of `MILL_TOLERANCE_SOURCE`). Welded, clad and API 5L rows get none, and the page says so.
- The material id fills only when the class material matches an alias in the B31.3 material master. Otherwise the page says to pick it.
- A class that lists two pipes for one size shows both as separate size choices.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-piping-class-prefill.test.mjs | PASS 9/9 |
| Prefill contract, console prefill, B31.3 prefill | PASS 31/31 |
| Nearby console tests | 4 FAIL, same 4 fail on main |
| Full engineering subset | NOT_RUN locally; the eng-calc-test-set workflow runs it on the PR |
| Browser screenshot | NOT_RUN: the browser download for Playwright is refused by this session's network settings |

## Finding for the owner
The project pipe master stores whole-mm outside diameters (NPS 2 = 60, NPS 6 = 168), while its own inch column gives 60.33 and 168.28 mm. Every pipe-size prefill inherits this. Not changed here; it needs the owner's call.

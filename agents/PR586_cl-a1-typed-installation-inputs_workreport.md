# Work report: CL-A1 clamp installation values are typed, not built in (PR 586)

Not related to the older report numbered 586. Calculation statuses stay as they are.

## Assignment
Owner, 28 Dec 2026: draft a PR that takes the clamp torque calculation's values out of CL-A1. Earlier the same day:
"others will be manual input". Base: main bac30b59 (PR 585 merged).

## What changes
1. **Built-in data** (`index.html`): no clamp torque records, basis or worked-example values. Pipe diameters cite
   ASME B36.10M and EEMUA 144. The FEA evidence keeps 360 of 380 cases; the other 20 load with the user's own R50 file.
2. **Design tab**: friction, minimum and maximum service pressure, installation pressure target, nut factor and bolt
   stress limit are typed, or filled by **Load R50 data** from the user's own file (kept in the browser).
3. **FEA ear force** (`fea-master-ear-bolt.mjs`): D × b × p / 2 from the page's own diameter and band width, capped at the
   typed bolt limit, with the strip check against the typed maximum service pressure.
4. **Missing value**: the check is reported as not run. It never shows a pass.
5. **Documents**: `INPUT_BASIS.md`, known issues M-22 and K-29, and seven older work reports.

## Results compared with main
| Case | Result |
|---|---|
| Design tab, 17 sizes, user's R50 file loaded | Identical |
| Design tab, same six values typed | Identical, except that no historical screen is shown |
| FEA ear force, same values | Different at some sizes, because the diameter and band width are now the page's own |
| NPS 1/2, 3/4, 30, 36 | Can now be calculated from typed values |

## Validation
| Check | Result |
|---|---|
| CL-A1 and FEA test files, 43 | 37 PASS; 6 (r04c to r09) need a source file kept outside the repository, same on main |
| Same files with that source supplied | Same three failures as main (emp07, r07, r08) |
| Engineering test files | PASS |
| CL-A1 against fea-core, 262 cases | IDENTICAL 212, PASS 22, NEAR_ZERO 1, PATH_DIFFERS 1, NOT_CONVERGED 26 |
| Contact stiffness study, 60 cases | Medians support the default as before. NPS 1/2 and 3/4, new to the study, change more in one case each |
| Page in jsdom: blank, typed, R50 file loaded | PASS, 0 errors |
| Real browser | NOT_RUN |

## Highest risk
A user who opens CL-A1 as before finds grip, bolt and ear results blank until the six values are typed or their file is loaded.

## Exact next action
Owner review. Do not merge without the owner's explicit yes on this PR.

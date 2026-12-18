# CL-A1 — Integrated FEA module: All inputs tab and one result tab per failure

## 0. PR Mission Control
- Draft PR, unmerged; branch feat/cl-a1-integrated-fea; base main 03311a4.
- Owner request (Dec 18): integrate all FEA checks, prefill the pipe ring check from R50, put every input in one master tab and give each failure its own result sub-tab.
- No merge without the owner's explicit approval.

## 1. What changed
- New `fea-master-fields.mjs` (121 lines): 86 shared inputs in 8 groups, and a map from each check's own case keys to the shared keys. Only the keys a check's own choices use are sent (for example joint hole keys only for the hole model).
- New `fea-master-r50.mjs` (58 lines): fills the shared inputs from the loaded R50 design through the existing `liveDesignTransfer`. Every value is labelled with its source. Values that R50 does not hold are labelled "R50 FEA trial value, not your actual value".
- New `fea-master-view.mjs` (126 lines): the All inputs panel (R50 size, Fill from R50, Clear, Solve all checks, status table, grouped fields with source and "Used by" notes). Each check's own inputs fold into a closed "Check inputs" section on its result tab.
- `workspace-navigation.mjs`: the FEA area opens on All inputs; the "What do you want to check?" dropdown is replaced by a row of sub-tabs, one per failure, marked missing / ready / solved.
- `index.html`: All inputs tab and panel, sub-tab styles.
- `workspace.mjs`: wires the panel; `useAllHistory` shared with the existing workspace UI.
- `benchmark-template-links.mjs`: exports `templatePort` so the panel sends inputs through each check's existing port.
- `continuum-fea-view.mjs`, `split-continuum-view.mjs`, `contact-continuum-view.mjs`: the port's apply accepts an optional note so the check shows "Inputs sent from All inputs".
- No solver, validator or receipt code changed. docs/ mirror updated byte for byte.

## 2. Validation
| Check | Result |
|---|---|
| All 153 R50 fixtures for the 7 checks round-trip through the shared inputs unchanged | PASS |
| Stored receipts reproduce through the shared inputs (numerical match, 1e-9) for annulus, split, normal, friction, vector, local and the 3 joint models | PASS |
| Results through the shared inputs equal each check's own solve (deepEqual) | PASS |
| R50 fill, NPS 6 and 8: pipe ring gets all 9 inputs; 5 checks ready; local needs strip length; joint needs plate length then gusset tip depth | PASS |
| R50-filled pipe ring solves (peak von Mises > 0, residual < 1e-8) | PASS |
| Root and docs copies identical | PASS |
| tests/cl-a1-fea-master.test.mjs 6/6 | PASS |
| CI set: cl-a1-integrated-case 9/9, cl-a1-standalone-evidence 6/6, cl-a1-workspace-navigation 9/9 | PASS |
| Related: fea-cl-a1-handoff 6/6, xml229-weight-draft-workspace 13/13, xml229-weight-optional-json 6/6, all other cl-a1-*.test.mjs except below | PASS |
| cl-a1-r04c, r05, r06, r07, r08, r09 need the CL_A1_EMP03_SOURCE file, not in the repo; same failure on main | NOT_RUN |
| node --check on every cl-a1 .mjs | PASS |
| Full page in a simulated DOM (linkedom): tabs render, Fill from R50 fills all 9 pipe ring inputs for NPS 8, Solve all checks solves 5 checks with results identical to direct solver calls | PASS |
| Real browser (desktop/mobile) | NOT_RUN — no browser available in this environment |
| CI workflow runs the new test file | NOT_RUN — workflow files not changed by rule; the navigation test (in CI) now checks the new tab order |

## 3. Item register
- RISK-001: R50 trial values (pipe E 210000 MPa, wall = 10% of Ro, mesh sizes, stiffnesses) are placeholders, clearly labelled; the actual pipe wall thickness is still missing.
- RISK-002: no real-browser check of the new layout.
- GAP: actual pipe inner radius, strip free length, plate free length, gusset tip depth, ear data.
- DEC-001: inputs travel through each check's existing port; solvers untouched.

## 4. Next tasks
1. Real-browser check of All inputs and the sub-tabs on desktop and mobile.
2. Enter the actual pipe wall thickness and the missing lengths.
3. Add tests/cl-a1-fea-master.test.mjs to the CI workflow (owner's call).
No merge without approval.

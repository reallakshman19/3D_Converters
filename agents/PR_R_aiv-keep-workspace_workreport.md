# Work report: keep entered AIV and FIT data when the console re-renders (roadmap R10.13.1)

## Assignment
Browser check of the live site, 26 Dec 2026 (main b39688c, roadmap R10.2/R9.8): on the AIV
page, clicking a discipline filter pill (for example Supports) rebuilt the page and every value
typed into the AIV workspace was lost. Fix that first, in a PR of its own, and check whether the
same thing happens on other pages.

## Cause
`tabs/engineering-calculations-tab.js` `ctx.render()` destroyed the product workspace and mounted
a fresh one on every render. AIV (`VIB.AIV.ACOUSTIC`) and FIT (`VIB.FIV.FLOW_TURBULENCE`) keep
their entered data inside the workspace, not in the console's `state.draft`, so any render wiped it:
- a discipline filter click,
- the sidebar collapse button,
- opening the AIV validation report and coming back,
- the validation report loader finishing while focus was outside the console (`onSettled`), which
  could wipe the page with no click at all.
Ordinary registry calculations (B31.3, blast and the rest) keep their values in `state.draft`, so they
were not affected; the browser check confirmed B31.3 kept its values. CL-A1 and PU-A1 open as their
own pages and are not affected either.

## Change
- New `tabs/engineering-product-surface-keeper.js` (40 lines, named exports): records the mounted
  workspace host, keeps it while the same calculation stays selected, puts the same host node back in
  place of the new placeholder, and releases it only when another calculation or the vibration family
  landing is opened, or the tab is destroyed. While the AIV validation report is open the host stays
  detached and returns with the workspace view.
- `tabs/engineering-calculations-tab.js`: render uses the keeper; the AIV and FIT mounts record their
  host; tab teardown releases it. Backup #1725 taken before editing.
- `docs/tabs/` mirrors updated byte for byte.

## Tests
| Check | Result |
|---|---|
| tests/engineering-product-surface-keeper.test.mjs (kept on same calculation; detached while the validation report shows; released on another calculation or the family landing; render no longer destroys) | PASS (4) |
| Every test file that imports engineering-calculations-tab.js, one at a time | PASS |
| Engineering CI test set (vibration, engineering, hazard, app, extra list) | PASS: 2,560 tests, 2,557 pass, 0 fail, 3 skipped |
| docs mirror and import check | PASS: 551 files, 0 missing, 0 mirror diffs |
| Browser check of the fix | NOT_RUN: GitHub Pages serves main only and this machine has no working headless browser. Check on the live site after merge: load D.2.3, type a value, click Supports then Vibration, the value must remain. |

## Highest risk
A workspace that listens to the console's own state after mounting would now keep stale handoff
values (facility scenario handoff) until the calculation is reopened. Neither workspace reads them
after mount, so no change in behaviour is expected.

## EXACT_NEXT_ACTION
Rename this report to agents/PR<N>_aiv-keep-workspace_workreport.md once the PR number is known.

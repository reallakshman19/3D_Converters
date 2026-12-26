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
| tests/engineering-product-surface-keeper.test.mjs (kept on same calculation; detached while the validation report shows; released on another calculation or the family landing; render no longer destroys; handoff changed while AIV stays open; handoff cleared; unchanged handoff leaves results; console pushes handoffs, FIT uses events) | PASS (9) |
| Every test file that imports engineering-calculations-tab.js, one at a time | PASS |
| Engineering CI test set (vibration, engineering, hazard, app, extra list) | PASS: 2,565 tests, 2,562 pass, 0 fail, 3 skipped |
| docs mirror and import check | PASS: 552 files, 0 missing, 0 mirror diffs |
| Browser check of the fix | NOT_RUN: GitHub Pages serves main only and this machine has no working headless browser. Check on the live site after merge: load D.2.3, type a value, click Supports then Vibration, the value must remain. |

## Facility handoff while the workspace stays open (review correction, 26 Dec 2026)
The first version of this report said neither workspace reads the console's handoffs after mounting. That was
wrong for AIV: `tabs/vibration-aiv-state.js` copies the facility scenario handoff, status and error code at
mount, `tabs/vibration-aiv-execution.js` passes them into the screening run, and the FACILITY LINKED banner shows
them. On main a re-render remounted AIV and picked up a new handoff from the roadmap panel; with the workspace
kept, a run could carry the old facility run while the banner still read FACILITY LINKED.
- New `tabs/vibration-aiv-facility-handoff-update.js`: applies a changed handoff to the workspace state, sets the
  link intent from the new status, and clears readiness and results (they were checked against the old link).
  Typed line, source and path data stays.
- `tabs/vibration-aiv-qualification-tab.js`: the returned cleanup carries an `updateHandoffs` hook that applies the
  change and re-renders. Backup taken before editing.
- Console: after putting a kept workspace back, and whenever the roadmap panel reports a new facility selection,
  the current handoffs are pushed through that hook (`pushHandoffs`).
- FIT: no gap. It gets its project evidence and lifecycle handoffs as events dispatched to its host, which stays
  in the page, so a kept FIT workspace receives them as before.

## Highest risk
A workspace that reads some other console state after mounting and has no update hook would keep the old value
until the calculation is reopened. AIV's facility handoff and FIT's project handoffs are covered; no other console
state is passed to either workspace.

## EXACT_NEXT_ACTION
Done: renamed for PR 567. Next: browser check on the live site after merge.

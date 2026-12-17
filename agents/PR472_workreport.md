# CL-A1 one-click historical data — work report

## Ask (owner, 17 Dec 2026)
Historic data had to be clicked and imported several times, and the results still said "enter project stress limit", showed a separate "reference only" line and a hard-to-read interpretation. Owner asked for one button for all historic data.

## What changed
- New `historical-preset.mjs`: `applyAllHistory` fills, for one NPS and in one step: pipe material (carbon steel, assumed, only when blank), drawing two-band assembly, historical fit, friction and bolt settings, historical installation pressure, workbook loads, historical shoe and weld geometry, and the R50 stress limits. Entered values, measured installation, an entered shoe and project criteria are kept. It returns a plain message listing what was loaded and what R50 does not have.
- `historicalLimits` reads Final!K12 (fy 245), K13 (fu 400), K23 (γM0 1.0), K24 (γM2 1.25) from the matching R50 row; βw 0.85 comes from the historical calculation (CAL-STD-2-3416A/B-11). Section limit 245 MPa, weld resultant resistance 217.355 MPa.
- Design start: "Historical NPS" picker (labels sizes with no shoe or no limits) and a primary "Use all historical data" button. After loading it calculates and opens Results with the load summary on top.
- Results wording: "Weld check" and "Section check" now state "Within limit / Above limit: x% of y MPa (basis)". Project limits are used first, then the historical criterion. The separate "reference only" line is gone. "What this means" and "Historical data used" replace the old Interpretation line.

## R50 coverage by size (from the one-click run)
- NPS 2–24: everything loads; no blank inputs.
- NPS 30, 36: no historical installation pressure and no shoe sketch.
- NPS 42, 48: no shoe sketch.
- NPS 1, 1.5: no workbook loads, no shoe, no stress limits.
- NPS 0.5, 0.75: as 1 and 1.5, and no installation pressure.

## Evidence
- Calculation modules are unchanged. Worked example on main and branch: grip 7.759% / 3.88%, weld 1.846 MPa, section lower bound 2.495 MPa. One-click NPS 6 from a blank page gives the same numbers.
- New test `tests/cl-a1-one-click-history.test.mjs` (5 pass). Mirror list now includes `historical-preset.mjs`.
- CL-A1 suite: branch 53 pass / 6 fail / 2 skip vs main 48 / 6 / 2 (same env-dependent failures). With CL_A1_EMP03_SOURCE: 59 / 3 vs main 54 / 3 (same three).
- Workbook replay not rerun: no calculation or replay module changed (only workspace.mjs, design-path.mjs, workspace-ui.mjs display code and the new preset module).
- jsdom DOM run of the button for all 20 sizes: 0 page errors.
- Real browser check: not run (no headless browser here).

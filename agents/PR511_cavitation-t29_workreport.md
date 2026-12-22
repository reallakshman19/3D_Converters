# Work report: cavitation and flashing calc (R3.5, EI AVIFF T2.9)

## Recovery first
- PR 511, branch `claude/eager-dijkstra-c8bpbt`, base `main` (PRs 496 to 503 are merged; main 7886f18 was merged in on 2026-12-22). Merge order: this, then 515, then 516.
- Started from `wip/r35-cavitation` at ff62e566 (kernel, adapter, Pv table, fixture), which applied cleanly on PR 503 head a416bd4a.
- Merge waits for the owner's explicit yes.
- **Open decision (owner):** how the EI line total treats cavitation. Commit "R3.5: hold cavitation out of the EI line total" is a proposal, not approved. See below.
- Exact next action: get the owner's answer on that commit; if a published T2.9 example is found, add it as a B1 family and delete the hold.

## Done
- Kernel `converters/vibration/cavitation/`: Flowchart T2-9 and the FL table (printed p. 69, PDF p. 77), checked against the page image. Appendix B.5 rule (Pv not known: LOF 1), printed p. 157; the inherited files said p. 159.
- Vapour pressure table: 23 pure liquids, every 1 degC, from CoolProp 8.1.0 (MIT licence; owner answer 22 Dec 2026: use it if there is no licence problem and no placeholders). Regenerated here and identical to the inherited values: 6,174 values, all finite, positive and rising; worst interpolation error 9.2e-5.
- Fixed in the inherited kernel:
  - P1 between 0.96 Pv and Pv kept delta positive, so a line already boiling upstream scored LOF 0 when P2 = P1. P1 below Pv is now refused.
  - EI gives LOF 0 for a drop ratio under 1 even when P2 is below Pv (possible only close to boiling upstream). The LOF is left as EI prints it; the result now warns and the check asks for review.
  - A Pv typed while another Pv basis is chosen was ignored without a word. It is now reported.
- Adapter, suite (22 cases), records, schematic (valve or orifice, and the flowchart drawn as a pressure scale), step breakdown.
- Shared tests moved to another still-pending calc where they used cavitation as the blocked example. No VIB calc is pending any more, so the "pending stays blocked" test now covers the pending calcs of the other families instead of an empty list.

## EI line total (proposal, separate commit)
- The benchmark registry blocks the total for every line as soon as an active VIB calc has no B1 (published) and B2 family. Cavitation has no B1.
- `benchmark-held-capabilities.js` marks the calc as known but held. Result, compared with PR 503: identical. FIT-only line COMPLETE, LOF 0.34. Line that also needs cavitation: INCOMPLETE, `BENCHMARK_NOT_READY:cavitationFlashing`, no total.
- Leaving cavitation out of the total the way slug loads are would hide a flashing LOF of 1.0, so that was not done.

## Validation basis
- No published T2.9 worked example was found: EI prints none, and the Veridian report leaves the column blank. A search prompt was given to the owner.
- 11 HAND cases: every flowchart branch, both limits met exactly, all four EI valve types, a datasheet FL. Recomputed with exact fractions in a separate script.
- 3 ORACLE cases against CoolProp run outside the app. The app table comes from the same library, so these check the table and interpolation only. Separately, CoolProp was compared with the Perry 8th ed. Table 2-8 correlations: within 2 % for 21 liquids; methanol 5.8 % at -20 degC and acetone 3.4 % at -30 degC. Not committed.
- 1 EI rule case (B.5), 7 refusals.

## Left out, and data gaps
- D-08: a published T2.9 example.
- Mixture vapour pressures (crude, condensate, glycol solutions).
- `EI_WATER_VAPOR_PRESSURE_ROWS` in `converters/vibration/masters/ei-aviff-appendix-b-data.js` is labelled EI Figure B-6 but agrees with steam tables within 0.3 %. The printed figure reads 1.7 to 9.8 % lower. Only reported; not changed or used here.
- The 2026 PF01 T2.9 records in `ValidationRecords/VibrationMasters/` still say the source is unverified. They are frozen evidence of that date and were left alone.
- Prefill is R4.3 (other session).

## Seen in shared files, not changed (other session's files)
- Choosing Qualification "screening" does not enable Calculate until the page redraws (for example by clicking a view tab). `tabs/engineering-calculations-tab.js:196` changes the state without a redraw. It affects every calc that needs screening mode.
- `scripts/validate-vibration-fit-ui-actions-browser.mjs` still lists surge, SBC, slug and cavitation as blocked.

## Checks
- PASS: `tests/vibration-cavitation-t29.test.mjs` 10/10 and `tests/vibration-benchmark-held-capabilities.test.mjs` 4/4.
- PASS: cavitation suite 22/22; records rebuild identically.
- PASS: touched suites compared with PR 503: 0 new failures (10 fail on both).
- PASS: Chromium run: blank form refused, water at 80 degC through a globe valve gives LOF 0.7, validation view 22/22. Screenshot `agents/evidence/PR511-r35/cavitation.png`.
- PASS: eng-calc-test-set on PR 511 at 513bfc7, after main was merged in. Only the backup log conflicted; entries of both sides are kept.
- FAIL, not caused here: 33 other jobs are red at 513bfc7. 31 of them show the same errors in the job logs of PR 513, the last PR merged to main. `node-and-chromium` runs the whole repository suite and fails the same 187 tests as on PR 502. `controlled-source-qualification` clones `reallaksh19/Common`, which GitHub reports as not found. Causes are listed in the CI comment on the PR.
- NOT_RUN: the full local test set (CI does this).

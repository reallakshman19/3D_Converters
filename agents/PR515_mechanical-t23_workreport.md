# Work report: mechanical excitation calc (R6.2, EI AVIFF T2.3)

## Recovery first
- PR 515, branch `feat/vib-mech-excitation-r62`, base `claude/eager-dijkstra-c8bpbt` (PR 511, R3.5; contains main 7886f18). Merge order: 511, this, 516.
- Merge waits for the owner's explicit yes.
- Exact next action: owner review. R6.3 (deadleg pulsation, EI T2.6) is stacked on this branch.

## Done
- Kernel `converters/vibration/mechanical/calculate-t23.js`. It reads the LOF values from the existing controlled table in `t23-method.js` (checked again against printed p. 54, PDF p. 62: all nine machine rows match), so there is no second copy of the numbers.
- Two rules from the same page that the existing direct-baseline screening leaves out:
  - Reduction to 0.4 after a detailed dynamic analysis (EI TM-09). It needs an explicit statement and applies only to reciprocating or PD machines and diesel engines.
  - A line on shared supports passes its own LOF over from 0.5 upwards.
- Extent of excitation (T2.3.1) is an input: attached, offshore same module or deck, onshore within one maximum skid length, or shared supports only. Outside the skid length the calc refuses.
- Adapter without defaults, suite (18 cases), records, schematic, step breakdown.
- Benchmark families in a new file, `converters/vibration/benchmark-families-t2-coverage.js`, because `benchmark-registry.js` is at 296 of 300 lines.

## This changes the EI line total
- Mechanical excitation is now READY in the benchmark registry. A line that needs FIT and mechanical excitation used to be INCOMPLETE with `BENCHMARK_NOT_READY:mechanicalExcitation` and no total. It is now COMPLETE with the higher LOF.
- The LOF that enters the total is the one the facility tab already screens (direct table values only). This calc page does not feed the total by itself.
- Without a family or a hold, the new active calc would block the total for every line.

## Validation basis
- PUBLISHED: EI D.2.4, printed p. 185 (compressor 0.2, motor 0.4, governing 0.4).
- ORACLE: Veridian .eit lines 3, 4, 5 and 7. All four hold the same data, so they are one case. It is separate software but the same EI example plant, so it is weaker evidence than a second plant would be.
- 9 HAND cases: the remaining table rows and both rules. They show the table is coded as printed. EI prints no example for them.
- 7 refusals.

## Findings in existing files (reported, not changed)
- EI prints one table row for diesel and gas engines, but its reduction sentence names diesel engines only. `mechanical/method.js`, `t23-method.js` and `EI_MECHANICAL_EXCITATION_ROWS` allow or list the reduction for the combined row, gas engines included. None of them applies it in the app today. This calc refuses it for gas engines.
- The repo key `FAN_OR_BLOWER` is wider than the printed row, which says "Fan". This calc shows `FAN`.

## Shared tests changed
- `vibration-ei-mainline-aggregation` and `vibration-benchmark-registry` used mechanical excitation as their example of a mechanism that is not ready. They now use reciprocating pulsation, which still is not. The assertions are the same.

## Left out, and data gaps
- Pulsation from reciprocating and PD machines (EI T2.4).
- A published example for any row other than motor and centrifugal compressor.
- Prefill is R4.3 (other session).

## Checks
- PASS: `tests/vibration-mechanical-t23-calc.test.mjs` 9/9.
- PASS: suite 18/18; records rebuild identically.
- PASS: 26 touched test files compared with PR 511: 0 new failures (11 fail on both).
- PASS: Chromium run: blank form refused; EI D.2.4 gives 0.4; mixed units (20 ft, 9 m) with the reduction gives 0.4 and both warnings; validation view 18/18. Screenshot `agents/evidence/PR515-r62/mechanical.png`.
- PASS: eng-calc-test-set on PR 515 at 1752457, after main was merged in. Only the backup log conflicted; entries of both sides are kept.
- FAIL, not caused here: 26 other jobs are red at 1752457. 25 of them show the same errors in the job logs of PR 511 and of PR 513, the last PR merged to main. The other one, `node-and-chromium`, runs the whole repository suite and fails the same 187 tests as on PRs 502 and 511. Causes are listed in the CI comment on the PR.
- NOT_RUN: the full local test set (CI does this). The facility tab was not opened in a browser; its line total is covered by the Node test only.

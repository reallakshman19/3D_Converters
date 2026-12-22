# Work report: small-bore connection calc (R3.2, second item of the PR 494 split)

## Recovery first
- Branch `feat/vib-sbc-t3`, stacked on PR 499 (stacked on 498, 497, 496). Merge order 496, 497, 498, 499, then this.
- Source: the SBC part of PR 494 (`feat/vib-slug-tha`): `converters/vibration/sbc/`, the qualified EI T3 master, controlled-PDF reconciliation.
- Merge waits for the owner's explicit yes.

## Done
- EI AVIFF T3 master and kernel moved over from PR 494 (Types 1 to 4, Flowchart T3-3 geometry, T3-5 to T3-8 per type, T3-9 location, Tables T3-1 to T3-3, Figures T3-1 to T3-4).
- Every table value and curve point checked page by page against the owner's guidelines PDF (Common @1b31aeb). Two fixes:
  - Type 3: Flowchart T3-9 sets LOFLOC = 1 for Type 3. PR 494 looked up the location score instead.
  - Figure T3-4: the lowest zone is labelled 0.3 in the figure. EI's own worked example D.7 reads 0.2. The figure governs; D.7's result (0.7) is the same either way. Reconciliation record and doc updated with the reason.
- Adapter `VIB.SBC.SMALL_BORE` replaces the reserved stub: no input defaults, per-type required fields, main line status required, a FIT-only main line LOF refused (EI T3 needs the qualified main line LOF), blank type refused. Registered; removed from pending.
- Validation suite, 11 cases: EI D.5 to D.8 published, Veridian line 4 (the only SBC line in the .eit) at full precision, four hand cases (Class 1500 valve, Type 3 with known main line, Figure T3-4 lowest zone, Type 4 with different ends), two refusals. Fixture `tests/fixtures/sbc-t3-benchmark-cases.json`.
- Records under `ValidationRecords/EngineeringCalculations/VIB.SBC.SMALL_BORE/` (PDF + project JSON per case), schematic per type, step breakdown in plain words.
- Vibration benchmark registry: `smallBoreConnections` gets B1 (EI) and B2 (Veridian and hand) families. SBC workspace now says the calc runs in Engineering Calculations instead of showing a disabled button.
- Removed: reserved adapter and kernel stubs, PR 494's candidate Type 1 file, PR 494's worked-example JSON (replaced by the fixture).

## Not covered
- Natural frequency checks for tonal excitation and the 300 Hz rule (EI T3.1, advisory).
- Basis prefill: SBC inputs are categorical (fitting, schedule, valve class), so there is no database value to prefill.

## Checks
- PASS: `tests/vibration-sbc-t3.test.mjs` 7/7 (EI table values, curve points, inclusive length bands per C.1.1, T3-9 rules, per-type required fields, all Type 3 spans blank refused, suite 11/11).
- PASS: SBC activation, controlled structure, PDF reconciliation gate, type contracts, benchmark registry, console preflight, validation reports tests.
- PASS: SBC validation suite 11/11, 44/44 checks; records rebuilt at 8cfabe05.
- PASS: engineering/vibration/hazard/app subset 1684 tests, 88 failures. 87 match the main baseline; the 88th (`hp-piping-class-engineering-review-disposition-ui`, test 1) also fails on main e9a4d643 and on PR 499's head when run alone, so it is not this PR's.
- NOT_RUN: real-browser check (no Chromium here).

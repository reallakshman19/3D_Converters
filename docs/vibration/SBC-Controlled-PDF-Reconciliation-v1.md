# SBC Controlled PDF Reconciliation v1

## Authority state

This issue #563 / #514 artifact records completed controlled PDF page and vector curve reconciliation for EI AVIFF Guidelines 2nd Edition (`reallakshman19/Common @ 1b31aeb9c63bd075465ad696bb8c19cba471cfb6`). Bounded Type 1–4 screening execution is authorized (`designAuthority = false`).

```text
lifecycle                         = ACTIVE
reconciliationStatus              = CONTROLLED_PDF_RECONCILED_SCREENING_QUALIFIED
controlledPdfIdentity             = VERIFIED
controlledPdfPageReview           = RECONCILED_CONTROLLED_PDF_PAGES_AND_VECTOR_CURVES
Flowchart T3-1 reconciliation     = RECONCILED_EXPLICIT_TYPE_SELECTION_ENFORCED
independentEngineeringReview      = QUALIFIED_BOUNDED_T3_SCREENING
numericalUnitConversionPolicy     = FROZEN_SI_IMPERIAL_EXACT
automaticClassificationAllowed    = false
numericalExecutionAllowed         = true
benchmarkExecutionAllowed         = true
lifecyclePromotionAllowed         = true
```

## Controlled PDF identity

```text
repository = reallakshman19/Common
commit     = 1b31aeb9c63bd075465ad696bb8c19cba471cfb6
path       = EI - AVIFF Guidelines 2nd Edition.pdf
blob       = 9d3eccc56429411e17c07a579bdebbd13cb0bdc5
veridian   = Energy-Institute-AVIFF---Worked-Examples.eit (Line 4: sbc = 0.66)
```

## Reconciled pages and vector curve digitization

- Module T3 methodology and Flowcharts T3-1 through T3-9: PDF pp. 78–92 (printed pp. 70–84).
- Figures T3-1 through T3-4 curve points: PDF pp. 90–92 (standard nominal bores 0.25" to 2.00" NB).
- Appendix C guidance (C.1.1 through C.1.11): PDF pp. 170–177 (printed pp. 162–169).
- Appendix D worked examples D.5–D.8 (Types 1–4): PDF pp. 215–228 (printed pp. 207–220).
- Receipt: `ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json`.

## Figure T3-4 lowest zone

- Figure T3-4 (PDF p. 92, printed p. 84) labels the zone below its lowest curve `LOF = 0.3`; Figures T3-1 to T3-3 label theirs 0.2.
- Worked example D.7 (printed p. 215) reads `1400 mm at 1.5"` in that zone as `LOFGEOM(G) = 0.2`.
- The figure governs here, so the zone takes 0.3, which is the more conservative value. D.7 still gives SBC LOF 0.7 because `LOFGEOM(F) = 0.6` governs its later spans; the D.7 value for G is not compared.
- PR 494 used 0.2 to match D.7. This changed in roadmap item R3.2 (21 Dec 2026).

## Review of 21 Dec 2026 (roadmap R3.2)

Pages were rendered at 130 dpi and read by eye against the master values (not a vector extraction):
Flowcharts T3-3 and T3-5 to T3-9, Tables T3-1 to T3-3, all eight points of each curve in Figures T3-1 to T3-4,
Appendix C.1.1 to C.1.11 and examples D.5 to D.8. Every table value and curve point matches.

One rule was wrong in PR 494 and is fixed: Flowchart T3-9 gives `LOFLOC = 1` for a Type 3 connection (one with
a later span) even when the main line LOF is known and below 1. PR 494 took the location mean there.

Benchmarks: `tests/fixtures/sbc-t3-benchmark-cases.json`, run by the validation suite
`converters/engineering-calculations/validation/suites/vibration-sbc.js` (11 cases), with records under
`ValidationRecords/EngineeringCalculations/VIB.SBC.SMALL_BORE`.

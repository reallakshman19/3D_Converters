# SBC Controlled PDF Reconciliation v1

## Authority state

This issue #563 / #514 artifact records completed controlled PDF page and vector curve reconciliation for EI AVIFF Guidelines 2nd Edition (`reallaksh19/Common @ 1b31aeb9c63bd075465ad696bb8c19cba471cfb6`). Bounded Type 1–4 screening execution is authorized (`designAuthority = false`).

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
repository = reallaksh19/Common
commit     = 1b31aeb9c63bd075465ad696bb8c19cba471cfb6
path       = EI - AVIFF Guidelines 2nd Edition.pdf
blob       = 9d3eccc56429411e17c07a579bdebbd13cb0bdc5
veridian   = Energy-Institute-AVIFF---Worked-Examples.eit (Line 4: sbc = 0.66)
```

## Reconciled pages and vector curve digitization

- Module T3 methodology and Flowcharts T3-1 through T3-9: PDF pp. 78–92 (printed pp. 70–84).
- Figures T3-1 through T3-4 vector polyline extraction: PDF pp. 90–92 (standard nominal bores 0.25" to 2.00" NB).
- Appendix C guidance (C.1.1 through C.1.11): PDF pp. 170–177 (printed pp. 162–169).
- Appendix D worked examples D.5–D.8 (Types 1–4): PDF pp. 215–228 (printed pp. 207–220).
- Receipt: `ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json`.

## Source erratum resolved

- On Figure T3-4 (PDF p. 92 / printed p. 84), the bottom region text prints `LOF = 0.3`, whereas Worked Example D.7 (PDF p. 223 / printed p. 215) evaluates `1400 mm @ 1.5"` (`<= 2.7 m`) as `LOFGEOM(G) = 0.2`.
- Runtime screening enforces `0.2` for the `<= BOT` region per D.7 while attaching an explicit `diagramBottomLabelNote` to every T3-4 bottom-zone result.
- Superseded `Advanced_Analysis@6111ddbc` `P0_SBC_Master_Data.md` curve values remain retained strictly in `ei-aviff-sbc-t3-candidate.js` for historical `#514` quarantine regression auditability.

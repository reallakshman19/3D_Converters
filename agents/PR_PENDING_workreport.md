# PU-A1 combined failure audit — work report

## 0. Mission control
Mission: reconcile actual pickup-support mechanics and failure illustrations. Source: owner clarification, two nuts below M1 per carrier U-bolt leg; small pipe vertical load only.
Base: 187a28d137196b2aef28cafa04f327964729ea3f. Branch: feat/pu-a1-integrated-failure-audit-b1. PR pending. Stage 1 — implementation preparation. Engineering status: investigating. Next: fix verified installation/figure inconsistencies; preserve legacy reference results, use existing RG unilateral contact engine.

## 1. Engineering intent
Do not infer horizontal restraint from supported pipes, do not double nut capacity. Separate contact opening from collapse and illustrative drawings from solved deformation. No merge without approval.

## 2. Mission status
B1 IN_PROGRESS; B2–B5 NOT_STARTED.

## 3. Engineering item register
Preserve original audit register: https://docs.google.com/document/d/1yfOklOXZ0MHeP9NAMWXCVHBj31Qh1V1Wb4iHgBgc-hM/edit .
ISS-001: legacy flexible solver ties nut vertical translations; full coupled finite-rotation model remains to be developed.
ISS-002: incorrect friction arrows in EQ-01.
ISS-003: idealized fixed-wall drawings and missing double nuts.
ISS-004: future payload positions control installation local flange width.
RISK-001: rigid RG model is not a substitute for flexible M1 or carrier pipe strength.

## 4. Evidence
Pending implementation and validation.

## 5. Handover in 60 seconds
Inspect exact live source; implement auditable corrections in isolated branch. No capacity certification or merge.

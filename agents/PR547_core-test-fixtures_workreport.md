# Work report: engineering core test fixtures (old failures on main)

Assignment: owner, 23 Dec 2026, "You take the failures". One cause: stale fixtures in tests/engineering-calculation-core.test.mjs.

## Cause
The four failing tests were rewritten inline in #438 (5f5f78e0, 12 Aug 2026) and failed from that commit on. No calculation changed.

| Test | Was | Evidence | Fix |
|---|---|---|---|
| B31.3 benchmark direct-factor path | Inline fixture S = 116.79 MPa expected 12.277 mm; also lacked the 3 allowances made required on 21 Dec | B31.3 304.1.2 Eq. (3a) by hand with that S gives 13.565 mm, which the code returns. The test before #438 read Benchmarks/B313MaterialFactors/a106-grb-full-pipeline-benchmark.json (S 137.895 MPa, expected 12.5536 mm) | Read the fixture and expected value from that benchmark file again; type the 3 allowances as 0 |
| batch result isolation | Same B31.3 fixture | as above | as above |
| empirical documented sample | expected 3175 kg, approach FINAL, modelId null | No source for 3175 in the repo. The weight master (default-weight-master-rows.js, unchanged since July) has NPS 10 Class 900 flanged gate valve BW KG = 765, and FINAL returns the exact master cell. The pre-#438 test checked central-vs-direct parity | Assert parity with the direct estimator and the master cell 765 kg (EXACT, MASTER_CELL) |
| validation and resolution (psig) | expected 0.0689475728 MPa to 1e-12 | 1 psi = 6894.757293168361 Pa exactly, so 10 psig = 0.06894757293168361 MPa; the old literal is truncated by 1.3e-10 | Exact value, same 1e-12 tolerance |

No tolerance was loosened and no calculator code changed.

## Results
- node --test tests/engineering-calculation-core.test.mjs: PASS 17 of 17 (was 13 of 17).

# EI AVIFF worked-examples .eit (Veridian) benchmark

Owner-supplied benchmark set (2026-12-20): `reallakshman19/Common` at commit
`1b31aeb9c63bd075465ad696bb8c19cba471cfb6`.

| File in Common @1b31aeb | Git blob | Used here |
|---|---|---|
| `Energy-Institute-AVIFF---Worked-Examples.eit` | `aaf3afe262b19f927fe05e0c44f07f08167fbfa0` | Copied byte-for-byte into this folder; FIT and AIV replay |
| `EI - AVIFF Guidelines 2nd Edition_Examples.pdf` | `3e2517d0df527a051084fc02e69cb7afa31f8d47` | Same blob as the FIT worked-example pin (`Benchmarks/VibrationFIT`) |
| `EI examples.pdf` | `1ddef94f81bd30570d1b1f86b1d3e2acdcc17dec` | Same blob as the AIV D.2.3 PDF pin |
| `Energy-Institute-AVIFF---Worked-Examples.doc.docx` | `ceee15ed5f7f320045d5f3979024e2e8664613f2` | Same blob as the FIT/AIV qualification pin |
| `EI - AVIFF Guidelines 2nd Edition.pdf` | `9d3eccc56429411e17c07a579bdebbd13cb0bdc5` | Method reference only (not copied) |

Earlier pins name `reallaksh19/Common` at older commits; the blobs above are identical, so the
expected values do not change (audit F16 reconciliation). The PDFs are not copied into this repository.

The `.eit` line values (`fit`, `aiv`) are Veridian results rounded to two decimals; tests compare
within that rounding (±0.005 LOF). Test: `tests/vibration-eit-veridian-benchmark.test.mjs`.

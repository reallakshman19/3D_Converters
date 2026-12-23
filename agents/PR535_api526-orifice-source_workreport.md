# Work report: PR 535, R4.2 cite the API 526 orifice source

Owner's ask (23 Dec 2026): review the free sources pack, search the web and fix. The pack's API 526 table matched
main's 14 areas, but main named no source. This PR adds the source only; no value changes.

## Sources checked (23 Dec 2026)
- Crosby J-Series data sheet, Emerson VCTDS-00597-EN: D 0.110, E 0.196, F 0.307, G 0.503, H 0.785, J 1.287,
  K 1.838 (pp. 30-48), L 2.853, M 3.60, N 4.34, P 6.38 sq.in. (pp. 51-60). Q, R and T not reached in the fetched text.
- Neutrium "Relief valve orifice area to API RP 526" (cites API RP 526 5th ed.): all 14, Q 11.05, R 16.00, T 26.00.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-api526-orifice-source.test.mjs (new) | PASS 2/2 |
| Orifice-related tests (5 files) | PASS 34/34 |
| Browser | NOT_RUN |

# Work report: wording corrections from the calc sign-off packs (PR 581)

Text and warnings only. No equation, constant, default, verdict or calculation status changes.

## Assignment
Owner, 27 Dec 2026: "Start the whole batch" (sign-off packs for B31.3 thickness, branch reinforcement, UG-28 and flange
leakage, with fixes gathered in one PR). Rule for the batch: a wording or display fault goes in; a change to a calculated
value stops and goes to the owner with numbers. Base: main 5a7d9de9.

## What was wrong
- **UG-28 (`PIPE.EXTERNAL_PRESSURE.CHECK`)**: the page said the Factor A equation agrees with Table G within −8.9 % to +3.5 %.
  Against 140 Table G points supplied by the owner (Do/t 150 to 1000) it reads up to 15 % high for L/Do 1 to 50 and up to 58 %
  high below 0.1, which makes the allowable pressure too high. The page also did not say that B31.3 304.1.3 is quoted with a
  lower stress limit for Do/t < 10 than the VIII-1 rule used here.
- **Branch reinforcement (`PIPE.BRANCH.REINFORCEMENT`)**: the page said welds are "trimmed at L4 and d2". Each weld is cut at only
  one of the two limits, so large entered throats can be credited outside the zone. It also did not say that an area pass does
  not cover a pipe wall that is too thin for pressure (a warning is given, the verdict stays PASS).
- **Flange leakage (`FLANGE.LEAKAGE.CHECK`)**: bolting at exactly 20,000 psi (137.895 MPa) is refused by the 138 MPa gate, and the
  page did not say so.
- **B31.3 thickness**: nothing to correct.

## What changed
- `adapters/pipe-external-pressure.js`: limitation lines, two help texts, one existing warning text, and a new warning
  `FACTOR_A_EQUATION_MAY_READ_HIGH` where the short-cylinder equation supplies A.
- `adapters/pipe-branch-reinforcement.js`: limitation lines, the weld basis help and two warning texts.
- `adapters/flange-leakage-nc3658.js`: two limitation lines.
- Basis notes `EXTERNAL_PRESSURE_UG28_BASIS.md`, `BRANCH_REINFORCEMENT_BASIS.md`, `NC3658_3_BASIS.md`: the ranges, the open choices
  and the B31.3 source. Error ranges only; no Table G or CS-2 value is stored (owner decision R10.11).
- Tests in the three registry test files. `docs/` mirrors copied byte for byte.

## Validation
| Check | Result |
|---|---|
| Registry tests for the three calcs | PASS |
| 196 test files that touch the engineering calcs, against main at 5a7d9de9 | PASS: 5 new tests pass; the same 17 failures as main |
| Results before and after, 11,600 random cases for the three calcs | PASS: outputs, verdicts and refusals identical |
| Pages opened in a browser | NOT_RUN |

## Left for the owner (would change calculated results, not coded)
1. UG-28: replace the Factor A equation with the von Mises lowest-lobe form, bridged between lobes. It matches the 140 points
   within −5.1 % to +0.3 %, against −4.1 % to +58 % now.
2. UG-28: offer the B31.3 304.1.3 stress limit (1.5 × instead of 2 ×) for Do/t < 10.
3. Flange leakage: set the bolting gate to 137.895 MPa.
4. Branch reinforcement: cut both welds at both zone limits.

## Exact next action
Owner review. Do not merge without the owner's explicit yes on this PR.

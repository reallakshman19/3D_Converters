# Work report: blast drag coefficient source (R10.17)

## Assignment
Roadmap plan item "Blast Cd source": DNVGL-RP-D101 3.11.2.5 gives Cd = 1.0 for piping and cites API RP 2FB. The owner
supplied the D101 extract on 26 Dec 2026; it is not committed.

## Changes
- `catalog/standard-choices.js`: the blast page's drag coefficient gets a pick list with one option, "1.0 for piping
  (DNVGL-RP-D101 3.11.2.5, API RP 2FB)", plus Other to type a value. Nothing is filled until the user picks. The calc
  still receives a plain number.
- `adapters/hazard-blast.js`: help text on Cd (D101 3.11.2.5, in our own words) and on FDLF (D101 3.11.2.6: a
  conservative 1.5 to 2.0 when there is no dynamic or modal analysis). No default and no value change.
- docs/ mirrors updated.

## Not used
FABIG TN-08's 1.2 for pipes, which reaches us only as cited in the AIDIC CET vol. 67 paper. The standalone API RP 2FB
and FABIG TN-08 are not in the package.

## Tests
- tests/engineering-standard-choices.test.mjs: the old test that the Cd field "stays a typed number until a sourced list
  exists" is replaced by one that checks the source, the single 1.0 option, Other, the help text, that nothing is
  pre-filled, and that picking it sends 1. The choice count goes from 7 to 8. PASS.
- Engineering set (2,661 tests): the only failures are the 7 environment-only files that fail the same way on main. PASS.

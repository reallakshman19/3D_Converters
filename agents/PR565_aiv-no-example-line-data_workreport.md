# Work report: AIV, no example pipe for line data (PR 565, follow-up to PR 564)

## Assignment
Stop the AIV assumption profile from filling a line's own data from the EI
worked example D.2.3 pipe. Blank main OD, main ID, main wall and branch OD are
asked for; a blank duplex state becomes UNRESOLVED so readiness asks for it.
The loaded D.2.3 example keeps working. The D.2.3 A, S, B, FLM1, FLM2 and Lf
boxes in the profile editor are read-only, since the calc (PR 564) works these
out from each line and never reads them.

## Changes
- `converters/vibration/aiv/aiv-assumption-profile.js`: defaults for
  mainOutsideDiameter, mainInsideDiameter, mainWallThickness and
  branchOutsideDiameter are blank (were 168.3 / 154 / 7.11 / 60.3 mm, the D.2.3
  pipe). duplexState default is UNRESOLVED (was NO, which skipped FLM3 and hid
  PR 564's duplex warning). The three main dimensions left the profile's
  required list. The resolver returns `lineDataRequired`: every assessment row
  whose main OD, ID or wall (and branch OD for a weldolet or tee) is still blank.
- `tabs/vibration-aiv-execution.js`: `assertAivLineDataEntered` stops Check
  readiness with AIV_LINE_DATA_REQUIRED and names each blank cell
  ("row 1 Main Outside Diameter, ..."), pointing to the pipe size and schedule
  pickers. Before this, a blank cell would have failed later in the CSV parser
  with a less helpful message, one cell at a time.
- `tabs/vibration-aiv-assumption-view.js`: the D.2.3 reference values render as
  read-only inputs with their own data attribute, so the change handler never
  sees them. The assessment section title says the line data is never filled
  from an example.
- Readiness already lists AIV_ASSESSMENT_DUPLEX_STATE_UNRESOLVED as missing,
  so an unknown duplex state now asks for an answer before screening. The
  master-data pickers (pipe size, schedule, material) still fill these cells
  first; the profile only acted on what they left blank.

## Tests
| Check | Result |
|---|---|
| tests/aiv-no-example-line-data.test.mjs (new, 2 tests) | PASS |
| tests/vibration-aiv-assumption-profile.test.mjs (old expectation of '154' replaced by blank geometry, UNRESOLVED duplex and the required list; new test for entered geometry) | PASS |
| tests/vibration-aiv-flare-network-readiness.test.mjs (network now carries its own NPS 8 Sch 40 geometry; new tests: blank geometry asked for by name, blank duplex makes readiness ask) | PASS |
| tests/vibration-aiv-screening-release.test.mjs (rows carry their own geometry; assumed-cell count 56 to 51, the 5 cells now entered by the user) | PASS |
| Loaded D.2.3 example through resolver and readiness | PASS: 1 row ready for qualification, 1 assumed cell (simultaneous group) |
| Engineering, vibration and CI-list set | PASS: 2,418 pass, 0 fail, 3 skipped |
| VIB.AIV.ACOUSTIC validation records rebuilt | PASS: no change |
| Import and docs mirror check from the AIV tab and the engineering index | PASS: 0 missing, 0 mirror diffs |
| Opened in a browser | NOT_RUN |

The three changed tests encoded the old behaviour (blank rows reaching
readiness on the D.2.3 pipe). They now enter the line's own data; no tolerance
was loosened.

## Not changed, still open
- The source defaults (mass flow 10 kg/s, 5 MPa to 1 MPa, 300 K, MW 20) and the
  0.8 m distance still fill blank source and relationship cells after the user
  accepts the profile. They are not D.2.3 geometry and were outside this
  assignment, but they also stand in for a line's own data.
- Main ID is asked for, not derived from OD and wall, because EI leaves open
  whether the wall is nominal or corroded.

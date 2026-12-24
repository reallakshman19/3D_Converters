# Work report: R10.7 run the calculation test files that no workflow ran

## Assignment
Owner's yes (24 Dec): edit the CI workflow so the calculation test files no workflow names run before a merge.
The ADV/FEA review counted 47; this covers every such file found on main 30f6c4dc.

## Change
- New `scripts/ci/eng-calc-extra-test-files.txt`: 71 test files that import the engineering calculations or vibration
  code, match none of `vibration|engineering|hazard|app-`, and appear in no workflow: B31.3 Chapter IX, bolts, flanges,
  equipment, relief, branch, external pressure, thermowell stress, FEA workbench, CL-A1 and the R10 tests.
- Left out: the six CL-A1 r04c to r09 tests, which need `CL_A1_EMP03_SOURCE`, a source file kept outside the repository.
- `.github/workflows/eng-calc-test-set.yml`: both runs add the files in the list (the head's list is used for the base
  run too, so files new to the base do not count as new failures). No other step changed.

## Results
- The 71 files on main: 505 tests, all pass (the 6 left-out files fail without their source file).
- Whole new set locally (377 files): 2503 tests, 2500 pass, 0 fail, 3 skipped.
- Workflow YAML parses. The real run is this PR's own CI.

# Work report: PU-A1 R10 docs mirror and import-chain test (old failures on main)

Assignment: owner, 23 Dec 2026, "You take the failures". One cause: the PU-A1 deployment copies fell out of step.

## Cause
- PR 476 (10bb46c4, 18 Dec 2026) replaced converters/engineering-calculations/supports/pu-a1-r10.html (R10's duplicate solvers retired; fea-core is the only solver) but did not copy it to docs/. GitHub Pages therefore still served the old R10, and the hash pinned in tests/engineering-pua1-workspace.test.mjs still named the old file. REAL deployment defect.
- The import-chain test required the key 20261214-pua1-r10-1 inside all six start-up files. 3948846a (14 Dec) and c798dc15 (16 Dec) bumped the keys on two edges, so it failed although every edge is still versioned and mirrored. Stale test.

## Fix
- docs/converters/engineering-calculations/supports/pu-a1-r10.html copied byte for byte from the root file; hash pin updated to the root file's SHA-256 (dd3922e0…).
- The chain test now checks every start-up edge imports the next file with a ?v= key, every file is byte-identical in docs/, and index.html still loads the 20261214-pua1-r10-1 release. scripts/build-github-pages-docs.mjs was not run.

## Results
- node --test tests/engineering-pua1-workspace.test.mjs: PASS 5 of 5 (was 3 of 5). Both test files that touch PU-A1: PASS 13 of 13.
- Not browser-checked on GitHub Pages.

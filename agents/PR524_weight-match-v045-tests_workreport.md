# PR 524: Weight Match browser tests on the v0.45 page

- PR 524, branch `claude/eager-dijkstra-c8bpbt`, base `main` (b5c86f3 merged in). Owner approved the plan on 22 Dec 2026.
- Criticality: STANDARD. Test scripts only; no app code, workflow, master data or tolerance changes.
- Exact next action: the owner decides on the merge and on the four findings below.

## Change

- New `scripts/xml229-v045-weight-source.mjs`: reads weights from the source XML and the CII without any app module.
- New `scripts/xml229-v045-weight-review-checks.mjs`: the checks for Weight Match (step 6) and Run (step 10).
- `p263`, `bundled-weight` and `four-real-masters` existing-workflow scripts: the part after Preview calls these checks. The Preview checks are unchanged.
- Expected values come from the source files. EF-05 is used for missing weights, because `FirstpassXML` has none missing.

## Checks

- PASS locally: `p263` and `bundled-weight`, in Chromium.
- FAIL locally, on purpose: `four-real-masters`, only on the four findings. Run with xlsx 0.18.5 from npm in place of the blocked spreadsheet site, so CI is the real result.
- PASS, controls: dropping flanges from the list, saving on Cancel, and accepting blanks in Run were each caught (scratch copy).
- NOT_RUN: `existing-stages-browser` (same script as four-real-masters; its workflow does not run for these files).
- PASS (CI at 29be9b4): `authored-existing-stages` and `bundled-valve-authority`, both red on PR 522; `compare` (eng-calc-test-set).
- FAIL, on purpose (CI at 29be9b4): `four-master-integrity`, on the four findings only.
- FAIL, as before (CI at 29be9b4): 15 other jobs, all red on PR 522 too. None is newly red.
- Still running when read: `c05-6-protected-browser`, `topology-continuity-delta`.

## Findings kept as failing checks (four-real-masters)

1. Run is not held for a source with staged JSON.
2. The CII for `FirstpassXML` lacks 9 of 31 flange and valve weights: 313.3 of 1,469.8 kg. Eight are lost before the enriched XML, one (100 kg flange, node 1700) after it. `converters/scripts/xml_to_cii2019_runtime_custody.py` refuses this file with CII_WEIGHT_OWNER_UNRESOLVED; the `v045/` copy has no such guard.
3. Run says "Preview has not been built yet" after a verified Preview.
4. Run calls support mapper, JSON trace and manual restraints "missing" when they were not used.

## Seen, not covered by a check

- Opening step 2 (Regex Tester) changes the CII: EF-05 with every weight skipped has 0 weighted rigids without that visit and 209 of 211 with it.
- Weight Match lists 180 parts for EF-05, Run asks for 189. The review list leaves out parts of 6 mm or less, Run does not.
- Weights skipped in Run's first popup are asked for again in a second one.
- Undo is refused after only visiting another step.
- With the four real masters, Run on `FirstpassXML` fails with "UXML route blocked 3 parity mismatch(es)" and gives no CII (seen locally only).

## Dropped, no equivalent on v0.45 (in the approved plan)

"Verified Preview facts" status, apply all above a percentage, weight decision audit download, review backup and restore, readiness export, governed / XML-only choice.
Also dropped, not named in the plan: the header badge check, which compared with the readiness export, and the 1200 px checklist width.

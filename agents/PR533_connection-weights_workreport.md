# PR 533: v0.45 CII, app-matched weights on a branch's connection nodes no longer stop the CII

- PR 533 (was WIP `connection-weights`), branch `claude/eager-dijkstra-c8bpbt`, base `main` e8d7338. Asked for by the Owner on 23 Dec 2026 ("Fix enriched refusal"; one small draft PR).
- Criticality: ENGINEERING_CRITICAL (decides which weights stop a CII on the live Run page). No CII that main makes changes.
- Merge: Owner only, not given.
- Exact next action: the Owner decides on the merge.

## Cause

AVEVA gives each branch a RIGID node at its start and at its end, with one reference for both and no weight. The weight master match takes the two for one part as long as the whole branch and gives them a weight. These nodes have no CII element: the short drop removes an end node beside the last part, and no element ends at a first node. The check of PR 527 took the matched weights for lost component weights and refused the CII. `Benchmarks/enriched`: 9 weights, 518.698 kg, on every default Run.

## Rule

Such a weight is named in the Run log and does not stop the CII, only when all of this holds. Otherwise it is refused as before.

1. The node is a RIGID connection (a flange, valve or instrument is not).
2. The source gives that connection no weight (without a reference it is in doubt, so refused).
3. Nobody typed or picked the weight in the review (`overrides.rigidWeight`).
4. The part beside it has its own weight in the CII.

## Files

- `v045/tabs/xml-cii-2019-standalone/xml-cii-connection-weights.js` (new): the rule, the Run log line, the first nodes for the engine.
- `xml-cii-workflow-service.js`: calls it. `xml-cii-uxml-route.js`: hands over the short drop's record. `xml-cii-weight-custody.js`: exports `weightedNodes`.
- `v045/converters/scripts/cii2019_weight_check.py`: lists a first node's matched weight when the element after it has its own.
- `tests/xml-cii-v045-connection-weights.test.mjs` (new).
- `.backups/log.json`: backup tool.

## Checks

- PASS: `enriched`, default settings with the shipped weight master: 65 rigid elements; each of the 67 weighted source components is in the CII once, read by code outside the app (ORACLE: source file). Two elements differ from a plain list: 607.684 kg is a blind plus its flange (rule of 23 Dec); 117.085 kg is the app's match, kept over the blind's 70 kg, as on main.
- PASS: 35 models with the weight master and 35 without, against main: only `enriched` with the master changes (refused -> CII); 67 CIIs byte-identical; `golden-30`, whose own source weights are lost, is refused with the same message.
- PASS in Chromium: `enriched` gives its CII, the same bytes as outside the browser; no page errors.
- PASS: HAND cases: listed, and refused for each condition that does not hold.
- PASS: the 46 suites that use the changed files, on this branch and on main, each with its own TMPDIR: 35 pass; the same 11 fail on main with the same errors (x3, x4, x5a, preview-run-parity-closure, runtime-custody, weighted-geometry, bm2-source-transfer-contract, json-restraint-native-check, native-substage-diagnostic, p4-two-click-real-worker-browser, physical-v2-multislot-native-check). The eng-calc-test-set runs in CI.
- NOT_RUN: opening the CII in CAESAR II; Mode B in a browser.

## Other open work

- PR 531 (draft, another agent) turns the same refusal into a warning. It changes four of the same files: COORDINATION_REQUIRED. A trial merge with its head e845c7a has no conflict, and `enriched` gives the same CII there. In `tests/xml-cii-v045-connection-weights.test.mjs` the "still refused" checks of the start connection then need PR 531's warning text instead. This PR says which weights are not lost, PR 531 what happens to lost ones.

## Found, not changed

- With the UXML route switched off in step 10 (on by default), `enriched` is still refused with app-matched weights: 14 weights, 765.5 kg, also on plain branch ends, second nodes and a valve start. That needs a wider rule.
- The match itself still gives connection nodes a weight, so the Enriched XML and the review show it.

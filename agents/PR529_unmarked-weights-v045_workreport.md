# PR 529: v0.45 CII, weights on parts without the Rigid mark

- PR 529 (was WIP `unmarked-weights`), branch `claude/eager-dijkstra-c8bpbt`, base `main` 27dffc4, main 3490b28 (PR 528) merged in. Plan approved by the Owner on 23 Dec 2026 ("Build all four parts"; one draft PR).
- Criticality: ENGINEERING_CRITICAL (CII rigid weights and which elements are rigid, live Run page).
- Merge: Owner only, not given.
- Exact next action: the Owner decides on the merge.
- PR 528 (skipped weights stay 0 kg) was merged to main during this work; its tests pass with this change.

## Why

PR 527 checks weights only on parts marked Rigid 2. Weights on other parts were left out of the CII without a word, and some flange weights were written twice.

## Change (Owner's rules of 23 Dec 2026)

1. **Blind flange.** A blind's (FBLI) own weight goes on the one CII element it lies in: alone when the element is just the blind, added to the flange's weight when the element also holds the flange after it. A weight the element already has (typed or matched) is kept.
2. **Flange weight once.** A flange weight given at both flange ends is no longer also written on the element before the flange. Plain pipe there is pipe again (it was rigid); a blind there gets the blind's weight. If the element holds something else (a gasket set, a blind without a weight), it is only listed (`CII_WEIGHT_UNCLEAR`).
3. **Olet.** Not written; the Run log names it with its kg and the reason.
4. **Any other unmarked weight** without its element: no CII, named in the message as in PR 527. One exception, found in the browser: weights the app itself matches to the plain pipe before a flange, by the pipe's length, are listed and not refused. They were never in the CII.

Files: new `v045/converters/scripts/cii2019_weight_check.py` (also takes the refusal from `cii2019_weight_custody.py`), registered in `engine.js`; `xml_to_cii2019_runtime_custody.py` (import); `xml-cii-weight-custody.js` and one line in `xml-cii-workflow-service.js` (unmarked source weights lost with a short piece); `v045/roundtrip_foundation/lineage.py` (the evidence finds a blind as the source of its element's weight; it said `CONFLICT` for the 14 blinds otherwise). No input default and no engineering factor added.

## Result

| Model | Blinds on their element | Pipe again | CII rigid kg before | after | Source kg, each part once, without olets |
|---|---|---|---|---|---|
| EF-05 enriched-3 | 9 | 12 | 2609.870 | 2508.650 | 2508.650 |
| `enriched` | 2 | 2 | 5390.999 | 5780.683 | 5780.683 |
| LAUNCHERTOPO | 3 | 1 | 1376.430 | 1541.932 | 1541.932 |

Olets listed: 2 in EF-05 enriched-3 (381.848 kg), 1 in LAUNCHERTOPO (101.189 kg), 1 in XMLwithseveralOrigins (61.142 kg). Listed as unclear: ExpectedXML element 1350-1369 (59 kg).

## Checks

- PASS: 42 models, CII from the XML and from the UXML, against main: only the three models above change (6 CIIs), 67 CIIs byte-identical. In the three, only the planned elements' rigid pointer and weight change, plus the rigid count.
- PASS: weights read from the source with `scripts/xml229-v045-weight-source.mjs` (no app code): each component weight is in the CII exactly once. New in `tests/xml-cii-v045-weight-custody.test.mjs` for ExpectedXML, LAUNCHERTOPO and `enriched`.
- PASS: new `tests/xml-cii-v045-unmarked-weights.test.py` (HAND cases, lengths and kg worked out by hand).
- PASS: source evidence on four models: no `CONFLICT`, element links as on main.
- PASS in Chromium: LAUNCHERTOPO, `enriched` and EF-05 enriched-3 (CII downloaded, same totals as above); EF-05 with the app's own weights gives the same CII as main; `p263` and `bundled-weight` scripts.
- FAIL in Chromium, on purpose: `four-real-masters`, on PR 524's findings 1, 3 and 4 only, as on main.
- Suites that touch this code, against main: same passes and same failures 75 files; the 13 that fail on both are x3 T12, x4 R1.5, x5a T6, `xml-cii-runtime-custody` (static and Python), `weighted-geometry`, `bm2-source-transfer-contract`, `native-substage-diagnostic` and 5 `v045/converters/scripts/test_*.py`).
- PASS in Chromium: `scripts/xml229-ef05-native-output-e2e.mjs` (EF-05 with masters and staged JSON).
- After merging main (PR 528), run again: PASS for the new tests, PR 528's `xml-cii-skipped-rigid-weights`, stage files and UXML route tests, and in Chromium EF-05 (same CII as the new main), EF-05 enriched-3, LAUNCHERTOPO, `p263`, `bundled-weight` and `xml229-ef05-native-output-e2e` (one run with four other programs at work timed out on a click; alone it passes).
- PASS: `xmlcii-ps4131-dynamic-step7-native` and `xml229-native-owner-blocker-evidence`, on this branch and on main. Run at the same moment they overwrite each other's file: the writer uses one fixed temp name (`<input>_final_enriched.xml`), as on main. Each needs its own TMPDIR.
- CI: `compare` (eng-calc-test-set) passes; every red job is also red on PR 527 or PR 528.
- NOT_RUN: opening a CII in CAESAR II. Mode B in a browser.

Two expectations in the PR 527 tests changed with the rules: "parts without the mark are written as before" moved to the new test file, and the LAUNCHERTOPO list now has the two flange-and-blind sums and is checked for doubles too.

## Found, not changed (needs the Owner)

- **Plain pipe between two flanges is rigid.** The writer makes the piece rigid when the flange before it is marked rigid. In EF-05, 12 pieces of 133 or 200 mm. The weight review asks for their weight; since PR 528 they are 0 kg when skipped there (before it they had 640.6 kg of weights matched by the pipe's length). Same on main.
- **`enriched` with weights matched in the app is refused** (9 weights, 518.7 kg), since PR 527; checked again with PR 528. At least 7 of them are app weights on zero-length closing nodes, next to a valve or flange that has its own weight. Without app-matched weights the file gives its CII.
- With weights matched in the app, a blind's element keeps the app's weight, not the source's (`enriched` element 259-260: 117.085 kg kept, the blind's own is 70 kg). Same as main; the Run log says so.
- FirstpassXML-type files, InputXML sources, and a branch ending on an unnumbered node: as listed in PR 527.

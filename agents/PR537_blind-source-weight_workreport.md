# PR 537: v0.45 CII, a blind flange's source weight goes before the app's match

- PR 537 (was WIP `blind-source-weight`), branch `claude/eager-dijkstra-c8bpbt`, base `main` fd48b64. Rule given by the Owner on 23 Dec 2026 ("Use source weight"; one small draft PR).
- Criticality: ENGINEERING_CRITICAL (changes CII rigid weights on the live Run page).
- Merge: Owner only, not given.
- Exact next action: the Owner decides on the merge.

## Rule

The CII element a blind flange (FBLI) lies in gets the weight the source gives the blind, not the weight the app matched to the node the element ends at. Kept as before: a weight a person typed or picked in the review (`overrides.rigidWeight`), and a weight the source itself gives that node.

Before, the app's match was kept (PR 529 listed it as "its own weight is kept"). In all four cases found, the node is the branch's own end connection, which has no weight in the source.

## Result, default settings with the shipped weight master

| File | CII element | Before | Now = blind's source weight |
|---|---|---|---|
| `enriched` | 259-260 | 117.085 kg | 70 kg |
| EF-05 enriched-3 | 6860-6880, 7230-7250, 7910-7930 | 14 kg each | 15.4 kg each |

`enriched` rigid total: 5827.768 -> 5780.683 kg, the total of its 67 weighted source components.

## Files

- `v045/tabs/xml-cii-2019-standalone/xml-cii-connection-weights.js`: `matchedBesideBlinds`, the app's own matches in branches with a weighted blind. `xml-cii-workflow-service.js`: hands them to the engine.
- `v045/converters/scripts/cii2019_weight_check.py`: such a match gives way to the blind's weight; the Run log says so.
- `tests/xml-cii-v045-connection-weights.test.mjs`: the `enriched` test now expects the source's 70 kg (it had the app's 117.085 kg as a noted exception); EF-05 enriched-3 and HAND cases added.
- `.backups/log.json`: backup tool.

## Checks

- PASS: 35 models with the weight master and 35 without, against main: only the four elements above change, one line each; 66 CIIs byte-identical; `golden-30` refused with the same message.
- PASS: expected weights read from the source files by code outside the app.
- PASS in Chromium: `enriched` gives the same bytes as outside the browser. EF-05 enriched-3 differs from the browser's CII of PR 529 only in the three blinds. No page errors.
- PASS: HAND cases: the blind before a branch end and before a flange start; a typed weight and a source weight on that node stay.
- PASS: the 46 suites that use the changed files, on this branch and on main, each with its own TMPDIR: 35 pass; the same 11 fail on main with the same errors (listed in the PR 533 report).
- NOT_RUN: opening a CII in CAESAR II; Mode B in a browser.

## Other open work

- PR 531 (draft, another agent; the refusal becomes a warning): COORDINATION_REQUIRED. Its head 16770c9 already conflicts with main in `xml-cii-workflow-service.js` (since PR 533); with this PR also in `cii2019_weight_check.py`. Whoever merges PR 531 has to keep both sides.
- PR 534 (draft, weight review rows): no shared code file; a trial merge with its head 40fc3c8 conflicts only in `.backups/log.json`. With both, its tests (11 and 11), `xml-cii-v045-weight-custody` (7) and this PR's (5) pass.

## Found, not changed

- EF-05: 12 pieces of plain pipe between two flanges are written as rigid (see PR 529). Needs an Owner rule.

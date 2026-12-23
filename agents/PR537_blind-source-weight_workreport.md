# PR 537: v0.45 CII, a blind flange's source weight goes before the app's match

- PR 537 (was WIP `blind-source-weight`), branch `claude/eager-dijkstra-c8bpbt`, base `main` 01c204f. Rule given by the Owner on 23 Dec 2026 ("Use source weight"; one small draft PR), and for the weight review the same day ("Stop asking there").
- Criticality: ENGINEERING_CRITICAL (changes CII rigid weights on the live Run page).
- Merge: Owner only, not given.
- Exact next action: the Owner decides on the merge.

## Rule

The CII element a blind flange (FBLI) lies in gets the weight the source gives the blind, not the weight the app matched to the node the element ends at. Kept as before: a weight a person typed or picked in the review (`overrides.rigidWeight`), and a weight the source itself gives that node.

Before, the app's match was kept (PR 529 listed it as "its own weight is kept"). In all four cases found, the node is the branch's own end connection, which has no weight in the source.

## The weight review does not ask (Owner: "Stop asking there")

An element that is only a blind flange with a source weight has no row. The conditions are the ones the CII engine uses, so an element without a row gets the blind's weight. If a weight was already typed or picked for it, the row stays listed, so that weight can still be seen.

On 63 model files exactly four rows go: `enriched` 260 (1 row -> 0) and EF-05 enriched-3 6880, 7250, 7930 (49 -> 46).

## Measured in Chromium, main 01c204f against this PR

Main changed twice while this PR was made. PR 534 added these four elements to the review. PR 531 then made the review optional and off by default, so an ordinary Run writes the app's match again.

| Run | `enriched` 259-260, main | this PR | EF-05 enriched-3, three blinds, main | this PR |
|---|---|---|---|---|
| Default (no review) | 117.085 kg | 70 kg | 14 kg each | 15.4 kg each |
| Review on, suggestion accepted | 29.292 kg (a wafer valve) | not asked, 70 kg | not run | not asked |
| Review on, rows skipped | 70 kg on main db7166f | not asked | 15.4 kg each on main db7166f | 15.4 kg each |

On a default Run these four elements are the only difference between the two CIIs, one line each. A weight accepted in the review is not kept in the browser's storage.

## Result, default settings with the shipped weight master

| File | CII element | Before | Now = blind's source weight |
|---|---|---|---|
| `enriched` | 259-260 | 117.085 kg | 70 kg |
| EF-05 enriched-3 | 6860-6880, 7230-7250, 7910-7930 | 14 kg each | 15.4 kg each |

`enriched` rigid total: 5827.768 -> 5780.683 kg, the total of its 67 weighted source components.

## Files

- `v045/tabs/xml-cii-2019-standalone/xml-cii-connection-weights.js`: `matchedBesideBlinds`, the app's own matches in branches with a weighted blind. `xml-cii-workflow-service.js`: hands them to the engine.
- `v045/converters/scripts/cii2019_weight_check.py`: such a match gives way to the blind's weight; the Run log says so.
- `v045/converters/xml-cii2019-core/run-weight-ends.js` (`blinds`) and `weight-match-model.js`: no row for such an element.
- `scripts/xml229-v045-weight-source.mjs`: the browser checks' own list, read from the source without app code, follows the same rule.
- `tests/xml-cii-run-weight-rows.test.mjs`: the four real elements and the independent list.
- `tests/xml-cii-v045-connection-weights.test.mjs`: the `enriched` test now expects the source's 70 kg (it had the app's 117.085 kg as a noted exception); EF-05 enriched-3 and HAND cases added.
- `.backups/log.json`: backup tool.

## Checks

- PASS: 35 models with the weight master and 35 without, against main: only the four elements above change, one line each; 68 CIIs byte-identical.
- PASS: expected weights read from the source files by code outside the app.
- PASS in Chromium: see above; no page errors.
- PASS: HAND cases: the blind before a branch end and before a flange start; a typed weight and a source weight on that node stay.
- PASS: the 58 suites that use the changed files, on this branch and on main 01c204f, each with its own TMPDIR: 47 pass; the same 11 fail on main with the same errors.
- NOT_RUN: opening a CII in CAESAR II; Mode B in a browser.

## Merges from main

- PR 531 (the refusal became a warning, the review is optional) conflicted in `cii2019_weight_check.py` and `xml-cii-workflow-service.js`. Both sides added lines at the same place; both are kept, and nothing of PR 531 is changed. Its span recovery only takes elements without a weight, so it does not touch an element that has the blind's weight.
- PR 534, 495, 536, 538 and 539: only `.backups/log.json` conflicted; both sides' entries are kept.

## Found, not changed

- EF-05: 12 pieces of plain pipe between two flanges are written as rigid (see PR 529). Needs an Owner rule.

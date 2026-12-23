# PR 526: live-site check on the v0.45 Run page

- PR 526, branch `claude/amazing-lovelace-3faxwa`, base `main` (aee051926 merged in). Owner asked for it on 22 Dec 2026 ("Update site check").
- Criticality: STANDARD. Test scripts only; no app code, workflow, master data or tolerance changes.
- State: draft. MERGE_AUTHORITY = OWNER_ONLY.

## Cause

Since `a3feec30` (12 Nov) `xml-cii-v055-seam.js` takes steps 6 to 10 of the tab from `v045/`. The check waited for `[data-action="xml229-output-participation"]`, which only the old Run page has.

## Change

- New `scripts/xml229-ef05-v045-run-route.mjs`: the Weight Match list, Run, both weight reviews, the download, and the comparison of the CII with the source XML. It reads the source with `xml229-v045-weight-source.mjs` (PR 524).
- `scripts/xml229-issue376-ui-click-e2e.mjs`: source XML alone, on the current Run page.
- `scripts/xml229-ef05-native-output-e2e.mjs`: the part after Preview uses the new route. Output file names are unchanged, because the workflows upload them.
- Wait limit for the conversion: 10 minutes (was 5). It took 186 s locally with masters and staged JSON.

## Validation

| Check | Status | Basis |
|---|---|---|
| Whole script, `legacy` and `bc4-json` line lists, local server | PASS | Chromium; three.js and xlsx 0.18.5 served from npm because their sites are blocked here. Run with the 5-minute limit |
| `tests/xml229-e2e-pages-relative-module.test.mjs` | PASS | 2 of 2 |
| Broken app: conversion error, no CII made, blanks accepted, invented weight | PASS | each caught (edited copy served to the browser only) |
| Broken CII: branch 7 removed, a line cut, typed weight lost, no RIGID section | PASS | each caught |
| Second weight popup removed | PASS | the check still passes, as intended |
| Live site | NOT_RUN | runs only after a merge and a Pages deploy |

Expected values come from the source XML or are typed by the check. The number of elements in the CII is recorded, not asserted.

## Dropped, no such screen on v0.45

1. Governed / XML-only choice, and Run held for a source with staged JSON (PR 524 keeps the held-Run check as a deliberate failure).
2. Readiness export and its route facts.
3. The 14 optional instrument suggestions and the limit on file inputs in Weight Match.
4. Full-source weight safety audit download.
5. "Apply all suggestions ≥80%" and its row-by-row comparison.
6. Four-master custody export.

`xml229-ef05-instrument-safety-e2e.mjs`, `xml229-ef05-apply80-e2e.mjs` and `xml229-ef05-owner-custody-e2e.mjs` (items 3 to 6) are kept, but nothing runs them now.

## App faults seen, not fixed here

1. With masters loaded, parts skipped as 0 kg still get a weight: 188 skipped and 1 typed, 209 of 211 CII rigids weighted. `mappedNodeWeights` (`v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity.js:92`) falls back to the automatic match and does not read `overrides.rigidWeightSkipped`. Recorded in `stages.conversion.rigids`, not asserted.
2. Run asks for the skipped weights again in a second popup (`xml-cii-adapted-run-workflow-atta-default.js`).

## EXACT_NEXT_ACTION

Read CI on the PR head; then the owner decides on the merge and on fault 1.

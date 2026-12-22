# PR 522: Preview browser tests cut off the field they check

- PR 522, branch `claude/eager-dijkstra-c8bpbt`, base `main` (4d9517b).
- Criticality: STANDARD. Test scripts only; no app code, expected value or tolerance changes.
- Exact next action: read CI, then owner review. Separately, the owner decides whether the Weight Match tests move to the v0.45 page.

## Cause

Four scripts kept only the first 35 matching fields of the first Preview row, then checked `dtxrWallEvidenceSource` in that copy. Three newer fields (`pipingClassSelectedSource`, `insThkSource`, `insTypeSource`) pushed it past the limit. Compared with the last green `actual-preview` log (2026-11-13), no shared field changed value.

## Change

The limit is removed, one line in each of:
`scripts/xml-cii-229-p3b3-authored-preview-browser.mjs`, `-p263-existing-workflow-`, `-bundled-weight-existing-workflow-`, `-four-real-masters-existing-workflow-browser.mjs`.

## Checks

- PASS: `node --check` on all four scripts.
- PASS: `p3b3` in local Chromium. Control: before the change it fails there as in CI.
- FAIL, expected: `p263` in local Chromium passes the `staged-json` check, then waits for `[data-p4-weight-root]`.
- NOT_RUN locally: the four-master script. The network here blocks the spreadsheet library it loads.
- NOT_RUN: CI, pending at the time of writing.

## Left out

- The old Weight Match panel. `xml-cii-v055-seam.js` takes steps 6 to 10 from the v0.45 copy, which has no `data-p4-weight-root`. Four jobs keep failing there. `ef05-real-native-e2e` and `browser-worker-scale` probably fail for the same reason.

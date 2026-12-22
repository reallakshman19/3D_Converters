# PR 519: browser CI jobs on Ubuntu 24.04

- PR 519, branch `claude/eager-dijkstra-c8bpbt`, base `main` (d4d26b8 merged in).
- Criticality: STANDARD. Only CI runner images change; no engineering code, data or tests.
- Owner approval: the owner approved 12 workflow files on 2026-12-22, then the other 54 the same day.
- Exact next action: owner decides on the merge.

## Problem

`ubuntu-latest` became Ubuntu 26.04. The pinned Playwright 1.52.0 has no Chromium for it, so browser jobs stopped at `npx playwright install`, before any test ran.

## Change

`runs-on: ubuntu-latest` became `ubuntu-24.04` for 14 jobs in 12 workflow files:
issue-776, issue-781-worker-weight, issue-836, issue-837, issue-841 (2 jobs), issue-859, issue-860, issue-892, issue-893, issue-894, issue-895 (2 jobs), issue-903.
Second step: the same one-line change for 55 jobs in the other 54 workflow files that install Playwright on `ubuntu-latest`. None is left.
Playwright version, triggers, steps and tests are unchanged.

## Effect at merge

`xml-cii-browser-semantic-core-timing.yml` runs on main when its own file changes, and commits its timing record straight to main. It already did this before (last: c8d139c). Merging this PR will trigger it once.

## Checks, first 12 files (CI at c04e548)

- PASS: 12 of the 13 browser jobs, all red before this change.
- FAIL: `browser-worker-scale`. Chromium installs and the speed test passes. Then `tests/browser/xml-cii-weight-rating-input-e2e.mjs:96` waits 20 s for `#mc-wm-refresh` (Weight Match page) and times out. The last sampled run of each day from 2026-12-15 to 12-22 stopped at the install error, so this was hidden. Root cause not found.
- FAIL, as before: `worker-line-list`, on the docs mirror check C05.6.2, before it reaches the browser.
- FAIL, not caused here: 12 other jobs; the same jobs are red on PR 511's last commit.
- NOT_RUN: eng-calc-test-set. Its path filter does not match this PR.
- NOT_RUN: the failing browser script locally. It needs `cdn.sheetjs.com`, which the session's network blocks.

## Checks, all 66 files

- PASS: every workflow file parses as YAML; the diff is 69 `runs-on` lines and nothing else in the workflows.
- PASS: `tests/vibration-production-freeze-browser-contract.test.mjs` (3/3), which reads one of the files.
- FAIL, as on PR 511: `c06-final`. It runs because this report was added, and stops at a comparison with an old base commit before the browser step.

## CI at 7b2f3d4, all 69 jobs

No job reports the install error any more.

- PASS: 32 jobs (12 of the first 14, 20 of the 55 added).
- FAIL in a browser test, 14 jobs. Chromium installs, then a test fails:
  - 5 on one assertion, `undefined` instead of `'staged-json'`: actual-preview, bundled-valve-authority, existing-stages-browser, four-master-integrity, authored-existing-stages.
  - 4 that failed at the same step on Ubuntu 24.04 in November, before this change: regex-bounded-evidence-scale, p1b-authored-original-browser, worker-preview-basis-hold, real-original-worker-chromium.
  - 2 vibration page audits (portability-audit, viewport-audit): the test page has no import map, so the browser cannot load `node:crypto`. The app's own `index.html` has one, and its Engineering Calculations tab opens without errors.
  - 3 others: browser-worker-scale, combined-chromium (stale regex check), ef05-real-native-e2e (button never appears).
- FAIL before the browser step, 20 jobs. The runner change cannot affect these:
  - 9 LFJ-226 jobs require one fixed old commit of main.
  - 6 LFJ-1147 jobs report `xml-cii-json-trace-fields.js` changed since their contract was written.
  - 5 others: worker-line-list, c06-final, fenced-rebuild, roadmap-ui, node-and-chromium (the same 187 tests as on PR 511).
- NOT_RUN: 2 jobs skipped because an earlier job failed (full-real-browser-bc4, original-browser-41-branch-native-output); 1 runs only after a Pages deployment (published-bc4-real-browser).

## Left out

- Fixing `browser-worker-scale`, the XML to CII failures and any test failure the install error was hiding.

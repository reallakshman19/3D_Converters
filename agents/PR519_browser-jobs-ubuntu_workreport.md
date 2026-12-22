# PR 519: browser CI jobs on Ubuntu 24.04

- PR 519, branch `claude/eager-dijkstra-c8bpbt`, base `main` (2ee6dd1 merged in).
- Criticality: STANDARD. Only CI runner images change; no engineering code, data or tests.
- Owner approval: the owner approved the change for 12 workflow files on 2026-12-22.
- Exact next action: owner review. Then ask whether to change the 54 remaining files.

## Problem

`ubuntu-latest` became Ubuntu 26.04. The pinned Playwright 1.52.0 has no Chromium for it, so browser jobs stopped at `npx playwright install`, before any test ran.

## Change

`runs-on: ubuntu-latest` became `ubuntu-24.04` for 14 jobs in 12 workflow files:
issue-776, issue-781-worker-weight, issue-836, issue-837, issue-841 (2 jobs), issue-859, issue-860, issue-892, issue-893, issue-894, issue-895 (2 jobs), issue-903.
Playwright version, triggers, steps and tests are unchanged.

## Checks (CI at c04e548)

- PASS: 12 of the 13 browser jobs, all red before this change.
- FAIL: `browser-worker-scale`. Chromium installs and the speed test passes. Then `tests/browser/xml-cii-weight-rating-input-e2e.mjs:96` waits 20 s for `#mc-wm-refresh` (Weight Match page) and times out. The last sampled run of each day from 2026-12-15 to 12-22 stopped at the install error, so this was hidden. Root cause not found.
- FAIL, as before: `worker-line-list`, on the docs mirror check C05.6.2, before it reaches the browser.
- FAIL, not caused here: 12 other jobs; the same jobs are red on PR 511's last commit.
- NOT_RUN: eng-calc-test-set. Its path filter does not match this PR.
- NOT_RUN: the failing browser script locally. It needs `cdn.sheetjs.com`, which the session's network blocks.

## Left out

- 54 more workflow files (55 jobs) install Playwright on `ubuntu-latest` and have the same problem.
- Fixing `browser-worker-scale` and the XML to CII failures.

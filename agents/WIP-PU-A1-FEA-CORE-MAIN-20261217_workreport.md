# PU-A1 — fea-core shadow parity check onto main (opt-in, seat comparison, 0.4.1 speed bundle)

## 0. Mission control
- PR470 draft, unmerged. Report kept under this WIP name because agents/PR470_workreport.md already holds an unrelated report. Branch feat/pu-a1-fea-core-main, from feat/pu-a1-fea-core-speed 027e63f (PR469 head), with origin/main aec1e39 merged in. Target: main. PRs 460, 461, 462 and 469 are not changed.
- Why: PR461 and PR462 merged into feat/pu-a1-fea-core-opt-in after PR460 had already landed on main, so the shadow check never reached main. Owner instruction (Dec 17 2026): "Open the PR to main", with PR469's speed bundle folded in.
- fea-core source: reallakshman19/Advanced_Analysis PR 251 (fea-core/speed-contact-beam-kernels), commit 03dfbddc6d47b4723c3e6da200f80add030e8e98, packages/fea-core 0.4.1. PR 251 sits on PRs 245–248, all unmerged; Advanced_Analysis main does not contain 157bf6f or 03dfbdd. The bundle is a vendored, hashed copy.
- Authority: R10 stays the result of record. The shadow runs only when the user ticks "Shadow parity check on fea-core". No R10 solver retired. No merge without the owner's Approved.

## 1. Content brought to main
- PR461: bundle builder (scripts/build-fea-core-bundle.mjs, scripts/fea-core-bundle/concat.mjs), pin, manifest, opt-in checkbox, parity panel, shadow comparison, Node parity replay.
- PR462: fea-core 0.4.0 coupled and progressive seat comparison; 31 parity cases.
- PR469: fea-core 0.4.1 speed bundle (contact and beam fast paths), same values.
- Bundles kept for replay: 0.3.0-157bf6f, 0.4.0-efbec85, 0.4.1-03dfbdd (pinned).

## 2. Merge with main
- No conflicts. Main's only R10 change since PR460 (fe59bdf, terminal biaxial history in the engineering screen) merged cleanly.
- parity-receipt.json: only app.r10WorkerSha256 changes; every per-case value is the same as on PR469.

## 3. Item register
- RISK-001 Three progressive seat cases are known FAIL (owner decision Dec 16): seat-progressive-opening-1deg, seat-progressive-small-opposed, seat-progressive-small-unequal. The receipt check fails if they start to pass or any other case stops passing.
- RISK-002 Pin is unmerged Advanced_Analysis PR 251 on 245–248.
- RISK-003 No CI job runs the new checks (no workflow edits).
- RISK-004 No browser run of the checkbox and panel.
- DEC-001 One PR from the speed branch rather than three, so main gets the tested end state in one review.

## 4. Validation (merged tree, Dec 17 2026)
| Check | Class | Result |
|---|---|---|
| `node scripts/build-fea-core-bundle.mjs --source <AA@03dfbdd> --check` | ORACLE | PASS |
| `node scripts/build-fea-core-bundle.mjs --check-inline` | ORACLE | PASS |
| `node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs --check` | ORACLE | PASS: 31 cases, 28 PASS, 3 known FAIL; falsifiers FAIL as expected, controls PASS |
| `python3 converters/engineering-calculations/common-fea/sync-pu-a1.py` | STATUS | PASS |
| `python3 converters/engineering-calculations/supports/pu-a1-external/bundle-external-benchmarks.py` | STATUS | PASS |
| All 10 `common-fea/*-verification.cjs` | STATUS | exit 0 |
| `node --check` on every inline page script | STATUS | PASS |
| Browser run with the shadow ticked | — | NOT_RUN |

## 5. Changed-file ledger (against main)
- M converters/engineering-calculations/supports/pu-a1-r10.html (generated FEA-CORE-PU-A1 block, checkbox, parity panel)
- A scripts/build-fea-core-bundle.mjs, scripts/fea-core-bundle/concat.mjs
- A converters/engineering-calculations/supports/fea-core/ (pin.json, 0.3.0-157bf6f, 0.4.0-efbec85, 0.4.1-03dfbdd)
- A converters/engineering-calculations/supports/pu-a1-fea-core/ (shadow-parity.js, parity-cases.json, parity-check.mjs, parity-receipt.json)
- A agents/PR461_workreport.md, agents/PR462_workreport.md, agents/WIP-PU-A1-FEA-CORE-SPEED-20261217_workreport.md, this report

## 6. Next five tasks
1. Owner review and merge of this PR.
2. Merge or close the fea-core chain in Advanced_Analysis (245–251), then repin to the merged commit.
3. Browser run of the checkbox on desktop and mobile.
4. Owner decision on a CI job for `--check-inline` and `parity-check.mjs --check`.
5. Owner decision on retiring R10 solver blocks once the three known seat failures are settled.

EXACT_NEXT_ACTION: node converters/engineering-calculations/supports/pu-a1-fea-core/parity-check.mjs --check

# PR 523: correct ten out-of-date HP Piping Class test files

- Branch: `claude/amazing-lovelace-3faxwa`, base `main@4d9517be`
- Classification: test-only, on ENGINEERING_CRITICAL behaviour. No app code, workflow, calculation, tolerance or authority flag changes.
- State: draft, waiting for CI and the owner's yes to merge. MERGE_AUTHORITY = OWNER_ONLY.
- Overlap: the newest open PRs (517, 518, 495) touch no `hp-` file. SAFE.

## Causes and corrections (`tests/hp-piping-class-*.test.mjs`)

| File | Cause | Correction |
|---|---|---|
| intake-package-failclosed | One test altered a header list shared with the next five | Each package gets its own copy; expected codes unchanged |
| legacy-kd3-hard-block | Stand-in page had no `children` list | Added; also checks that the KD3 blocker is listed |
| review-package-verifier | Built v2 packages in an earlier format | Uses the v2 modules the app uses; all tamper cases kept |
| review-package-verifier-ui | Old wording and field names | Current wording |
| engineering-review-disposition-ui | Expected the superseded add-on | Expects the v2 add-on, its order, and that the old one is not loaded |
| intake-package-ui | Old button label and badge code | Current label; editing must clear the badge |
| master-ownership | Expected a hard custody block | Expects advisories (PR 673, owner-authorised) and the authority block |
| native-editors, real-workbench | Old route, version tag and labels | Follow the import chain to the workbench; no pinned version tag |
| native-shell | Old placeholder text; project creation moved to the controller | Current owner and text |

## Expectations that changed

- Altered v2 summary: code `HP_REVIEW_PACKAGE_CONTENT_BINDING_FAILED` plus message "summary mismatch", instead of `HP_REVIEW_PACKAGE_SUMMARY_MISMATCH`. Still refused. The v1 path still returns the old code and is tested in `review-package-verifier-v2`.
- Custody gaps are advisory. `hp-piping-class-master-controller.test.mjs` runs that behaviour.

## Validation

| Check | Status | Basis |
|---|---|---|
| All `hp-*` and `b313-chapter-ix*` tests | PASS 496/496 (469/496 before) | run locally |
| Five steps of `hp-piping-class-real-workbench.yml` | PASS | run locally |
| 16 deliberate breaks of the app, at least one per file | PASS, each caught | scratch copies, one change each |
| Applied badge clears after an edit | PASS | local Chromium |
| `validate-hp-piping-class-intake-roundtrip-browser.mjs` | NOT_RUN | needs unpkg.com, blocked here; no workflow step runs it |
| Hosted CI | NOT_RUN when written | see the PR |

## Limits

Eight of the files mostly match source text, as before, so a reworded label can break them again. `tabs/hp-piping-class-tab.js` and the old disposition enhancer are still tested although the app no longer loads them; removing them is the owner's call.

## EXACT_NEXT_ACTION

Compare CI on the PR head with main, then ask the owner whether to merge.

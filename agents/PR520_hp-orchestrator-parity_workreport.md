# PR 520: stale fatigue ID in the HP orchestrator parity test

- Branch: `claude/amazing-lovelace-3faxwa`, base `main@d4d26b86c`
- Classification: test-only. No production code, engineering number, tolerance or authority flag changes.
- State: draft, waiting for CI and the owner's yes to merge. MERGE_AUTHORITY = OWNER_ONLY.

## Finding

`tests/hp-piping-class-orchestrator-parity.test.mjs` line 163 expected `PIPE.B313.CH9.FATIGUE_USER_CALCULATED` in the orchestrator source. The orchestrator uses `PIPE.B313.CH9.FATIGUE_USER_REVIEW`, the owner-authorised route recorded in `agents/PR673_workreport.md`. Three other test files already expect the review ID.

## Changed files

- `tests/hp-piping-class-orchestrator-parity.test.mjs`: one line, the expected ID.
- `.backups/log.json`: backup entry.
- This report.

## Validation

| Check | Status | Basis |
|---|---|---|
| Parity test before | FAIL 4/5 | run on main `d4d26b86` |
| Parity test after | PASS 5/5 | run locally |
| Old ID put back in the orchestrator | FAIL as expected | temporary edit, reverted |
| `verify-hp-piping-class-i1-i3.mjs` | PASS 15/15 | run locally |
| Hosted CI | NOT_RUN when written | see the PR |
| Browser | NOT_RUN | no app code changes |

## Left alone (also failing on main)

`hp-piping-class-` test files: engineering-review-disposition-ui, intake-package-failclosed, intake-package-ui, legacy-kd3-hard-block, master-ownership, native-editors, native-shell, real-workbench, review-package-verifier, review-package-verifier-ui. Causes not investigated.

## EXACT_NEXT_ACTION

Check `eng-calc-test-set` and `verify-i1-i3` on the PR head, then ask the owner whether to merge.

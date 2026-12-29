# Work report: CL-A1 false pipe size source warning (PR 587)

## Assignment
Owner, 29 Dec 2026: "ok merge", answering whether to open and merge this fix. Base: main eaf654e9 (PR 586 merged).

## What changes
- `source-authority.mjs` and its `docs/` mirror: a pipe size from a published standard with a public page no longer
  gets "OD schedule provenance incomplete." It needed a file SHA-256, which a published standard does not have.
- `tests/cl-a1-public-catalogue.test.mjs`: one test for all 50 built-in sizes and for the cases that must still warn.

No calculated value, saved-case format or calculation status changes.

## Validation
| Check | Result |
|---|---|
| New test on this branch / with the fix removed | PASS / FAIL, as intended |
| CL-A1 test files, 39 | 33 PASS; 6 (r04c to r09) need a source file kept outside the repository, same on main |
| Page run in a simulated browser, NPS 12, blank and typed | PASS, 0 errors, same results as before |
| Live page after merge | NOT RUN at the time of writing |

## Risk and open points
- Lowest risk: display of one warning. A source that only claims to be a standard, with no https page, still warns.
- `c06-final` is red on every PR that adds a work report.

## EXACT_NEXT_ACTION
After the merge, open the live CL-A1 page at a built-in pipe size and confirm the warning is gone and results match.

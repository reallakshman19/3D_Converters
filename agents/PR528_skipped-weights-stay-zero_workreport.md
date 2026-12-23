# PR 528: parts skipped in the weight review stay 0 kg in the CII

- PR 528, branch `claude/amazing-lovelace-3faxwa`, base `main` (27dffc48, with PR 527, merged in). Owner asked for it on 23 Dec 2026 ("Fix skipped weights").
- Criticality: ENGINEERING_CRITICAL (rigid weights of the live Run page).
- State: draft. MERGE_AUTHORITY = OWNER_ONLY.

## Cause

"Skip blank" saves `config.overrides.rigidWeightSkipped[key]`. No code read it, and `parseXmlCiiEnrichmentConfig` dropped it. The automatic weight match then wrote a weight wherever the node had none.

## Change

- New `v045/converters/xml-cii2019-core/rigid-weight-skip.js`: the skipped parts, read from the source XML the review was made on. A part is followed by branch, reference and end (without a reference: place and type), not by node number, because step 10 renumbers nodes. Both ends of a skipped part stay at 0 kg.
- `xml-cii-standalone-run-parity.js` and `enrichment-core.js`: no automatic or staged-JSON weight on a skipped part.
- New `xml-cii-uxml-skipped-weights.js`, used in `xml-cii-uxml-route.js`: the result of the vendored stage is corrected (every sub-stage XML, the Run record's list of value sources, a Run log line). `vendor/uxml-v2` is pinned and not edited.
- `config.js`: the parser keeps the skip records when there are any.
- `xml-cii-uxml-stage-files.js`: a skip is a weight choice, not a Preview edit.
- `scripts/xml229-ef05-v045-run-route.mjs`, `xml229-ef05-native-output-e2e.mjs`: the count that was only recorded is now an assertion.

Invariants: a typed weight wins over a skip; a weight the source states is never removed; without a skip nothing changes.

## Validation

| Check | Status | Basis |
|---|---|---|
| `tests/xml-cii-skipped-rigid-weights.test.mjs` | PASS | 11 of 11, both routes. On the code before the fix 7 of the first 10 fail |
| Full EF-05, no skips: XML to the CII engine against main | PASS | byte-identical, both routes |
| Full EF-05, all 189 asked parts skipped | PASS | weighted nodes 265 to 49 (UXML route), 411 to 99 (today's route); none belongs to a skipped part |
| Whole site-check script, `legacy` line list | PASS | Chromium, local server, merged code. CII: 50 of 211 rigids weighted (209 before) |
| Whole site-check script, `bc4-json` line list | PASS | same as above, same counts |
| New assertion on the CII from before the fix, and on one with a single wrong skipped weight | PASS | both refused |
| `xml-cii*`, `x3`, `x4`, `x5a` test files | same as main | 60 of 323 files fail, the same 60 on main with the same counts |
| PR 527's `xml-cii-v045-weight-custody.test.mjs` | PASS | 7 of 7; a skipped part is not taken for a lost weight |
| Opening the CII in CAESAR II | NOT_RUN | not available here |
| Mode B (several staged JSON files) in a browser | NOT_RUN | it uses today's route, tested in Node with one source only |
| Live site | NOT_RUN | runs only after a merge and a Pages deploy |

Oracle: rules, not calculated weights (skipped = 0, typed = as typed, everything else = the run without skips). The site check reads the CII file itself.

The site check covers 128 skipped parts one by one, by branch and node number. The app renumbers the others, so for them it only checks that no more rigids are weighted than the source has parts nobody was asked about (49 against 60).

## Not covered (needs the Owner)

- 49 CII rigids still get an automatic weight without being asked about: 25 valves and 14 instruments with unnumbered nodes, for which the review finds no length, and 10 others (4 at tees, 3 at branch ends, 3 valve starts).
- The weight review appears twice in one Run.
- XML_Compare_Utilities, the source of `vendor/uxml-v2`, has the same gap.

EXACT_NEXT_ACTION: the Owner decides on the merge. After a merge, read the published-site check and confirm `weightedNotAskedAbout` and `skippedCheckedByNumber` in its record.

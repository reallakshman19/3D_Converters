# PR 534: the weight review asks about every part the Run weighs, and only those

- PR 534, branch `claude/amazing-lovelace-3faxwa`, base `main` (42e74026, with PRs 529, 530 and 533, merged in). Owner asked for it on 23 Dec 2026 ("List the 49 parts").
- Criticality: ENGINEERING_CRITICAL (rigid weights of the live Run page).
- State: draft. MERGE_AUTHORITY = OWNER_ONLY.

## Cause

The review listed ends the source numbers itself (`Endpoint` 2, no `ConnectionType`). The Run gives a number and the Rigid mark to every unnumbered FLAN, VALV, RIGID and INST end with a length, and leaves out elements of 6 mm or less. So the two lists differed both ways: unnumbered valves and instruments, closed ends, tee starts and pipe pieces in front of a valve were weighed unseen; 3 mm gaskets were asked about although the CII never gets them. The gasket after an unnumbered valve was shown with the valve's length.

## Change

- New `v045/converters/xml-cii2019-core/run-weight-ends.js`: from one branch's source nodes, the ends to add to the review and the ends of pieces the CII does not get.
- `weight-match-model.js`: new `collectXmlCiiRunWeightRows`, used by the review before a Run, its second pass and step 6. The two older collectors are unchanged for their other users.
- `rigid-weight-skip.js`: an answer at a part's far end counts for the whole part. A typed weight keeps the automatic one off ends without a row of their own; a skipped start covers only itself; pieces the CII does not get take no weight, also not one typed earlier when they had a row.
- `enrichment-core.js`: today's route does not write such an old typed weight either.
- The review screens name the two unusual kinds of row. Run log line reworded.
- `scripts/xml229-v045-weight-source.mjs`: new `partsWithoutWeight`, the list worked out from the source file without app code. The browser checks now require exactly that list in step 6 (before: any part without a source weight). CI found this: `existing-stages-browser` still had the old idea of the list on the first two pushes.
- `scripts/xml229-ef05-v045-run-route.mjs`: no weighted CII rigid may be unasked (before: up to 60).

Invariants: without an answer nothing changes; a source weight is never removed; the vendored stage is not edited; no weight, tolerance or default is new.

## Validation

| Check | Status | Basis |
|---|---|---|
| `tests/xml-cii-run-weight-rows.test.mjs` | PASS | 11 of 11; two of them read the CII made by the real writer |
| `tests/xml-cii-skipped-rigid-weights.test.mjs` | PASS | 11 of 11, rows taken from the new list |
| 18 benchmark XMLs, default route, every row typed | PASS | each answer in the CII exactly once; other weights only where the source states them |
| the same, every row skipped | PASS | no rigid weighted except by the source |
| the rule against the Run's own XML, same files | PASS | every end the Run weighs has a row, no row without an element |
| `Benchmarks/enriched` with PR 533 merged in: no answers, typed, skipped | PASS | CII made in all three; the one asked part gets the match, the typed weight, or the blind's own 70 kg from the source |
| EF-05 on today's route, typed and skipped | PASS | CII made; main refuses it in both cases |
| no answers: node lists against main (EF-05, WSW-2, test header, both routes) | PASS | identical |
| PR 527 and PR 529 tests on the merged code | PASS | 7 of 7, and both Python files |
| 401 related test files | same as main | the same 70 files fail as before; `xml229-native-owner-blocker-evidence` hits its time limit here, as before |
| The three existing-workflow browser scripts, local | PASS, PASS, FAIL | the `four-real-masters` script lists the right 199 parts and then fails on the three open v0.45 Run findings, as on PR 528 |
| Whole site-check script, `legacy` and `bc4-json` line lists, Chromium, local server | PASS | both: 199 asked, 1 of 211 rigids weighted, the typed one (50 on main) |
| Opening the CII in CAESAR II | NOT_RUN | not available here |
| Mode B (several staged JSON files) in a browser | NOT_RUN | |
| Live site | NOT_RUN | runs only after a merge and a Pages deploy |

Oracle: rules, not calculated weights (typed = as typed, skipped = 0, nothing unasked). The CII file itself is read.

## Not covered (needs the Owner)

- EF-05 has 4 tee starts with an automatic 469 to 557.5 kg on 1.0 to 1.3 m of pipe. They are asked about now. Whether the source means that piece to be rigid is not decided here.
- Short-piece setting above 6 mm: parts between 6 mm and the setting have a row but are not in the CII; a weight typed there makes the Run refuse the CII.
- The weight review appears twice in one Run; the second pass can list a few OLET or TEE rows more.
- XML_Compare_Utilities, the source of `vendor/uxml-v2`, has the same gaps.

EXACT_NEXT_ACTION: the Owner decides on the merge. After a merge, read the published-site check: `weightedNotAskedAbout` 0, 199 asked.

# Work report: PR __N__, R2 rebuild the external-pressure validation records

Assignment: the owner said "Rebuild the records" on 23 Dec 2026. Records only. MERGE_AUTHORITY = OWNER_ONLY.
Branch `claude/amazing-lovelace-3faxwa`, base main `298c3f6b9`.

## Cause
The UG-28 drawing was fixed on 22 Dec 2026 (`de2eeb729`, labels no longer overlap, pressure to four digits), but the 57 record
PDFs of PIPE.EXTERNAL_PRESSURE.CHECK still held the old drawing (tested revision `92ec149`). The "committed records" test failed
on main at the first of them and never reached the later calculations.

## Change
`node scripts/build-validation-records.mjs --revision 298c3f6b9b7dfc1cee7706304d0a1f0395e68a0e --only PIPE.EXTERNAL_PRESSURE.CHECK`.
57 PDFs, 57 project files and index.json. No code, test, expected value or tolerance changed.

## Results
| Check | Result |
| --- | --- |
| External-pressure cases | PASS 57/57 |
| tests/engineering-validation-records.test.mjs | PASS 13/13 (12/13 on main) |
| Text of all 57 PDFs, old against new | only drawing labels and the revision differ; every compared value is the same |
| 58 JSON files, old against new | only the revision differs |
| Drawing viewed, old against new (WB_NPS2_K) | PASS, labels no longer overlap |
| Full test set | NOT_RUN locally; left to the eng-calc-test-set workflow |

EXACT_NEXT_ACTION: owner reviews and decides on the merge.

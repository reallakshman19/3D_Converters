# Work report: stale cache-key pins in three tests (old failures on main)

Assignment: owner, 23 Dec 2026, "You take the failures". One cause: tests pin ?v= cache keys that later releases re-versioned.

## Cause (first failing commit, by bisect)
- tests/app-tab-lifecycle-cache-chain.test.mjs: #780 (2b6c38f4, 29 Sep) re-versioned the start-up edges; later releases did again.
- tests/vibration-sbc-full-workspace-cache-chain.test.mjs: #699 (7aabe404, 21 Aug) re-versioned engineering-calculations-tab -> vibration-integrity-tab; the start-up edges moved on since.
- tests/vibration-sbc-type3-runtime-cache-chain.test.mjs: #646 (b17548c2, 19 Aug), #684 (db5f9e25, 20 Aug), #699. The runtime scenario guard changed three Type-3 modules and gave their edges its own key; PR 489 moved the shell's SBC imports into vibration-integrity-user-data-sbc-actions.js.

No app file changed. Every edge in these tests is still versioned and its docs mirror matches (the lifecycle test checks this).

## Fix
- Each pinned key is now the key on that edge today; all are later than the release each test was written for, so the code they guard is fetched fresh.
- The three Type-3 edges re-versioned by the scenario guard moved from the "unchanged PF-005" list to a new test that pins the scenario-guard keys.
- The shell's SBC edges are read from the shell and its SBC actions module together, as the sibling test already does since PR 489.

## Note, not changed
The shell imports vibration-integrity-user-data-sbc-actions.js without a ?v= key (since PR 489, 20 Dec). That one edge is not cache-busted. Left as is: adding a key changes app code and its docs mirror, outside this test-only fix.

## Results
- The three tests: PASS 8 of 8 (5 tests failed before).

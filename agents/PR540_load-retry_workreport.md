# Load retry: app files the server does not deliver are asked for again

- PR 540, branch `claude/amazing-lovelace-3faxwa`, base `main` (998983ff). Owner asked for it on 23 Dec 2026 ("Build the load retry").
- Criticality: STANDARD. How app files are fetched; no calculation, unit, export, topology or saved data is touched.
- State: draft. MERGE_AUTHORITY = OWNER_ONLY.

## Cause

On 23 Dec 2026, 2 of 4 test openings of the live site had one file answered with 503. The app loads several hundred small files; if one is missing, the app or the tab does not open, and nothing asks for the file again. Why the server answered 503 is not known (500 later downloads all worked). GitHub Pages sends no cache lifetime with an error answer, so a second request goes back to the server.

Two faults next to it: the loading screen stayed on top of the start error, and when a file of 3D Model Converters was missing the app showed the older version of that page without saying so.

## Change

- New `core/load-retry.js`: repeats a load after 0.5, 1.5 and 4 s, only when a file did not arrive. An error in the code itself is passed on at once.
- Used for the start (`main-rhbg-fitguard.js`), every tab (`core/app.js`, `core/engineering-tabs-extension.js`) and the parts 3D Model Converters loads for itself (`tabs/model-converters-tab.js`).
- `index.html`: if the first file (or the helper) does not arrive, the page is loaded once more, then says so.
- The loading screen no longer covers a start error. After the last try the message says to reload the page.
- The changed files keep their `?v=` keys: browsers check them again after 10 minutes, and old and new files work together.
- `docs/` copies are identical.

## Validation

| Check | Status | Basis |
|---|---|---|
| `tests/load-retry.test.mjs` | PASS | 6 of 6 |
| Real app in Chromium 159, local server that answers chosen files with 503, 15 cases | PASS | one or two failures: app and tab open; always failing: readable message. On `main` a single failure stops the app or the tab |
| 42 test files that read the changed files | same as main | the same 20 files fail with the same messages |
| Chrome and Edge ask only for the missing file again | PASS | request counts in Chromium |
| Firefox, Safari | NOT_RUN | not available here. A browser that remembers the failure ends with the reload message |
| Live site | NOT_RUN | runs only after a merge and a Pages deploy |

## Not covered

- Files loaded later, inside a tab: during a Run, in a worker, Python files, stylesheets, and libraries from other sites. A failed Run can be pressed again.
- If a file of 3D Model Converters still has not arrived after four tries, the older version of that page is shown without a note, as before.

EXACT_NEXT_ACTION: the Owner decides on the merge. After a merge, open the live site once and check that every tab opens.

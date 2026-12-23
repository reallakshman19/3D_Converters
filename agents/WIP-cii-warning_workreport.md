# WIP-cii-warning | ENGINEERING_CRITICAL | codex/cii-warning-download
Base main 3490b28. Owner requests downloadable CII with warnings for incomplete XML, weight and process data. No merge authorization.
Live steps 6–10 route via xml-cii-v055-seam to v045. PR527 deliberately stopped for lost weights. Concurrent flange work may overlap.
Decision: retain calculations and mismatch evidence, warn at export, omit ambiguous start-only mass rather than load an unrelated element. A UI-only change cannot recover absent bytes. Keep committed TopoFix and restraint checks.
Risk: incomplete loads. Falsifier: FirstpassXML must give CII and identify all 31 discrepancies. No engineering acceptance inferred.
Status: investigating. Changes: report only. Checks, review and browser validation NOT_RUN.
EXACT_NEXT_ACTION: node --test tests/xml-cii-v045-weight-custody.test.mjs

## Status and handover — 23 December 2026
Local implementation complete on codex/cii-warning-download. No GitHub publication, merge, release or Pages change. Automatic approval review rejected publication of the initial report. Master Index not edited.
The v045 writer now names lost and ambiguous masses. An unowned mass is omitted. An unresolved start-only mass is removed from the preceding element, preserving other known additions. Missing rigid weights retain the existing zero representation. Existing flange rules and explicit app overrides remain. XML layout recovery covers leading whitespace before declarations and casing of known PSI116 tags. Source case 1 process gaps and discrepancies in optional process, rating or weight fields are warnings. The original failed comparisons remain in diagnostics. Malformed XML, missing structural owners and restraint failures do not qualify. No TopoFix policy or solver settings changed.
UI exposes optional review before Run and warnings alongside artifacts and batch rows. The local Chromium replay mounts the production Run panel and smart events with the repository's Pyodide runtime. It does not test the full upload wizard, production Pages, batch ZIP or CAESAR II import.
Five critical challenges passed: FirstpassXML (31 weights, 1469.8 kg flagged), known tag casing, absent weights, zero weights, absent pressure and temperature groups. General checks passed for declaration whitespace and broken XML. Both CII buttons saved byte-identical files for all six valid inputs. ExpectedXML and LAUNCHERTOPO preserve the 17 and 51 reference weights. The Python writer suite verifies 18 kg is omitted from the preceding span while the independently owned 166 kg remains. Do not rely on incomplete load cases for analysis.
Evidence in delivery archive: browser.log, python.log, tests.log, changed-files.txt. Git diff against 3490b2873bc4f06fa5b13598c617425c6cbff32f is the file ledger. Scope covers v045 workflow, parity evidence and routing, UI review and download warnings, Python parser and custody, engine diagnostics, tests and this report.
EXACT_NEXT_ACTION: node --test tests/xml-cii-uxml-route*.mjs tests/xml-cii-uxml-run-record.test.mjs tests/xml-cii-v045-weight-custody.test.mjs
Then python tests/xml-cii-v045-weight-custody.test.py and CHROMIUM_PATH=/path/to/chromium python tests/xml-cii-v045-download-browser.py with Python Playwright installed.

Next work proposed (100 min total)
1. Compare the concurrent flange branch against this change on 3 models (20 min). Resolve shared ownership rules before publication because an isolated UI change cannot restore missing bytes.
2. Exercise full source intake on 5 exports (25 min).
3. Compare 2 separate models and 1 combined export (20 min).
4. Reopen 3 CII files in CAESAR II and compare element counts and masses (25 min).
5. After release approval, replay both downloads on Pages (10 min).

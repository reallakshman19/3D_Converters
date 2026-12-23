# PR 531 | Standalone XML → CII 2019 | Proceed with warnings

[Draft PR](https://github.com/reallakshman19/3D_Converters/pull/531) · codex/cii-warning-download · base e8d7338 after #529 and #530 · ENGINEERING_CRITICAL
Owner requested GitHub publication and an unmerged draft. No rollout. The existing PR531_workreport.md belongs to a different Chapter IX project and is preserved.

## Status
Implemented for the active v0.45 Run workflow. The primary change is in the engine and enrichment checks because a disabled button cannot restore missing CII bytes. Weight review is opt-in. The user can cancel a requested review. Omitted mass, zero or missing weights, process gaps, optional enrichment discrepancies, tag normalization and failed restraint audits are reported beside downloads. Detailed diagnostics remain available. The original upload is unchanged. Known PSI116 casing and declaration whitespace are recoverable. Unparseable XML, missing structural owners and invalid geometry remain errors. No solver, restraint design, topology or TopoFix defaults changed.

## Reproduction and evidence
- Live Pages on 23 Dec 2026 returned HTTP 200. FirstpassXML failed with CII_WEIGHT_NOT_WRITTEN for 31 entries totalling 1,469.8 kg. Both live LAUNCHERTOPO buttons produced the same 459,175 bytes as the candidate. No candidate deployment.
- Full local Chromium upload through Run and both downloads for five repository models. FirstpassXML produced 375,841 bytes, 141 elements, 22 rigid records and 0 kg in those records. The 31 unassigned contributions are omitted and named. This is an incomplete model. Restraint audit 49/50. ExpectedXML produced 89 elements. Three.js CDN requests failed in the local harness. No 3D viewer claim.
- Three independent CII reparses after reconciling #529. EF-05 enriched-3 has 605 elements and 2,508.650 rigid kg, enriched 198 and 5,780.683 kg, LAUNCHERTOPO 172 and 1,541.932 kg. All agree with #529. No out-of-range auxiliary pointers. Native CAESAR II import NOT_RUN because the application is unavailable.
- Mode A SYS-6-S8810010-01 and SYS-6-S8810011-01 gave 39 and 44 elements. Mode B has 83 with matching displacement vectors and disjoint node sets. Generated helper 10000 remains 10000 on two edges. The audit parser now reads six-digit endpoints ending in a decimal point. It verifies 74/78 records instead of 0/78. Individual results are 25/27 and 49/51. Investigate remaining missing restraint slots before analysis. The reader change does not edit the exported bytes.
- Five critical challenges passed in the Run-panel test (FirstpassXML, tag casing, absent weights, zero weights, absent process groups). General checks passed for leading whitespace and truncated XML. Six conversions produced 12 byte-identical downloads against the in-memory output. The truncated case offered no CII. Opt-in review cancellation offered no file.
- Tests run with Node 24 and Python 3.12. Both Python suites passed. The focused route, run record and weight suites passed 33/33 before adding a six-digit endpoint regression. Weight suite rerun 9/9 including that regression. Parser, line-number and native trace suites 23/23. Total distinct targeted Node tests 57.
- GitHub Actions on e845c7a reported 20 successful and 10 failed runs in the connector's 30-run response. Seven representative failing test files reproduced with matching failure lists on clean e8d7338 and the candidate (mirror, cache, Preview, engineering API). Two workflows restrict scope to old evidence-only work. CI remains unresolved. No workflow rules altered. No independent sign-off.
- Ledger covers v045 converter and workflow, mirrored CII audit reader, browser review helpers, tests and agents records. See PR Files changed for exact diff. No external Master Index edit.

## Recovery
Highest risk is using incomplete loads or unverified restraints in stress analysis. A valid download alone cannot establish model fidelity.
EXACT_NEXT_ACTION: node --test tests/xml-cii-v045-weight-custody.test.mjs
Then replay python tests/xml-cii-v045-unmarked-weights.test.py and CHROMIUM_PATH=/path/to/chromium python tests/xml-cii-v045-download-browser.py from the repository root with Playwright.
Next priorities are to trace four combined restraint differences (30 min), reconcile FirstpassXML mass ownership without guesses (25 min), check three files in CAESAR II (20 min), classify remaining CI failures (15 min) and repeat two Pages downloads after release authorization (10 min). Trace slots before adjusting assignments because source and CII identities must first agree.

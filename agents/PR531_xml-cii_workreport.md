# PR 531 | Standalone XML → CII 2019 | Proceed with warnings

[Draft PR](https://github.com/reallakshman19/3D_Converters/pull/531) · codex/cii-warning-download · base e8d7338 after #529 and #530 · ENGINEERING_CRITICAL
Owner requested GitHub publication and an unmerged draft. No rollout. The existing PR531_workreport.md belongs to a different Chapter IX project and is preserved.

## Status
Implemented for the active v0.45 Run workflow. The primary change is in the engine and enrichment checks because a disabled button cannot restore missing CII bytes. Weight review is opt-in. The user can cancel a requested review. Omitted mass, zero or missing weights, process gaps, optional enrichment discrepancies, tag normalization and failed restraint audits are reported beside downloads. Detailed diagnostics remain available. The original upload is unchanged. Known PSI116 casing and declaration whitespace are recoverable. Unparseable XML, missing structural owners and invalid geometry remain errors. No solver, restraint design, topology or TopoFix defaults changed.

## Initial reproduction and evidence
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

## 23 December 2026 follow-up | development validation only

**Status** — unmerged draft. Optional checklist steps show as optional. A failed staged JSON replacement can proceed from XML alone with a visible warning. Pending imports are distinct from failed imports. Malformed optional support config is skipped for that run, preserving the editor and warning about loaded masters and overrides. No topology, solver or weight defaults were changed.

1. **Restraints** — the PSI116 audit previously expected legacy code 19 for bidirectional Y. Nodes 290, 620, 100520 and 100680 use code 3. Field agreement is 27/27 and 51/51 individually and 78/78 combined. All three downloads were byte-identical before and after the reader change. Four combined provenance gaps remain. Equivalent replacement requires a unique matching added slot and physical owner. FirstpassXML separately recorded 49/50 (owner absent at 1350), or 52/57 with staged JSON (also duplicate slots at 2240 and 2350).
2. **Weights** — Download omitted weights (JSON) ties all 31 references to original nodes. With Sjson.json, four exact outgoing spans at 180, 590, 1700 and 2010 total 155.8 kg. Ten end positions differ, ten lack an outgoing element at that occurrence, and seven have type conflicts. All 1,469.8 kg remain omitted. A span match alone cannot establish rigidity or attachment. No mass was guessed. Failed replacement and XML-only downloads match SHA-256 75af166857bd3b0adaf821177cdf3288719acb0297570e1c85fb13c6a2229982. Valid staged input produced different bytes.
3. **Native imports** — 0/3 run. The Linux workspace lacks CAESAR II. Repeated Chromium exports and independent reparsing of the three reference models above found 975 elements and 312 rigid records with zero out-of-range pointers. Native import and engineering acceptance remain open.
4. **CI** — ebf30b6 had 28 successes and 24 failures across 52 runs. Of the failures, 3 require evidence-only scope, 5 require direct main, 9 concern mirrors or cache contracts, and 7 concern Python dependency, rating timeout, B31.3 Preview, stale regex refusal, index marker, Worker UI and Run expectations. Only seven representative failing test files were compared with clean main. Updated the Run witness to verify the omission ledger against source masses and require XML-only recovery from an invalid replacement. No workflow disabled.
5. **Pages** — after retrying interrupted module loads both existing LAUNCHERTOPO buttons gave the same 459,175 bytes as local. The deployed FirstpassXML workflow still declined export. No rollout performed.

**Regression evidence** — 59/59 focused Node tests, both Python writer suites and 16/16 Chromium Run-panel downloads. Challenges covered missing, zero and start-only mass, absent process fields, malformed config, failed JSON, casing, leading whitespace and truncated XML. Only the truncated XML yielded no file in this set. Independent review declined by owner. No Master Index edit.

**Tab integration** — a delayed Model Converters import failure could replace the active XML tab with an error screen. The diagnostic and fallback now check the active tab before writing to the shared container. The change is mirrored in docs. This protects access to Run when unrelated dependencies fail.

**Four-master Chromium replay** — passed with no open Run findings using the original line list XLSX, piping-class JSON, material TXT and embedded weight master. Checked invalid JSON replacement and EF-05 weight save, undo and retention. The local harness used the installed Chromium executable and network proxy for SheetJS. Four additional static tests for lifecycle and historical CII dropdown versions failed with identical version assertions on clean main and the draft.

## Next work

Prioritize source ownership over proximity assignment because component aliases and shared endpoints can double count mass. First verify four exact spans against rigid and gasket ownership (30 min), classify ten endpoint offsets (20 min), trace ten absent spans and seven type conflicts (20 min), resolve three FirstpassXML restraint locations (15 min), then run three native imports if available and reconcile outstanding CI (15 min).

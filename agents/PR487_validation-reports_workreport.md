# Calc validation reports wired to the console icons — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Give each finished engineering calc a one-click validation report from its icon in the Engineering Calculations console: benchmark cases, expected vs computed, deviation, tolerance, pass/fail, sources and scope. |
| Branch | `feat/eng-calc-validation-reports` |
| Base commit | `main@82eeb5e` (after PR #486 API 610) |
| PR number | allocated on PR creation (see file name after rename) |
| Owner decision | 20 Dec 2026: "wire benchmark with validation report to icons. then start UG-28" |
| Reading of "icons" | The calc entries in the console sidebar have no icon today (each is a name plus a status pill). This PR adds a green shield-check icon button beside each calc that has a report; it opens the report. The same report is also a **Validation** tab in the calc's output views and a **Validation report** button in the calc header. |
| Merge | Owner only, merge commit. |
| Solver changes | None. No kernel, adapter, registry entry or default changed. |
| Authority | Unchanged. A passing report says the calc reproduces its benchmarks; it does not raise BENCHMARK_ONLY or grant Code/design authority, and the panel says so. |
| Criticality | STANDARD (presentation + test harness). It reads calc outputs only; it cannot change inputs, results or exports. |
| Validation | New test 14/14 PASS. Calc and console suites: same 24 pre-existing failures as main, no new ones. Simulated-DOM click-through (jsdom) PASS for all 8. Real browser NOT_RUN. |

## How it works

1. `converters/engineering-calculations/validation/suites/<calc>.js` — one suite per calc. It names its fixture(s) in `tests/fixtures`, its sources and scope, and a `buildCases(fixtures)` that maps fixture rows to engine requests and expected values (the same mapping the calc's own test uses). Expected values come from the fixtures; only the few inline hand / published cases from the tests are restated in the suite.
2. `validation/runner.js` — shared, pure. Runs each case through `calculateEngineering`, compares every expected value with the same rule as the calc tests (`|a − e| ≤ tol × max(1, |e|)`), handles exact (string/boolean) checks and expected refusals, and summarizes by basis (workbook, published, hand, reference-code parity, refusal).
3. `validation/index.js` — suite registry, `hasValidationReport(id)`, `buildValidationReport(id, { loadFixture, calculate })`, and a browser fixture loader resolving `tests/fixtures/` from the served root (`docs/tests/fixtures/` on Pages).
4. `tabs/engineering-calculation-validation-view.js` + `-controller.js` — the icon, header button, report panel (summary, sources with case counts and links, covered / out-of-scope, per-case expandable tables, Export report JSON). Reports are built on first open and cached for the page.
5. Console wiring: `engineering-calculation-console-view.js` (icon beside calc, Validation tab, header button), `engineering-calculations-tab.js` (click handling, loader, export), `engineering-calculations.css` (styles). Cache keys bumped for the console view and CSS.

## Coverage

| Calc | Cases | Basis | Sources |
|---|---|---|---|
| GRE flange `FLANGE.GRE.CHECK` | 11 | 10 workbook, 1 hand | Recovered GRE workbook rows |
| UG-44(b) `FLANGE.RATED_LOAD.UG44B` | 86 | 84 workbook (verdict), 2 hand | `docs/flange/Flange Rating Vs Nozzle loads -Rev.3.xlsx` |
| NEMA SM 23 | 22 | 20 workbook, 2 hand | 4.1 NEMA SM23_B-unp.xlsx |
| API 617 | 15 | 14 workbook, 1 hand | API-617-Result Check-MASTER.xlsx; API 617 calculation spread sheet.xls |
| API 610 | 31 | 11 published, 18 CRF parity, 2 hand | midstreamcalculator.com Table 5 + worked example; CRF-4-1 kernel |
| Gas relief | 4 | 3 workbook, 1 hand | RVCalc (Imperial, Metric); Gas Flow Rev A |
| Liquid relief | 3 | 2 workbook, 1 hand | ITHACA Liquid Relief; Liquid Flow Rev A |
| Branch reinforcement | 27 | 24 workbook, 3 expected refusals | PEC-EN-VSS-L-3478 (filled + recalculated rows) |

All 199 cases pass. Largest relative deviations: API 610 FR/MR vs published USC 1.6 % (published values rounded to 10); API 617 kg workbook 0.33 % (rounded constants); gas relief Metric sheet 0.32 % (rounded constants); NEMA 3.7e-6.

Not covered here (left as is): other registry calcs with test benchmarks (B31.3 thickness, bolts, empirical weight, FIT/AIV) — their benchmarks are shaped differently or live in their own workspaces; adding them is a suite file each if wanted. The FEA Workbench keeps its own evidence view.

## Adding UG-28 (or any calc) later

1. Put the benchmark fixture in `tests/fixtures/<name>.json` and copy it byte-identical to `docs/tests/fixtures/<name>.json`.
2. Add `converters/engineering-calculations/validation/suites/<calc>.js` exporting a suite `{ calculationId, title, summary, fixtures: { key: '<name>.json' }, sources, scope: { covered, outOfScope }, toleranceNote, buildCases(fixtures) }` (copy the shape of `relief-liquid.js`).
3. Add it to `VALIDATION_SUITES` in `validation/index.js`, mirror both files to `docs/`, and add the id and case count to `EXPECTED_CASES` in `tests/engineering-calculation-validation-reports.test.mjs`.
The icon, tab and header button appear automatically for any calc in `VALIDATION_SUITES`. No console file changes.

## Evidence

| Check | STATUS | Notes |
|---|---|---|
| `node --test tests/engineering-calculation-validation-reports.test.mjs` | PASS 14/14 | every suite passes with exact case counts; source ids valid; a deliberately wrong calc makes the report FAIL; panel HTML has expected/computed/deviation/tolerance/sources/scope; catalog renders icons + Validation tab; docs mirror byte-identical (runtime + 8 fixtures) |
| Calc tests (8 calcs), console/model/static, PU-A1, AIV/FIT/SBC cache-chain suites (363 tests) | 339 PASS, 24 FAIL | Same 24 failures on main without this change (cache-key and FIT/VIB drift tests) |
| jsdom click-through from `docs/` (Pages mirror) | PASS | each of the 8 icons opens its calc on the Validation view, shows loading then the report (status PASS, right case count); fixtures fetched from `docs/tests/fixtures/`; Validation tab shows the cached report; calcs without a suite show no tab |
| Real browser | NOT_RUN | no browser in this runtime |

## Changed files

New: `converters/engineering-calculations/validation/{index,runner}.js`, `validation/suites/{units,flange-gre,flange-ug44,nema-sm23,api617,api610,relief-gas,relief-liquid,branch-reinforcement}.js`, `tabs/engineering-calculation-validation-{view,controller}.js`, `tests/engineering-calculation-validation-reports.test.mjs`, `docs/tests/fixtures/*.json` (8 copies), this report.
Edited: `tabs/engineering-calculation-console-view.js`, `tabs/engineering-calculations-tab.js`, `tabs/engineering-calculations.css`.
Mirrored byte-identical under `docs/`: all runtime files above.

## Highest risk

Reading a green report as Code approval. Mitigated: the panel states it shows reproduction of benchmarks only, keeps the calc's BENCHMARK_ONLY pill, and lists what is out of scope. Second: the Pages build needs the fixture copies in `docs/tests/fixtures`; the test fails if they drift.

## EXACT_NEXT_ACTION

Owner reviews the PR; on "merge", mark ready and merge with a merge commit.

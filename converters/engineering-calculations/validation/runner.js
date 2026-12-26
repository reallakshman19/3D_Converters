// Shared benchmark runner for calculation validation reports.
// A suite turns its benchmark fixtures into cases; each case runs through the central engine and every
// expected value is compared with the computed one. Nothing here holds engineering values of its own.

import { buildCaseLedgerDetails } from './analysis-formatter.js';

export const VALIDATION_REPORT_VERSION = 'EngineeringValidationReport.v1';

export const VALIDATION_BASIS_LABELS = Object.freeze({
  WORKBOOK: 'Independent workbook',
  PUBLISHED: 'Published example',
  HAND: 'Hand calculation',
  ORACLE: 'Reference code (parity)',
  REFUSAL: 'Out-of-scope refusal',
});

// Same closeness rule as the calculation tests: |a - e| <= tol * max(1, |e|).
export function withinTolerance(computed, expected, tolerance) {
  return Math.abs(computed - expected) <= tolerance * Math.max(1, Math.abs(expected));
}

// Reported the same way the closeness rule judges it: relative when |expected| >= 1, absolute below 1
// (there the band is tolerance x 1, so a relative figure such as +40 % on 0.01 would misstate the check).
function deviationOf(computed, expected) {
  if (Math.abs(expected) >= 1) return { value: (computed - expected) / Math.abs(expected), kind: 'RELATIVE' };
  return { value: computed - expected, kind: 'ABSOLUTE' };
}

function safeActual(check, result) {
  try {
    return { value: check.actual(result) };
  } catch (error) {
    return { error: String(error?.message || error) };
  }
}

export function compareCheck(check, result) {
  const actual = safeActual(check, result);
  const base = { label: check.label, unit: check.unit ?? '', expected: check.expected, note: check.note ?? '' };
  if (actual.error) return { ...base, computed: null, pass: false, error: actual.error };
  const computed = actual.value;
  if (typeof check.expected === 'number' && typeof computed === 'number' && Number.isFinite(computed)) {
    const tolerance = check.tolerance ?? 1e-9;
    const deviation = deviationOf(computed, check.expected);
    return {
      ...base, computed, tolerance,
      deviation: deviation.value, deviationKind: deviation.kind,
      pass: withinTolerance(computed, check.expected, tolerance),
    };
  }
  return { ...base, computed, tolerance: null, deviation: null, deviationKind: 'EXACT', pass: computed === check.expected };
}

function refusalRows(testCase, result) {
  const code = result.errors?.[0]?.code ?? null;
  return [{
    label: 'Calculation refuses the input',
    unit: '',
    expected: testCase.expectFailure.code,
    computed: result.ok ? 'RAN (not refused)' : code,
    tolerance: null, deviation: null, deviationKind: 'EXACT', note: testCase.expectFailure.note ?? '',
    pass: result.ok === false && code === testCase.expectFailure.code,
  }];
}

function runCase(calculationId, testCase, calculate) {
  let result;
  try {
    result = calculate({ calculationId, ...testCase.request });
  } catch (error) {
    return { status: 'ERROR', rows: [], error: String(error?.message || error), ...buildCaseLedgerDetails(calculationId, testCase, null) };
  }
  const details = buildCaseLedgerDetails(calculationId, testCase, result);
  if (testCase.expectFailure) {
    const rows = refusalRows(testCase, result);
    return { status: rows[0].pass ? 'PASS' : 'FAIL', rows, error: null, ...details };
  }
  if (!result?.ok) {
    const detail = (result?.errors ?? []).map((item) => `${item.code}: ${item.message}`).join('; ');
    return { status: 'ERROR', rows: [], error: detail || 'Calculation did not run.', ...details };
  }
  const rows = testCase.checks.map((check) => compareCheck(check, result));
  return { status: rows.every((row) => row.pass) ? 'PASS' : 'FAIL', rows, error: null, ...details };
}

function largestDeviation(cases) {
  let largest = null;
  for (const item of cases) {
    for (const row of item.rows) {
      if (row.deviationKind !== 'RELATIVE') continue;
      if (!largest || Math.abs(row.deviation) > Math.abs(largest.deviation)) {
        largest = { caseId: item.id, label: row.label, deviation: row.deviation };
      }
    }
  }
  return largest;
}

/** Case totals per basis, the shape the validation panel reads (report.summary). */
export function summarizeValidationCases(cases) {
  const rows = cases.flatMap((item) => item.rows);
  const byBasis = {};
  for (const item of cases) {
    const entry = byBasis[item.basis] ?? { cases: 0, passed: 0, largestRelativeDeviation: 0 };
    entry.cases += 1;
    if (item.status === 'PASS') entry.passed += 1;
    for (const row of item.rows) {
      if (row.deviationKind === 'RELATIVE') entry.largestRelativeDeviation = Math.max(entry.largestRelativeDeviation, Math.abs(row.deviation));
    }
    byBasis[item.basis] = entry;
  }
  return {
    cases: cases.length,
    passedCases: cases.filter((item) => item.status === 'PASS').length,
    failedCases: cases.filter((item) => item.status !== 'PASS').length,
    checks: rows.length,
    passedChecks: rows.filter((row) => row.pass).length,
    byBasis,
    largestRelativeDeviation: largestDeviation(cases),
  };
}

export function runValidationSuite(suite, fixtures, calculate) {
  const cases = suite.buildCases(fixtures).map((testCase) => ({
    id: testCase.id,
    label: testCase.label,
    basis: testCase.basis,
    sourceId: testCase.source,
    note: testCase.note ?? '',
    ...runCase(suite.calculationId, testCase, calculate),
  }));
  const summary = summarizeValidationCases(cases);
  return {
    reportVersion: VALIDATION_REPORT_VERSION,
    calculationId: suite.calculationId,
    title: suite.title,
    summaryText: suite.summary,
    sources: suite.sources,
    scope: suite.scope,
    toleranceNote: suite.toleranceNote ?? '',
    fixtures: Object.values(suite.fixtures ?? {}),
    status: summary.failedCases === 0 && summary.cases > 0 ? 'PASS' : 'FAIL',
    summary,
    cases,
  };
}

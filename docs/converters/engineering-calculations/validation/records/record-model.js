// Turns one case of a validation report into the content of its record (inputs, calculation, results).
// Pure: the report, the calculation definition and an optional schematic SVG are passed in.

import { VALIDATION_BASIS_LABELS } from '../runner.js';

export const VALIDATION_RECORD_VERSION = 'EngineeringValidationRecord.v1';

export function formatRecordNumber(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value !== 'number') return String(value ?? '—');
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  return String(Number(value.toPrecision(7)));
}

export function formatRecordDeviation(row) {
  if (row.deviationKind === 'EXACT') return row.pass ? 'match' : 'differs';
  if (row.deviation === null || row.deviation === undefined) return '—';
  if (row.deviationKind === 'ABSOLUTE') return row.deviation === 0 ? '0 abs' : `${row.deviation > 0 ? '+' : ''}${Number(row.deviation.toPrecision(3))} abs`;
  const pct = row.deviation * 100;
  if (Math.abs(pct) < 1e-9) return '0 %';
  return `${pct > 0 ? '+' : ''}${Math.abs(pct) < 1e-3 ? pct.toExponential(1) : Number(pct.toPrecision(3))} %`;
}

export function formatRecordTolerance(tolerance, expected = null) {
  if (tolerance === null || tolerance === undefined) return 'exact';
  if (tolerance === 0) return '0';
  if (typeof expected === 'number' && Math.abs(expected) < 1) return `± ${formatRecordNumber(tolerance)} abs`;
  const pct = tolerance * 100;
  return `± ${pct < 1e-3 ? pct.toExponential(0) : Number(pct.toPrecision(2))} %`;
}

function inputRows(caseItem, definition) {
  const labels = new Map((definition?.inputs ?? []).map((field) => [field.key, field.label ?? field.key]));
  return (caseItem.nativeInputs ?? []).map((entry) => ({
    key: entry.key,
    label: labels.get(entry.key) ?? entry.key,
    asEntered: `${entry.nativeValue}${entry.nativeUnit && entry.nativeUnit !== '—' ? ` ${entry.nativeUnit}` : ''}`,
    canonical: `${entry.canonicalValue}${entry.canonicalUnit && entry.canonicalUnit !== '—' ? ` ${entry.canonicalUnit}` : ''}`,
  }));
}

function resultRows(caseItem) {
  return (caseItem.rows ?? []).map((row) => ({
    label: row.label,
    unit: row.unit ?? '',
    expected: formatRecordNumber(row.expected),
    computed: row.computed === null || row.computed === undefined ? '—' : formatRecordNumber(row.computed),
    deviation: formatRecordDeviation(row),
    tolerance: formatRecordTolerance(row.tolerance, row.expected),
    status: row.pass ? 'PASS' : 'FAIL',
    note: row.note ?? '',
  }));
}

function sourceOf(report, caseItem) {
  const source = (report.sources ?? []).find((item) => item.id === caseItem.sourceId) ?? null;
  return {
    label: source?.label ?? caseItem.sourceId ?? 'Not recorded',
    detail: source?.detail ?? '',
    url: source?.url ?? null,
  };
}

export function buildCaseRecordModel({ report, caseItem, definition = null, schematicSvg = '', revision = null }) {
  const rows = resultRows(caseItem);
  return Object.freeze({
    recordVersion: VALIDATION_RECORD_VERSION,
    calculationId: report.calculationId,
    title: report.title,
    summaryText: report.summaryText ?? '',
    caseId: caseItem.id,
    caseLabel: caseItem.label ?? caseItem.id,
    basis: caseItem.basis,
    basisLabel: VALIDATION_BASIS_LABELS[caseItem.basis] ?? caseItem.basis,
    status: caseItem.status,
    note: caseItem.note ?? '',
    error: caseItem.error ?? null,
    source: sourceOf(report, caseItem),
    inputs: inputRows(caseItem, definition),
    steps: (caseItem.analysisSteps ?? []).map((step) => ({ label: step.label, formula: step.formula, value: `${step.value}${step.unit ? ` ${step.unit}` : ''}` })),
    rows,
    passedChecks: rows.filter((row) => row.status === 'PASS').length,
    scope: { covered: [...(report.scope?.covered ?? [])], outOfScope: [...(report.scope?.outOfScope ?? [])] },
    toleranceNote: report.toleranceNote ?? '',
    schematicSvg: schematicSvg || '',
    revision: revision ?? null,
  });
}

// The loadable project file for one case: the exact request plus the independent expected values.
export function buildCaseProject({ report, caseItem, revision = null }) {
  return {
    schema: 'EngineeringValidationCase.v1',
    calculationId: report.calculationId,
    caseId: caseItem.id,
    label: caseItem.label ?? caseItem.id,
    basis: caseItem.basis,
    source: sourceOf(report, caseItem),
    note: caseItem.note ?? '',
    request: {
      inputs: structuredClone(caseItem.request?.inputs ?? {}),
      inputUnits: { ...(caseItem.request?.inputUnits ?? {}) },
    },
    expected: (caseItem.rows ?? []).map((row) => ({
      quantity: row.label, unit: row.unit ?? '', value: row.expected, tolerance: row.tolerance ?? null, note: row.note ?? '',
    })),
    loadable: caseItem.loadable !== false,
    recordStatus: caseItem.status,
    testedRevision: revision,
    designAuthority: false,
  };
}

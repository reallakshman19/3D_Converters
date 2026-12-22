import { esc } from './engineering-calculation-console-sections.js';
import { VALIDATION_BASIS_LABELS } from '../converters/engineering-calculations/validation/index.js';
import { renderValidationRecordButtons } from './engineering-calculation-validation-records.js';

export function fmtValidationNumber(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value !== 'number') return esc(value ?? '—');
  if (!Number.isFinite(value)) return esc(String(value));
  if (value === 0) return '0';
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  return String(Number(value.toPrecision(7)));
}

export function fmtDeviation(row) {
  if (row.deviationKind === 'EXACT') return row.pass ? 'match' : 'differs';
  if (row.deviation === null || row.deviation === undefined) return '—';
  if (row.deviationKind === 'ABSOLUTE') return `${fmtValidationNumber(row.deviation)} (abs)`;
  const pct = row.deviation * 100;
  if (Math.abs(pct) < 1e-9) return '0 %';
  return `${pct > 0 ? '+' : ''}${Math.abs(pct) < 1e-3 ? pct.toExponential(1) : Number(pct.toPrecision(3))} %`;
}

export function fmtTolerance(tolerance, expected = null) {
  if (tolerance === null || tolerance === undefined) return 'exact';
  if (tolerance === 0) return '0';
  if (typeof expected === 'number' && Math.abs(expected) < 1) return `± ${fmtValidationNumber(tolerance)} (abs)`;
  const pct = tolerance * 100;
  return `± ${pct < 1e-3 ? pct.toExponential(0) : Number(pct.toPrecision(2))} %`;
}

function renderInputStage(item) {
  const entries = item.nativeInputs ?? [];
  if (!entries.length) return '';
  const rowsHtml = entries.map((e) => `<tr><td><code>${esc(e.key)}</code></td><td>${esc(e.nativeValue)} <small>${esc(e.nativeUnit)}</small></td><td>${esc(e.canonicalValue)} <small>${esc(e.canonicalUnit)}</small></td></tr>`).join('');
  const wbPairs = item.workbookRaw ? Object.entries(item.workbookRaw).filter(([, v]) => v !== null && v !== undefined) : [];
  const wbHtml = wbPairs.length
    ? `<div class="engineering-validation-wb-raw"><strong>Workbook Native Cells:</strong> ${wbPairs.map(([k, v]) => `<span><code>${esc(k)}</code>=${esc(v)}</span>`).join(' · ')}</div>`
    : '';
  return `<div class="engineering-validation-stage"><div class="engineering-validation-stage-title">1. Inputs (Workbook Native &amp; Normalized SI)</div>${wbHtml}<div class="engineering-console-table-wrap"><table class="engineering-console-table engineering-validation-subtable"><thead><tr><th>Field</th><th>Workbook / Submitted</th><th>Canonical (SI)</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></div>`;
}

function renderAnalysisStage(item) {
  const steps = item.analysisSteps ?? [];
  if (!steps.length) return '';
  const rowsHtml = steps.map((s) => `<tr><td>${esc(s.label)}</td><td><code>${esc(s.formula)}</code></td><td>${esc(s.value)} <small>${esc(s.unit)}</small></td></tr>`).join('');
  return `<div class="engineering-validation-stage"><div class="engineering-validation-stage-title">2. Analysis (Equations &amp; Intermediates)</div><div class="engineering-console-table-wrap"><table class="engineering-console-table engineering-validation-subtable"><thead><tr><th>Step / Quantity</th><th>Formula</th><th>UI Intermediate</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></div>`;
}

export function renderValidationCaseStages(item, renderResultRowsHtml) {
  const loadBtn = item.loadable
    ? `<button type="button" class="engineering-console-btn secondary engineering-validation-load-btn" data-action="load-validation-case" data-load-validation-case="${esc(item.id)}" title="Load this benchmark's exact inputs and native units into the calculator">Load in Calculator</button>`
    : '';
  const actions = `<div class="engineering-validation-case-actions">${loadBtn}${renderValidationRecordButtons(item)}</div>`;
  return `${actions}${item.note ? `<p class="engineering-validation-note">${esc(item.note)}</p>` : ''}${renderInputStage(item)}${renderAnalysisStage(item)}<div class="engineering-validation-stage"><div class="engineering-validation-stage-title">3. Result Parity (XLSX / Source Expected vs UI Computed)</div>${renderResultRowsHtml}</div>`;
}

export function filterValidationCases(cases = [], activeFilter = 'ALL') {
  if (activeFilter === 'FAILED') return cases.filter((c) => c.status !== 'PASS');
  if (activeFilter === 'ALL') return cases;
  return cases.filter((c) => c.basis === activeFilter);
}

export function renderValidationFilters(report, activeFilter = 'ALL') {
  const counts = {
    ALL: report.cases.length,
    WORKBOOK: report.cases.filter((c) => c.basis === 'WORKBOOK').length,
    PUBLISHED: report.cases.filter((c) => c.basis === 'PUBLISHED').length,
    HAND: report.cases.filter((c) => c.basis === 'HAND').length,
    REFUSAL: report.cases.filter((c) => c.basis === 'REFUSAL').length,
    FAILED: report.cases.filter((c) => c.status !== 'PASS').length,
  };
  const btns = Object.entries(counts)
    .filter(([k, n]) => k === 'ALL' || k === 'FAILED' || n > 0)
    .map(([k, n]) => {
      const label = k === 'ALL' ? 'All' : k === 'FAILED' ? 'Failed' : (VALIDATION_BASIS_LABELS[k] || k);
      return `<button type="button" class="engineering-validation-filter${activeFilter === k ? ' active' : ''}" data-action="filter-validation" data-validation-filter="${k}">${esc(label)} (${n})</button>`;
    })
    .join('');
  return `<div class="engineering-validation-filters" role="group" aria-label="Filter benchmark cases">${btns}</div>`;
}

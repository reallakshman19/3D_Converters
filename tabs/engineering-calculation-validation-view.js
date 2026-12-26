// Validation report view for the engineering calculations console: the icon beside each calc and the report panel.
import { esc, pill } from './engineering-calculation-console-sections.js';
import { VALIDATION_BASIS_LABELS } from '../converters/engineering-calculations/validation/index.js';
import {
  filterValidationCases,
  fmtDeviation,
  fmtTolerance,
  fmtValidationNumber as fmt,
  renderValidationCaseStages,
  renderValidationFilters,
} from './engineering-calculation-validation-sections.js';
import { renderOpenProjectButton } from './engineering-calculation-validation-records.js';

const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/></g></svg>';

export function renderValidationIconButton(definition, active = false) {
  const name = esc(definition.shortName || definition.name);
  return `<button type="button" class="engineering-console-validation-icon ${active ? 'is-active' : ''}" data-validation-calc-id="${esc(definition.id)}" title="Validation report: benchmark cases for ${name}" aria-label="Open validation report for ${name}">${ICON}</button>`;
}

export function renderValidationHeaderButton(definition) {
  return `<button type="button" class="engineering-console-btn engineering-console-validation-link" data-validation-calc-id="${esc(definition.id)}">${ICON}<span>Validation report</span></button>`;
}

function resultPill(pass) {
  return pill(pass ? 'PASS' : 'FAIL', pass ? 'ok' : 'bad');
}

function renderRows(item) {
  if (item.error) return `<div class="engineering-console-banner bad">${esc(item.error)}</div>`;
  const body = item.rows.map((row) => `<tr><td>${esc(row.label)}${row.note ? `<small class="engineering-validation-note">${esc(row.note)}</small>` : ''}${row.error ? `<small class="engineering-validation-note">${esc(row.error)}</small>` : ''}</td><td>${fmt(row.expected)}</td><td>${fmt(row.computed)}</td><td>${esc(row.unit)}</td><td>${fmtDeviation(row)}</td><td>${fmtTolerance(row.tolerance, row.expected)}</td><td>${resultPill(row.pass)}</td></tr>`).join('');
  return `<div class="engineering-console-table-wrap"><table class="engineering-console-table engineering-validation-table"><thead><tr><th>Quantity</th><th>Expected</th><th>Computed</th><th>Unit</th><th>Deviation</th><th>Tolerance</th><th>Result</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderCase(item, sourceLabels) {
  const open = item.status !== 'PASS' ? ' open' : '';
  const status = item.status === 'PASS' ? pill('PASS', 'ok') : pill(item.status, 'bad');
  return `<details class="engineering-validation-case" data-validation-case="${esc(item.id)}"${open}><summary><span class="engineering-validation-case-title">${esc(item.label)}</span><span class="engineering-validation-case-meta">${pill(VALIDATION_BASIS_LABELS[item.basis] || item.basis)} <small>${esc(sourceLabels[item.sourceId] || item.sourceId || '')}</small> <small>${item.rows.length} check${item.rows.length === 1 ? '' : 's'}</small> ${status}</span></summary>${renderValidationCaseStages(item, renderRows(item))}</details>`;
}

function renderBasisSummary(summary) {
  // A report without per-basis totals shows no basis lines rather than breaking the console (R10.13.17).
  return Object.entries(summary?.byBasis ?? {}).map(([basis, entry]) => {
    const largest = entry.largestRelativeDeviation ? `, largest deviation ${fmtDeviation({ deviationKind: 'RELATIVE', deviation: entry.largestRelativeDeviation })}` : '';
    return `<li><strong>${esc(VALIDATION_BASIS_LABELS[basis] || basis)}</strong>: ${entry.passed} of ${entry.cases} cases pass${largest}</li>`;
  }).join('');
}

function renderSources(report) {
  const counts = {};
  for (const item of report.cases) counts[item.sourceId] = (counts[item.sourceId] ?? 0) + 1;
  return report.sources.map((source) => {
    const link = source.url ? ` <a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">Open source</a>` : '';
    return `<li><strong>${esc(source.label)}</strong> <small>(${counts[source.id] ?? 0} ${(counts[source.id] ?? 0) === 1 ? 'case' : 'cases'})</small><br><span>${esc(source.detail || '')}</span>${link}</li>`;
  }).join('');
}

function renderHeader(report) {
  const { summary } = report;
  const verdict = report.status === 'PASS'
    ? `All ${summary.cases} benchmark cases pass (${summary.passedChecks} of ${summary.checks} checks).`
    : `${summary.failedCases} of ${summary.cases} benchmark cases do not pass (${summary.passedChecks} of ${summary.checks} checks pass).`;
  return `<div class="engineering-console-banner ${report.status === 'PASS' ? '' : 'bad'}" data-validation-status="${esc(report.status)}">${esc(verdict)} The cases ran just now through the registered calculation. A passing report shows the calc reproduces these benchmarks; it does not give Code or design authority.</div><div class="engineering-console-metrics"><div class="engineering-console-card"><small>Report</small><strong>${resultPill(report.status === 'PASS')}</strong></div><div class="engineering-console-card"><small>Cases</small><strong>${summary.passedCases} / ${summary.cases}</strong></div><div class="engineering-console-card"><small>Checks</small><strong>${summary.passedChecks} / ${summary.checks}</strong></div><div class="engineering-console-card"><small>Sources</small><strong>${report.sources.length}</strong></div></div>`;
}

function renderReport(report, activeFilter = 'ALL') {
  const sourceLabels = Object.fromEntries(report.sources.map((source) => [source.id, source.label]));
  const scope = report.scope ?? { covered: [], outOfScope: [] };
  const visible = filterValidationCases(report.cases, activeFilter);
  const casesHtml = visible.length ? visible.map((item) => renderCase(item, sourceLabels)).join('') : '<p class="engineering-console-empty">No cases match this filter.</p>';
  return `<div class="engineering-validation-report" data-validation-report="${esc(report.calculationId)}">${renderHeader(report)}<div class="engineering-console-card"><h3>${esc(report.title)}</h3><p>${esc(report.summaryText || '')}</p><ul>${renderBasisSummary(report.summary)}</ul><p><small>Tolerance: ${esc(report.toleranceNote)} Numeric checks use |computed − expected| ≤ tolerance × max(1, |expected|).</small></p></div><div class="engineering-console-preview-grid"><div class="engineering-console-card"><h3>Sources</h3><ul class="engineering-validation-list">${renderSources(report)}</ul></div><div class="engineering-console-card"><h3>Scope</h3><strong>Covered</strong><ul>${scope.covered.map((item) => `<li>${esc(item)}</li>`).join('')}</ul><strong>Out of scope</strong><ul>${scope.outOfScope.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div></div><div class="engineering-console-card"><div class="engineering-validation-cases-head"><h3>Benchmark cases</h3><div class="engineering-validation-toolbar">${renderOpenProjectButton()}<button type="button" class="engineering-console-btn secondary" data-action="export-validation-csv">Export CSV Ledger</button><button type="button" class="engineering-console-btn secondary" data-action="print-validation-ledger">Print Ledger</button><button type="button" class="engineering-console-btn" data-action="export-validation">Export report JSON</button></div></div>${renderValidationFilters(report, activeFilter)}${casesHtml}</div></div>`;
}

export function renderValidationPanel(entry, activeFilter = 'ALL') {
  if (!entry || entry.status === 'loading') return '<div class="engineering-console-banner" data-validation-loading="true">Running the benchmark cases through the calculation…</div>';
  if (entry.status === 'error') return `<div class="engineering-console-banner bad">The validation report could not be built: ${esc(entry.error)}</div>`;
  return renderReport(entry.report, activeFilter);
}

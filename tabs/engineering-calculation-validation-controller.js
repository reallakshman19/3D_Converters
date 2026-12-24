// Builds and caches validation reports for the console; each report is built once per page load.
import { buildValidationReport, fetchValidationFixture, hasValidationReport } from '../converters/engineering-calculations/validation/index.js';
import { esc } from './engineering-calculation-console-sections.js';
// Registers the AIV D.2.3 report with the panel (R10.6); AIV runs as a network, outside the suite runner.
import './vibration-aiv-d23-validation.js';

export function createValidationReportLoader({ calculate, onSettled, loadFixture = (fileName) => fetchValidationFixture(fileName) }) {
  const cache = new Map();

  function settle(calculationId, entry) {
    cache.set(calculationId, entry);
    onSettled(calculationId);
  }

  function ensure(calculationId) {
    if (!hasValidationReport(calculationId) || cache.has(calculationId)) return;
    cache.set(calculationId, { status: 'loading' });
    buildValidationReport(calculationId, { loadFixture, calculate })
      .then((report) => settle(calculationId, { status: 'ready', report }))
      .catch((error) => settle(calculationId, { status: 'error', error: String(error?.message || error) }));
  }

  return {
    has: hasValidationReport,
    get: (calculationId) => cache.get(calculationId) ?? null,
    ensure,
  };
}

function triggerBlobDownload(content, mimeType, fileName, doc = document) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadValidationReport(report, doc = document) {
  if (!report) return;
  triggerBlobDownload(JSON.stringify(report, null, 2), 'application/json', `${report.calculationId.toLowerCase()}.validation-report.json`, doc);
}

function csvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return /[",\r\n]/.test(s) ? `"${s}"` : s;
}

export function downloadValidationCsv(report, doc = document) {
  if (!report) return;
  const header = ['CaseId', 'CaseLabel', 'Basis', 'Source', 'Check', 'Expected', 'Computed', 'Unit', 'Deviation', 'Tolerance', 'Status'];
  const lines = [header.join(',')];
  for (const c of report.cases ?? []) {
    for (const r of c.rows ?? []) {
      lines.push([c.id, c.label, c.basis, c.sourceId, r.label, r.expected, r.computed, r.unit ?? '', r.deviation ?? '', r.tolerance ?? '', r.pass ? 'PASS' : 'FAIL'].map(csvCell).join(','));
    }
  }
  triggerBlobDownload(lines.join('\r\n'), 'text/csv;charset=utf-8', `${report.calculationId.toLowerCase()}.validation-ledger.csv`, doc);
}

export function printValidationReport(report, win = globalThis.window) {
  if (!report || typeof win?.open !== 'function') return false;
  const w = win.open('', '_blank', 'width=1100,height=800');
  if (!w?.document) return false;
  const rows = (report.cases ?? []).map((c) => `<tr><td>${esc(c.id)}</td><td>${esc(c.label)}</td><td>${esc(c.basis)}</td><td>${esc(c.status)}</td><td>${(c.rows ?? []).map((r) => `${esc(r.label)}: exp=${esc(r.expected)}, comp=${esc(r.computed)} (${r.pass ? 'PASS' : 'FAIL'})`).join('<br>')}</td></tr>`).join('');
  w.document.write(`<!doctype html><html><head><title>${esc(report.title)} — Validation Ledger</title><style>body{font-family:system-ui,sans-serif;padding:20px;color:#111}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}</style></head><body><h1>${esc(report.title)}</h1><p>${esc(report.summaryText)}</p><p><strong>Status:</strong> ${esc(report.status)} (${Number(report.summary?.passedCases ?? 0)}/${Number(report.summary?.cases ?? 0)} cases)</p><table><thead><tr><th>ID</th><th>Case</th><th>Basis</th><th>Status</th><th>Checks (Expected vs Computed)</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  w.document.close();
  w.print?.();
  return true;
}

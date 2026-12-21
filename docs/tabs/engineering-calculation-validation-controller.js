// Builds and caches validation reports for the console; each report is built once per page load.
import {
  buildValidationReport,
  fetchValidationFixture,
  hasValidationReport,
} from '../converters/engineering-calculations/validation/index.js';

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

export function downloadValidationReport(report, doc = document) {
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = `${report.calculationId.toLowerCase()}.validation-report.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

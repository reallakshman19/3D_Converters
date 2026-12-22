// Validation records: per-case record PDF and loadable project file, plus a per-calc manifest.
// Used by scripts/build-validation-records.mjs (committed records) and by the app (live download).

import { buildCaseProject, buildCaseRecordModel } from './record-model.js';
import { buildCaseRecordPdf } from './record-pdf.js';

export { VALIDATION_RECORD_VERSION, buildCaseProject, buildCaseRecordModel } from './record-model.js';
export { buildCaseRecordPdf } from './record-pdf.js';

export const VALIDATION_RECORDS_ROOT = 'ValidationRecords/EngineeringCalculations';

export function recordFileStem(caseId) {
  return String(caseId).replace(/[^A-Za-z0-9_.-]+/gu, '_');
}

// The schematic panel is HTML around one <svg>; the record draws only the <svg>.
export function extractSchematicSvg(html) {
  return String(html ?? '').match(/<svg\b[\s\S]*?<\/svg>/u)?.[0] ?? '';
}

export function buildCaseRecordFiles({ report, caseItem, definition = null, schematicSvg = '', revision = null }) {
  const stem = recordFileStem(caseItem.id);
  const svg = extractSchematicSvg(schematicSvg);
  const model = buildCaseRecordModel({ report, caseItem, definition, schematicSvg: svg, revision });
  const project = buildCaseProject({ report, caseItem, revision });
  return {
    pdfName: `${stem}.pdf`,
    projectName: `${stem}.project.json`,
    pdf: buildCaseRecordPdf(model),
    projectJson: `${JSON.stringify(project, null, 2)}\n`,
  };
}

export function buildCalcManifest(report, { revision = null } = {}) {
  return {
    schema: 'EngineeringValidationRecordManifest.v1',
    calculationId: report.calculationId,
    title: report.title,
    testedRevision: revision,
    status: report.status,
    summary: report.summary,
    sources: report.sources ?? [],
    scope: report.scope ?? null,
    cases: report.cases.map((item) => ({
      caseId: item.id,
      label: item.label,
      basis: item.basis,
      sourceId: item.sourceId,
      status: item.status,
      record: `${recordFileStem(item.id)}.pdf`,
      project: `${recordFileStem(item.id)}.project.json`,
    })),
    designAuthority: false,
  };
}

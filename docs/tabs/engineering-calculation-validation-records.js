// Per-case validation record icons in the validation report: view the record PDF, download it, and download
// the loadable project file. Records are built in the browser from the report that just ran, with the same
// code that writes the committed records under ValidationRecords/EngineeringCalculations/.
import { buildCaseRecordFiles } from '../converters/engineering-calculations/validation/records/index.js';
import { esc } from './engineering-calculation-console-sections.js';
import { renderEngineeringSchematicPanel } from './engineering-schematics/index.js';

export const LIVE_RECORD_REVISION = 'live run in this app session';

const PDF_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6m-3-3 3 3 3-3"/></g></svg>';
const VIEW_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></g></svg>';
const JSON_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4c-2 0-2 1.5-2 3v2c0 1.5-1 3-2 3 1 0 2 1.5 2 3v2c0 1.5 0 3 2 3"/><path d="M16 4c2 0 2 1.5 2 3v2c0 1.5 1 3 2 3-1 0-2 1.5-2 3v2c0 1.5 0 3-2 3"/></g></svg>';

function recordButton(action, caseId, icon, label) {
  return `<button type="button" class="engineering-console-btn secondary engineering-validation-record-btn" data-action="${action}" data-validation-record-case="${esc(caseId)}" title="${esc(label)}" aria-label="${esc(label)}">${icon}<span>${esc(label)}</span></button>`;
}

export function renderValidationRecordButtons(item) {
  if (item.error) return '';
  return recordButton('view-validation-record', item.id, VIEW_ICON, 'View record')
    + recordButton('download-validation-record', item.id, PDF_ICON, 'Download record PDF')
    + recordButton('download-validation-project', item.id, JSON_ICON, 'Download project file');
}

function caseFiles(report, caseId, definition) {
  const caseItem = report?.cases?.find((item) => item.id === caseId);
  if (!caseItem) return null;
  let schematic = '';
  try {
    schematic = renderEngineeringSchematicPanel(definition, caseItem.request?.inputs ?? {}, caseItem.request?.inputUnits ?? {}, null);
  } catch {
    schematic = '';
  }
  return buildCaseRecordFiles({ report, caseItem, definition, schematicSvg: schematic, revision: LIVE_RECORD_REVISION });
}

function blobUrl(bytes, type) {
  return URL.createObjectURL(new Blob([bytes], { type }));
}

function download(url, fileName, doc) {
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Returns true when the click was a record action.
export function handleValidationRecordAction(actionEl, { definition, report, doc = document, win = globalThis.window }) {
  const action = actionEl.dataset.action;
  if (!['view-validation-record', 'download-validation-record', 'download-validation-project'].includes(action)) return false;
  const files = caseFiles(report, actionEl.dataset.validationRecordCase, definition);
  if (!files) return true;
  if (action === 'download-validation-project') {
    download(blobUrl(files.projectJson, 'application/json'), files.projectName, doc);
    return true;
  }
  const url = blobUrl(files.pdf, 'application/pdf');
  if (action === 'view-validation-record' && typeof win?.open === 'function') {
    win.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  download(url, files.pdfName, doc);
  return true;
}

// Reads a downloaded project file back into a calculator preset. Refuses a file for another calculation.
export function projectFileToPreset(project, calculationId) {
  if (project?.schema !== 'EngineeringValidationCase.v1') return { ok: false, error: 'This file is not a validation project file (EngineeringValidationCase.v1).' };
  if (project.calculationId !== calculationId) return { ok: false, error: `This project file is for ${project.calculationId}, not ${calculationId}.` };
  if (!project.request?.inputs || typeof project.request.inputs !== 'object') return { ok: false, error: 'The project file has no inputs.' };
  if (project.loadable === false) return { ok: false, error: 'This benchmark runs as a network; open it from its own tab, not the calculator form.' };
  return {
    ok: true,
    preset: { calculationId, caseId: project.caseId, label: `${project.label} (project file)`, inputs: structuredClone(project.request.inputs), inputUnits: { ...(project.request.inputUnits ?? {}) } },
  };
}

export function renderOpenProjectButton() {
  return `<button type="button" class="engineering-console-btn secondary engineering-validation-record-btn" data-action="open-validation-project" title="Open a downloaded benchmark project file and load its inputs into the calculator">${JSON_ICON}<span>Open project file</span></button>`;
}

// Opens a file picker; calls onPreset(preset) for a valid project file of this calculation, onError(message) otherwise.
export function openValidationProjectFile({ calculationId, onPreset, onError, doc = document }) {
  const input = doc.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const outcome = projectFileToPreset(JSON.parse(await file.text()), calculationId);
      if (outcome.ok) onPreset(outcome.preset); else onError(outcome.error);
    } catch (error) {
      onError(`The project file could not be read: ${error?.message || error}`);
    }
  });
  input.click();
}

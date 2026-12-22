import { createVibrationEnrichmentCsvTemplate, createVibrationOperatingCaseCsvTemplate } from '../converters/vibration/tabular/templates.js';
import {
  addVibrationIntegrityInputRow, deleteVibrationIntegrityInputRow, updateVibrationIntegrityInputCell,
} from './vibration-integrity-input-model.js';
import {
  buildLoadedVibrationIntegrityBenchmark, buildVibrationIntegrityFacilityTableInput,
  captureVibrationIntegrityExecutionState, createVibrationIntegrityInputRuntimeState,
  readVibrationIntegrityInputFile,
} from './vibration-integrity-input-runtime.js';
import { handleVibrationIntegrityFluidFillClick } from './vibration-integrity-fluid-fill.js';
import { downloadVibrationIntegrityText } from './vibration-integrity-dom.js';
import {
  appendVibrationIntegrityAuditEvent, createVibrationIntegrityAuditLog, serializeVibrationIntegrityAuditExport,
} from './vibration-integrity-audit-log.js';
import { noteFitLofEvent } from './main-line-lof-session.js';
import { vibrationIntegrityCapturedInputDrifted } from './vibration-integrity-run-controller.js';
import { createVibrationActionVerificationUiState } from './vibration-integrity-action-verification-controller.js';
import { createVibrationUserDataUiState } from './vibration-integrity-user-data-shell.js?v=20260819-sbc-connection-authoring-1';
import {
  assertVibrationProjectLifecycleHandoff, createVibrationProjectLifecycleHandoffFromState,
} from './vibration-project-lifecycle-handoff.js';

export function buildIntegrityWorkspaceOptions(state) {
  const filters = {};
  if (state.filters.line) filters.lines = [state.filters.line];
  if (state.filters.completeness) filters.completenessStatuses = [state.filters.completeness];
  if (state.filters.band) filters.referenceBands = [state.filters.band];
  if (state.filters.candidate === 'true') filters.candidateForEngineeringReview = true;
  if (state.filters.candidate === 'false') filters.candidateForEngineeringReview = false;
  return { filters, sort: { ...state.sort }, ...(state.selectedRowKey ? { selectedRowKey: state.selectedRowKey } : {}) };
}

export function collectIntegrityLifecycleRefs(state) {
  return [state.actionCompletionLedger, state.actionVerificationLedger, state.rcaLedger, state.mitigationLedger];
}

export function applyIntegrityLifecycleHandoff(state, handoffInput) {
  const handoff = assertVibrationProjectLifecycleHandoff(handoffInput);
  const evidenceProjectId = String(state.projectEvidenceHandoff?.projectId ?? '').trim();
  if (evidenceProjectId && handoff.projectId !== evidenceProjectId) {
    const error = new Error('Project lifecycle custody does not match the current project evidence handoff.');
    error.name = 'VibrationProjectLifecycleStateError';
    error.code = 'VIBRATION_PROJECT_LIFECYCLE_HANDOFF_PROJECT_MISMATCH';
    throw error;
  }
  state.lifecycleProjectId = handoff.projectId;
  state.actionCompletionLedger = handoff.actionCompletionLedger;
  state.actionVerificationLedger = handoff.actionVerificationLedger;
  state.rcaLedger = handoff.rcaLedger;
  state.mitigationLedger = handoff.mitigationLedger;
  return handoff;
}

export function createIntegrityInitialState(projectEvidenceHandoff = null) {
  const state = {
    ...createVibrationIntegrityInputRuntimeState(), ...createVibrationUserDataUiState(),
    ...createVibrationActionVerificationUiState(projectEvidenceHandoff),
    lifecycleProjectId: null, mitigationLedger: undefined, preflight: null, envelope: null, workspace: null,
    resultState: 'UNRUN', runSnapshot: null, inputTab: 'engineering',
    filters: { line: '', completeness: '', band: '', candidate: '' },
    sort: { field: 'line', direction: 'asc' }, selectedRowKey: null, detailTab: 'summary',
    auditLog: createVibrationIntegrityAuditLog(), busy: false, busyAction: null, error: null, destroyed: false,
  };
  if (projectEvidenceHandoff?.projectId) {
    applyIntegrityLifecycleHandoff(state, createVibrationProjectLifecycleHandoffFromState({ projectId: projectEvidenceHandoff.projectId, state: {} }));
  }
  return state;
}

export function appendIntegrityAudit(state, workflowId, eventType, details = {}, scopeId = null, workflowBefore = undefined) {
  const workflowAfter = workflowId();
  const before = workflowBefore === undefined ? workflowAfter : workflowBefore;
  state.auditLog = appendVibrationIntegrityAuditEvent(state.auditLog, {
    timestamp: new Date().toISOString(), eventType, workflowBefore: before, workflowAfter, scopeId, details,
  });
  noteFitLofEvent(state, eventType);
}

export function dispatchIntegrityCustomEvent(container, eventName, initOrDetail) {
  const EventClass = container.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (typeof EventClass !== 'function') return;
  const init = initOrDetail && 'detail' in initOrDetail ? initOrDetail : { bubbles: true, detail: initOrDetail };
  container.dispatchEvent(new EventClass(eventName, init));
}

export async function runIntegrityFileLoad({ state, target, file, workflowId, syncBenchmarkModified, staleCalculatedState, recordAudit, render }) {
  const before = workflowId();
  state.error = null;
  try {
    const loaded = await readVibrationIntegrityInputFile(target, file);
    if (state.destroyed) return;
    state.files[target] = loaded.file;
    state.tables[target] = loaded.table;
    if (target === 'operating') state.fluidFill = null;
    if (state.benchmark.loaded) state.benchmark.detachedFromSource = true;
    syncBenchmarkModified();
    const transitioned = staleCalculatedState();
    recordAudit('SOURCE_IMPORTED', { target, name: loaded.file?.name ?? file.name ?? null, format: loaded.file?.format ?? loaded.file?.kind ?? null }, null, before);
    if (transitioned) recordAudit('RESULT_STALE', { trigger: 'SOURCE_IMPORTED', table: target }, null, before);
  } catch (error) {
    if (state.destroyed) return;
    state.error = String(error?.message || error);
    recordAudit('SOURCE_IMPORT_FAILED', { target, error: state.error.slice(0, 500) }, null, before);
  }
  render();
}

export function runIntegrityBenchmarkLoad({ state, workflowId, discardCalculatedState, recordAudit, render }) {
  const before = workflowId();
  try {
    const benchmark = buildLoadedVibrationIntegrityBenchmark(state.benchmark.selectedId);
    state.benchmark.loaded = benchmark.loaded;
    state.benchmark.detachedFromSource = false;
    state.tables = benchmark.tables;
    state.fluidFill = null;
    state.files = benchmark.files;
    state.allowLimitedExchange = benchmark.allowLimitedExchange;
    discardCalculatedState();
    state.error = null;
    recordAudit('BENCHMARK_LOADED', { benchmarkId: benchmark.loaded?.id ?? state.benchmark.selectedId }, null, before);
  } catch (error) {
    state.error = String(error?.message || error);
  }
  render();
}

export async function runIntegrityPreflightCheck({ state, buildPreflight, workflowId, recordAudit, render }) {
  if (!state.tables.topology.rows.length) return;
  const before = workflowId();
  state.busy = true;
  state.busyAction = 'preflight';
  state.error = null;
  recordAudit('READINESS_STARTED', {}, null, before);
  render();
  try {
    const captured = captureVibrationIntegrityExecutionState(state);
    const tableInput = await buildVibrationIntegrityFacilityTableInput(captured);
    const preflight = buildPreflight(tableInput, { allowLimitedExchange: captured.allowLimitedExchange });
    if (await vibrationIntegrityCapturedInputDrifted(captured, state)) {
      const error = new Error('Working inputs changed while FIT readiness was being evaluated. Run readiness again.');
      error.code = 'VIBRATION_PREFLIGHT_INPUT_DRIFT';
      throw error;
    }
    state.preflight = preflight;
    recordAudit('READINESS_COMPLETED', { ready: preflight?.preflight?.counts?.ready ?? 0, notReady: preflight?.preflight?.counts?.notReady ?? 0 }, null, before);
  } catch (error) {
    state.preflight = null;
    state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
    recordAudit('READINESS_FAILED', { error: state.error.slice(0, 500) }, null, before);
  } finally {
    state.busy = false;
    state.busyAction = null;
    render();
  }
}

export function exportIntegrityAuditLog({ state, recordAudit, render }) {
  try {
    const payload = serializeVibrationIntegrityAuditExport(state, new Date().toISOString());
    downloadVibrationIntegrityText(payload, 'vibration-integrity-activity-log.json', 'application/json;charset=utf-8');
    recordAudit('AUDIT_EXPORTED', { exportedEvents: state.auditLog.events.length });
    render();
  } catch (error) {
    state.error = String(error?.message || error);
    render();
  }
}

export function handleIntegritySecondaryTableClicks(event, state, applyTableMutation) {
  if (handleVibrationIntegrityFluidFillClick(event, state, applyTableMutation)) return true;
  const addKind = event.target.closest('[data-vi-table-add]')?.dataset.viTableAdd;
  if (addKind) { applyTableMutation(addKind, addVibrationIntegrityInputRow(state.tables[addKind]), 'INPUT_ROW_ADDED'); return true; }
  const button = event.target.closest('[data-vi-table-delete]');
  if (!button) return false;
  const kind = button.dataset.viTableDelete;
  applyTableMutation(kind, deleteVibrationIntegrityInputRow(state.tables[kind], Number(button.dataset.viEditRow)), 'INPUT_ROW_DELETED');
  return true;
}

export function handleIntegrityCellEdit(event, state, applyTableMutation) {
  const kind = event.target.dataset.viTableCell;
  if (!kind) return false;
  const table = updateVibrationIntegrityInputCell(
    state.tables[kind],
    Number(event.target.dataset.viEditRow),
    Number(event.target.dataset.viEditColumn),
    event.target.value,
  );
  applyTableMutation(kind, table, 'INPUT_EDITED');
  return true;
}

export function handleIntegrityTemplateDownload(action) {
  if (action === 'operating-template') downloadVibrationIntegrityText(createVibrationOperatingCaseCsvTemplate(), 'vibration-operating-cases-v1.csv');
  if (action === 'enrichment-template') downloadVibrationIntegrityText(createVibrationEnrichmentCsvTemplate(), 'vibration-enrichment-v1.csv');
}

import { buildVibrationFacilityFitPreflightFromTables } from '../converters/vibration/facility/fit-preflight-tabular.js';
import { serializeVibrationFacilityFitRegisterCsv } from '../converters/vibration/facility/fit-register-export.js';
import { createVibrationFitDataBlockerCsvTemplate } from '../converters/vibration/tabular/fit-data-blockers.js';
import { buildVibrationWorkspaceModel } from '../converters/vibration/workspace/model.js';
import {
  revertVibrationIntegrityInputCell, revertVibrationIntegrityInputRow, revertVibrationIntegrityInputTable,
} from './vibration-integrity-input-model.js';
import { captureVibrationIntegrityExecutionState } from './vibration-integrity-input-runtime.js';
import { downloadVibrationIntegrityText, ensureVibrationIntegrityStylesheet } from './vibration-integrity-dom.js';
import { buildVibrationIntegritySelectedAssessmentContext } from './vibration-integrity-roadmap-bridge.js';
import {
  serializeVibrationIntegrityRunEvidence,
  vibrationIntegrityRunEvidenceExportKind,
} from './vibration-integrity-run-evidence.js';
import { executeVibrationIntegrityRun, vibrationIntegrityRunInputDrifted } from './vibration-integrity-run-controller.js';
import {
  handleVibrationActionVerificationChange, handleVibrationActionVerificationClick,
  setVibrationActionVerificationProjectEvidence,
} from './vibration-integrity-action-verification-controller.js';
import {
  createVibrationUserDataUiState, handleVibrationUserDataChange,
  handleVibrationUserDataClick, renderVibrationIntegrityWithUserData,
} from './vibration-integrity-user-data-shell.js?v=20260819-sbc-connection-authoring-1';
import { deriveVibrationIntegrityWorkflowState } from './vibration-integrity-workflow-state.js';
import { VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT } from './vibration-project-evidence-handoff.js';
import {
  VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT,
  createVibrationProjectLifecycleHandoffFromState,
} from './vibration-project-lifecycle-handoff.js';
import { clearVibrationProjectLifecycleState } from './vibration-project-lifecycle-state.js';
import { VIBRATION_ROADMAP_STATE_EVENT } from './vibration-roadmap-controller.js';
import {
  appendIntegrityAudit, applyIntegrityLifecycleHandoff, buildIntegrityWorkspaceOptions,
  collectIntegrityLifecycleRefs, createIntegrityInitialState, dispatchIntegrityCustomEvent,
  exportIntegrityAuditLog, handleIntegrityCellEdit, handleIntegritySecondaryTableClicks,
  handleIntegrityTemplateDownload, runIntegrityBenchmarkLoad, runIntegrityFileLoad, runIntegrityPreflightCheck,
} from './vibration-integrity-actions.js';

function applyLifecycleHandoffToState(state, handoffInput) {
  return applyIntegrityLifecycleHandoff(state, handoffInput);
}
function resetLifecycleStateForProject(state, projectId) {
  return applyLifecycleHandoffToState(state, createVibrationProjectLifecycleHandoffFromState({ projectId, state: {} }));
}
function lifecycleRefsChanged(before, state) {
  return collectIntegrityLifecycleRefs(state).some((value, index) => value !== before[index]);
}

export function renderVibrationIntegrityTab(container, { projectEvidenceHandoff = null, projectLifecycleHandoff = null } = {}) {
  ensureVibrationIntegrityStylesheet();
  const state = createIntegrityInitialState(projectEvidenceHandoff);
  if (projectLifecycleHandoff != null) applyLifecycleHandoffToState(state, projectLifecycleHandoff);
  const workflowId = () => deriveVibrationIntegrityWorkflowState(state).state;
  const recordAudit = (eventType, details = {}, scopeId = null, workflowBefore = undefined) => appendIntegrityAudit(state, workflowId, eventType, details, scopeId, workflowBefore);
  function publishAssessmentContext(selectedAssessment = buildVibrationIntegritySelectedAssessmentContext(state)) {
    dispatchIntegrityCustomEvent(container, VIBRATION_ROADMAP_STATE_EVENT, { bubbles: true, detail: { context: { selectedAssessment } } });
  }
  function publishProjectLifecycle() {
    const projectId = String(state.projectEvidenceHandoff?.projectId ?? state.lifecycleProjectId ?? '').trim();
    if (!projectId) return;
    dispatchIntegrityCustomEvent(container, VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, { bubbles: true, detail: { handoff: createVibrationProjectLifecycleHandoffFromState({ projectId, state }) } });
  }
  function publishLifecycleIfChanged(before) { if (lifecycleRefsChanged(before, state)) publishProjectLifecycle(); }
  let rendering = false, renderPending = false;
  function render() {
    if (state.destroyed) return;
    if (rendering) { renderPending = true; return; }
    rendering = true;
    try {
      do {
        renderPending = false;
        container.innerHTML = renderVibrationIntegrityWithUserData(state);
        publishAssessmentContext();
      } while (renderPending && !state.destroyed);
    } finally {
      rendering = false;
    }
  }

  function onProjectEvidenceHandoff(event) {
    try {
      const next = event.detail?.handoff ?? null;
      setVibrationActionVerificationProjectEvidence(state, next);
      const projectId = String(next?.projectId ?? '').trim();
      if (projectId && state.lifecycleProjectId !== projectId) resetLifecycleStateForProject(state, projectId);
      if (!projectId) clearVibrationProjectLifecycleState(state);
      state.error = null;
    } catch (error) {
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
    }
    render();
  }

  function onProjectLifecycleHandoff(event) {
    try {
      const next = event.detail?.handoff ?? null;
      const evidenceProjectId = String(state.projectEvidenceHandoff?.projectId ?? '').trim();
      if (next == null) {
        if (evidenceProjectId) resetLifecycleStateForProject(state, evidenceProjectId);
        else clearVibrationProjectLifecycleState(state);
      } else {
        applyLifecycleHandoffToState(state, next);
      }
      state.error = null;
    } catch (error) {
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
    }
    render();
  }

  function discardCalculatedState() {
    state.preflight = null; state.envelope = null; state.workspace = null; state.selectedRowKey = null;
    state.resultState = 'UNRUN'; state.runSnapshot = null;
  }

  function staleCalculatedState() {
    const wasCurrent = state.resultState === 'CURRENT_RESULT';
    state.preflight = null;
    state.resultState = state.envelope?.workflow ? 'STALE_RESULT' : 'UNRUN';
    return wasCurrent && state.resultState === 'STALE_RESULT';
  }

  function syncBenchmarkModified() {
    const loaded = state.benchmark.loaded;
    if (!loaded) return;
    const modified = state.benchmark.detachedFromSource || Object.values(state.tables).some((table) => table.dirty);
    if (loaded.modified !== modified) state.benchmark.loaded = Object.freeze({ ...loaded, modified });
  }

  function rebuildWorkspace() {
    if (!state.envelope?.workflow) { state.workspace = null; return; }
    state.workspace = buildVibrationWorkspaceModel(state.envelope.workflow, buildIntegrityWorkspaceOptions(state));
    if (state.selectedRowKey && !state.workspace.selectedRowKey) state.selectedRowKey = null;
  }

  function recordStale(transitioned, before, trigger, table = null) {
    if (transitioned) recordAudit('RESULT_STALE', { trigger, ...(table ? { table } : {}) }, null, before);
  }

  function applyTableMutation(kind, table, eventType = 'INPUT_EDITED', details = {}) {
    const before = workflowId();
    state.tables[kind] = table;
    if (kind === 'topology') state.allowLimitedExchange = true;
    syncBenchmarkModified();
    const transitioned = staleCalculatedState();
    state.error = null;
    recordAudit(eventType, { table: kind, ...details }, null, before);
    recordStale(transitioned, before, eventType, kind);
    render();
  }

  const checkReadiness = () => runIntegrityPreflightCheck({
    state, buildPreflight: buildVibrationFacilityFitPreflightFromTables, workflowId, recordAudit, render,
  });

  async function runScreening() {
    if (!state.tables.topology.rows.length) return;
    const before = workflowId();
    state.busy = true; state.busyAction = 'screening'; state.resultState = 'RUNNING'; state.error = null;
    recordAudit('FIT_RUN_STARTED', {}, null, before); render();
    try {
      const captured = captureVibrationIntegrityExecutionState(state);
      const { runVibrationFacilityFitScreeningFromTables } = await import('../converters/vibration/facility/fit-workflow-tabular.js');
      const executed = await executeVibrationIntegrityRun(captured, runVibrationFacilityFitScreeningFromTables);
      if (state.destroyed) return;
      state.envelope = executed.envelope;
      const drifted = await vibrationIntegrityRunInputDrifted(executed.runSnapshot, state);
      if (state.destroyed) return;
      state.runSnapshot = Object.freeze({ ...executed.runSnapshot, runId: `FIT-RUN-${new Date().toISOString()}` });
      state.resultState = drifted ? 'STALE_RESULT' : 'CURRENT_RESULT';
      state.selectedRowKey = null; state.detailTab = 'summary'; rebuildWorkspace();
      recordAudit('FIT_RUN_COMPLETED', {
        resultState: state.resultState, runId: state.runSnapshot.runId,
        registerRows: state.envelope?.workflow?.register?.rows?.length ?? 0,
      }, null, 'RUNNING');
    } catch (error) {
      if (state.destroyed) return;
      state.resultState = state.envelope?.workflow ? 'STALE_RESULT' : 'INVALID_INPUT';
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
      recordAudit('FIT_RUN_FAILED', { error: state.error.slice(0, 500) }, null, 'RUNNING');
    } finally { state.busy = false; state.busyAction = null; render(); }
  }

  function exportRegister() {
    if (!state.envelope?.workflow?.register) return;
    const stale = state.resultState !== 'CURRENT_RESULT';
    try {
      downloadVibrationIntegrityText(
        serializeVibrationFacilityFitRegisterCsv(state.envelope.workflow.register),
        stale ? 'vibration-fit-screening-register-STALE.csv' : 'vibration-fit-screening-register.csv',
      );
      recordAudit('REGISTER_EXPORTED', {
        rows: state.envelope.workflow.register.rows?.length ?? 0, resultState: state.resultState,
      });
      render();
    } catch (error) { state.error = String(error?.message || error); render(); }
  }

  async function exportRunEvidence() {
    if (!vibrationIntegrityRunEvidenceExportKind(state.resultState)) return;
    const stale = state.resultState !== 'CURRENT_RESULT';
    recordAudit('RUN_EVIDENCE_EXPORT_STARTED', { runId: state.runSnapshot?.runId ?? null });
    try {
      const payload = await serializeVibrationIntegrityRunEvidence(state);
      downloadVibrationIntegrityText(
        payload, stale ? 'vibration-fit-run-evidence-STALE.json' : 'vibration-fit-run-evidence.json',
        'application/json;charset=utf-8',
      );
      recordAudit('RUN_EVIDENCE_EXPORTED', { runId: state.runSnapshot?.runId ?? null });
      render();
    } catch (error) {
      state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`; render();
    }
  }

  function exportAudit() {
    exportIntegrityAuditLog({ state, recordAudit, render });
  }
  function applyPresentationChange() {
    try { rebuildWorkspace(); state.error = null; } catch (error) { state.error = String(error?.message || error); }
    render();
  }
  function handleTableClick(event) {
    const revertTableKind = event.target.closest('[data-vi-table-revert]')?.dataset.viTableRevert;
    if (revertTableKind) {
      applyTableMutation(revertTableKind, revertVibrationIntegrityInputTable(state.tables[revertTableKind]), 'INPUT_REVERTED', { level: 'table' }); return true;
    }
    const revertCell = event.target.closest('[data-vi-cell-revert]');
    if (revertCell) {
      const kind = revertCell.dataset.viCellRevert;
      applyTableMutation(kind, revertVibrationIntegrityInputCell(state.tables[kind], Number(revertCell.dataset.viEditRow), Number(revertCell.dataset.viEditColumn)), 'INPUT_REVERTED', { level: 'cell' }); return true;
    }
    const revertRow = event.target.closest('[data-vi-row-revert]');
    if (revertRow) {
      const kind = revertRow.dataset.viRowRevert;
      applyTableMutation(kind, revertVibrationIntegrityInputRow(state.tables[kind], Number(revertRow.dataset.viEditRow)), 'INPUT_REVERTED', { level: 'row' }); return true;
    }
    return handleIntegritySecondaryTableClicks(event, state, applyTableMutation);
  }
  function openSourceTarget(sourceTarget) {
    state.inputTab = 'source'; render();
    const target = container.ownerDocument?.getElementById(sourceTarget);
    target?.focus?.({ preventScroll: true }); target?.scrollIntoView?.({ block: 'center' });
  }
  function onClick(event) {
    const beforeLifecycle = collectIntegrityLifecycleRefs(state);
    if (handleVibrationActionVerificationClick(state, event, render)) return publishLifecycleIfChanged(beforeLifecycle);
    if (handleVibrationUserDataClick(state, event, render, recordAudit)) return publishLifecycleIfChanged(beforeLifecycle);
    if (handleTableClick(event)) return;
    const sourceTarget = event.target.closest('[data-vi-source-target]')?.dataset.viSourceTarget;
    if (sourceTarget) { event.preventDefault(); return openSourceTarget(sourceTarget); }
    const inputTab = event.target.closest('[data-vi-input-tab]')?.dataset.viInputTab;
    if (inputTab) { state.inputTab = inputTab; return render(); }
    const row = event.target.closest('[data-vi-row]');
    if (row) { state.selectedRowKey = row.dataset.viRow; state.detailTab = 'summary'; return applyPresentationChange(); }
    const detail = event.target.closest('[data-vi-detail]');
    if (detail) { state.detailTab = detail.dataset.viDetail; return render(); }
    const action = event.target.closest('[data-vi-action]')?.dataset.viAction;
    if (action === 'load-benchmark') runIntegrityBenchmarkLoad({ state, workflowId, discardCalculatedState, recordAudit, render });
    if (action === 'preflight') checkReadiness();
    if (action === 'run') runScreening();
    if (action === 'export') exportRegister();
    if (action === 'export-evidence') exportRunEvidence();
    if (action === 'export-audit') exportAudit();
    handleIntegrityTemplateDownload(action);
    if (action === 'data-blocker-template') downloadVibrationIntegrityText(createVibrationFitDataBlockerCsvTemplate(), 'vibration-fit-data-blockers-v1.csv');
  }
  function onChange(event) {
    if (handleVibrationActionVerificationChange(state, event, render)) return;
    if (handleVibrationUserDataChange(state, event, render, recordAudit)) return;
    const fileTarget = event.target.dataset.viFile;
    if (fileTarget) { const file = event.target.files?.[0]; if (file) runIntegrityFileLoad({ state, target: fileTarget, file, workflowId, syncBenchmarkModified, staleCalculatedState, recordAudit, render }); return; }
    if (event.target.matches('[data-vi-benchmark-select]')) { state.benchmark.selectedId = event.target.value; return render(); }
    if (event.target.matches('[data-vi-limited]')) {
      const before = workflowId();
      state.allowLimitedExchange = event.target.checked;
      const transitioned = staleCalculatedState();
      recordAudit('INPUT_EDITED', { option: 'allowLimitedExchange', value: event.target.checked }, null, before);
      recordStale(transitioned, before, 'INPUT_EDITED');
      return render();
    }
    if (handleIntegrityCellEdit(event, state, applyTableMutation)) return;
    const filter = event.target.dataset.viFilter;
    if (filter) { state.filters[filter] = event.target.value; return applyPresentationChange(); }
    const sort = event.target.dataset.viSort;
    if (sort) { state.sort[sort] = event.target.value; applyPresentationChange(); }
  }

  recordAudit('WORKSPACE_OPENED', {}, null, null);
  container.addEventListener(VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, onProjectEvidenceHandoff);
  container.addEventListener(VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, onProjectLifecycleHandoff);
  container.addEventListener('click', onClick); container.addEventListener('change', onChange); render();
  return () => {
    publishAssessmentContext(null);
    state.destroyed = true;
    container.removeEventListener(VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, onProjectEvidenceHandoff);
    container.removeEventListener(VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, onProjectLifecycleHandoff);
    container.removeEventListener('click', onClick); container.removeEventListener('change', onChange);
  };
}

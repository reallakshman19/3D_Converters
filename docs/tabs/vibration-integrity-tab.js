import { buildVibrationFacilityFitPreflightFromTables } from '../converters/vibration/facility/fit-preflight-tabular.js';
import { serializeVibrationFacilityFitRegisterCsv } from '../converters/vibration/facility/fit-register-export.js';
import { buildVibrationWorkspaceModel } from '../converters/vibration/workspace/model.js';
import { captureVibrationIntegrityExecutionState } from './vibration-integrity-input-runtime.js';
import { downloadVibrationIntegrityText, ensureVibrationIntegrityStylesheet } from './vibration-integrity-dom.js';
import { buildVibrationIntegritySelectedAssessmentContext } from './vibration-integrity-roadmap-bridge.js';
import {
  serializeVibrationIntegrityRunEvidence,
  vibrationIntegrityRunEvidenceExportKind,
} from './vibration-integrity-run-evidence.js';
import { executeVibrationIntegrityRun, vibrationIntegrityRunInputDrifted } from './vibration-integrity-run-controller.js';
import { setVibrationActionVerificationProjectEvidence } from './vibration-integrity-action-verification-controller.js';
import { renderVibrationIntegrityWithUserData } from './vibration-integrity-user-data-shell.js?v=20260819-sbc-connection-authoring-1';
import { deriveVibrationIntegrityWorkflowState } from './vibration-integrity-workflow-state.js';
import { VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT } from './vibration-project-evidence-handoff.js';
import {
  VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT,
  VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT,
  createVibrationProjectLifecycleHandoffFromState,
} from './vibration-project-lifecycle-handoff.js';
import { clearVibrationProjectLifecycleState } from './vibration-project-lifecycle-state.js';
import { VIBRATION_ROADMAP_STATE_EVENT } from './vibration-roadmap-controller.js';
import {
  appendIntegrityAudit,
  applyIntegrityLifecycleHandoff,
  buildIntegrityWorkspaceOptions,
  collectIntegrityLifecycleRefs,
  createIntegrityInitialState,
  dispatchIntegrityCustomEvent,
  exportIntegrityAuditLog,
  runIntegrityPreflightCheck,
} from './vibration-integrity-actions.js?v=20260821-m14-verification-authoring-1';
import { handleIntegrityTabChange, handleIntegrityTabClick } from './vibration-integrity-handlers.js?v=20261221-vib-remed-1';

function resetLifecycleState(state, projectId) {
  return applyIntegrityLifecycleHandoff(state, createVibrationProjectLifecycleHandoffFromState({ projectId, state: {} }));
}

function createIntegrityCtx(container, state) {
  const workflowId = () => deriveVibrationIntegrityWorkflowState(state).state;
  const recordAudit = (t, d = {}, s = null, b = undefined) => appendIntegrityAudit(state, workflowId, t, d, s, b);
  let rendering = false, pending = false;
  function publishAssessmentContext(selectedAssessment = buildVibrationIntegritySelectedAssessmentContext(state)) {
    dispatchIntegrityCustomEvent(container, VIBRATION_ROADMAP_STATE_EVENT, { bubbles: true, detail: { context: { selectedAssessment } } });
  }
  const render = () => {
    if (state.destroyed) return;
    if (rendering) { pending = true; return; }
    rendering = true;
    try {
      do { pending = false; container.innerHTML = renderVibrationIntegrityWithUserData(state); publishAssessmentContext(); } while (pending && !state.destroyed);
    } finally { rendering = false; }
  };
  const syncBenchmarkModified = () => {
    const loaded = state.benchmark.loaded;
    if (!loaded) return;
    const mod = state.benchmark.detachedFromSource || Object.values(state.tables).some((t) => t.dirty);
    if (loaded.modified !== mod) state.benchmark.loaded = Object.freeze({ ...loaded, modified: mod });
  };
  function staleCalculatedState() {
    const cur = state.resultState === 'CURRENT_RESULT';
    state.preflight = null;
    state.resultState = state.envelope?.workflow ? 'STALE_RESULT' : 'UNRUN';
    return cur && state.resultState === 'STALE_RESULT';
  }
  const recordStale = (tr, b, trig, tbl = null) => { if (tr) recordAudit('RESULT_STALE', { trigger: trig, ...(tbl ? { table: tbl } : {}) }, null, b); };
  return {
    container, state, workflowId, recordAudit, render, publishAssessmentContext, syncBenchmarkModified, staleCalculatedState, recordStale,
    discardCalculatedState: () => { state.preflight = null; state.envelope = null; state.workspace = null; state.selectedRowKey = null; state.resultState = 'UNRUN'; state.runSnapshot = null; },
    applyPresentationChange: () => { try { state.workspace = state.envelope?.workflow ? buildVibrationWorkspaceModel(state.envelope.workflow, buildIntegrityWorkspaceOptions(state)) : null; if (state.selectedRowKey && !state.workspace?.selectedRowKey) state.selectedRowKey = null; state.error = null; } catch (err) { state.error = String(err?.message || err); } render(); },
    applyTableMutation: (kind, table, evType = 'INPUT_EDITED', details = {}) => { const before = workflowId(); state.tables[kind] = table; if (kind === 'topology') state.allowLimitedExchange = true; syncBenchmarkModified(); const tr = staleCalculatedState(); state.error = null; recordAudit(evType, { table: kind, ...details }, null, before); recordStale(tr, before, evType, kind); render(); },
    publishLifecycleIfChanged: (before) => { if (collectIntegrityLifecycleRefs(state).some((v, i) => v !== before[i])) { const pid = String(state.projectEvidenceHandoff?.projectId ?? state.lifecycleProjectId ?? '').trim(); if (pid) dispatchIntegrityCustomEvent(container, VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, { bubbles: true, detail: { handoff: createVibrationProjectLifecycleHandoffFromState({ projectId: pid, state }) } }); } },
    openSourceTarget: (sourceTarget) => { state.inputTab = 'source'; render(); const t = container.ownerDocument?.getElementById(sourceTarget); t?.focus?.({ preventScroll: true }); t?.scrollIntoView?.({ block: 'center' }); },
  };
}

async function runFitScreeningWithWorkflow(ctx) {
  const { state, workflowId, recordAudit, render } = ctx;
  if (!state.tables.topology.rows.length) return;
  const before = workflowId(); state.busy = true; state.busyAction = 'screening'; state.resultState = 'RUNNING'; state.error = null;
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
    state.resultState = drifted ? 'STALE_RESULT' : 'CURRENT_RESULT'; state.selectedRowKey = null; state.detailTab = 'summary';
    ctx.applyPresentationChange();
    recordAudit('FIT_RUN_COMPLETED', { resultState: state.resultState, runId: state.runSnapshot.runId, registerRows: state.envelope?.workflow?.register?.rows?.length ?? 0 }, null, 'RUNNING');
  } catch (error) {
    if (state.destroyed) return;
    state.resultState = state.envelope?.workflow ? 'STALE_RESULT' : 'INVALID_INPUT'; state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`;
    recordAudit('FIT_RUN_FAILED', { error: state.error.slice(0, 500) }, null, 'RUNNING');
  } finally { state.busy = false; state.busyAction = null; render(); }
}

function dispatchIntegrityUiAction(ctx, action) {
  if (action === 'preflight') { ctx.checkReadiness(); return true; }
  return false;
}

function attachIoActions(ctx) {
  const { state, render, recordAudit } = ctx;
  ctx.checkReadiness = () => runIntegrityPreflightCheck({ state, buildPreflight: buildVibrationFacilityFitPreflightFromTables, workflowId: ctx.workflowId, recordAudit, render });
  ctx.runScreening = () => runFitScreeningWithWorkflow(ctx);
  ctx.exportRegister = () => {
    if (!state.envelope?.workflow?.register) return;
    const stale = state.resultState !== 'CURRENT_RESULT';
    try {
      downloadVibrationIntegrityText(
        serializeVibrationFacilityFitRegisterCsv(state.envelope.workflow.register),
        stale ? 'vibration-fit-screening-register-STALE.csv' : 'vibration-fit-screening-register.csv',
      );
      recordAudit('REGISTER_EXPORTED', { rows: state.envelope.workflow.register.rows?.length ?? 0, resultState: state.resultState }); render();
    } catch (error) { state.error = String(error?.message || error); render(); }
  };
  ctx.exportRunEvidence = async () => {
    if (!vibrationIntegrityRunEvidenceExportKind(state.resultState)) return;
    const stale = state.resultState !== 'CURRENT_RESULT';
    recordAudit('RUN_EVIDENCE_EXPORT_STARTED', { runId: state.runSnapshot?.runId ?? null });
    try {
      const payload = await serializeVibrationIntegrityRunEvidence(state);
      downloadVibrationIntegrityText(payload, stale ? 'vibration-fit-run-evidence-STALE.json' : 'vibration-fit-run-evidence.json', 'application/json;charset=utf-8');
      recordAudit('RUN_EVIDENCE_EXPORTED', { runId: state.runSnapshot?.runId ?? null }); render();
    } catch (error) { state.error = `${error?.code ? `${error.code}: ` : ''}${String(error?.message || error)}`; render(); }
  };
  ctx.exportAudit = () => exportIntegrityAuditLog({ state, recordAudit, render });
}

function applyEvidenceHandoff(state, next) {
  setVibrationActionVerificationProjectEvidence(state, next);
  const projectId = String(next?.projectId ?? '').trim();
  if (projectId && state.lifecycleProjectId !== projectId) resetLifecycleState(state, projectId);
  if (!projectId) clearVibrationProjectLifecycleState(state);
}

function applyLifecycleChange(state, next) {
  const projectId = String(state.projectEvidenceHandoff?.projectId ?? '').trim();
  if (next == null) {
    if (projectId) resetLifecycleState(state, projectId);
    else clearVibrationProjectLifecycleState(state);
  } else {
    applyIntegrityLifecycleHandoff(state, next);
  }
}

export function renderVibrationIntegrityTab(container, { projectEvidenceHandoff = null, projectLifecycleHandoff = null } = {}) {
  ensureVibrationIntegrityStylesheet();
  const state = createIntegrityInitialState(projectEvidenceHandoff);
  if (projectLifecycleHandoff != null) applyIntegrityLifecycleHandoff(state, projectLifecycleHandoff);
  const ctx = createIntegrityCtx(container, state); attachIoActions(ctx);
  const onEvidence = (e) => { try { applyEvidenceHandoff(state, e.detail?.handoff ?? null); state.error = null; } catch (err) { state.error = `${err?.code ? `${err.code}: ` : ''}${String(err?.message || err)}`; } ctx.render(); };
  const onLifecycle = (e) => { try { applyLifecycleChange(state, e.detail?.handoff ?? null); state.error = null; } catch (err) { state.error = `${err?.code ? `${err.code}: ` : ''}${String(err?.message || err)}`; } ctx.render(); };
  const onClick = (e) => handleIntegrityTabClick(ctx, e, dispatchIntegrityUiAction);
  const onChange = (e) => handleIntegrityTabChange(ctx, e);
  ctx.recordAudit('WORKSPACE_OPENED', {}, null, null);
  const bindings = [[VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, onEvidence], [VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, onLifecycle], ['click', onClick], ['change', onChange]];
  for (const [ev, fn] of bindings) container.addEventListener(ev, fn);
  ctx.render();
  return () => { ctx.publishAssessmentContext(null); state.destroyed = true; for (const [ev, fn] of bindings) container.removeEventListener(ev, fn); };
}

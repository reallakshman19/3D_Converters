import { createAivAssessmentCsvTemplate } from '../converters/vibration/aiv/assessment-csv.js';
import {
  AIV_DEFAULT_ASSUMPTION_PROFILE,
  updateAivAssumptionProfile,
} from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { createAivSourceCsvTemplate } from '../converters/vibration/aiv/source-csv.js';
import { createAivSourceAssessmentCsvTemplate } from '../converters/vibration/aiv/source-assessment-csv.js';
import { createAivAssumptionAcceptanceController } from './vibration-aiv-assumption-acceptance-controller.js';
import { createAivInventoryCompletenessController } from './vibration-aiv-inventory-completeness-controller.js';
import { createAivCanvasExportController } from './vibration-aiv-canvas-export-controller.js?v=20260816-aiv-canvas-release-1';
import { markAivEngineeringInputChanged } from './vibration-aiv-engineering-revision.js?v=20260816-aiv-526-editor-3';
import { createAivExecutionActions } from './vibration-aiv-execution.js?v=20260816-aiv-526-editor-3';
import { createAivDatasetLoader } from './vibration-aiv-dataset-loader.js?v=20260816-aiv-526-editor-3';
import { createAivMasterDbController } from './vibration-aiv-master-db-controller.js?v=20260816-aiv-526-editor-3';
import { renderAivQualificationWorkspaceHtml } from './vibration-aiv-qualification-view.js?v=20260816-aiv-canvas-release-1';
import { createInitialAivQualificationState } from './vibration-aiv-state.js?v=20260818-aiv-canvas-hardening-1';
import { createAivTableActions } from './vibration-aiv-table-actions.js';
import { captureAivUiContext, restoreAivUiContext } from './vibration-aiv-ui-context.js?v=20260818-aiv-canvas-hardening-1';
import { createAivUnifiedCanvasController } from './vibration-aiv-unified-canvas-controller.js?v=20260818-aiv-canvas-hardening-1';
import { renderAivUnifiedCanvasSelectedDetailHtml } from './vibration-aiv-unified-canvas-inspector.js?v=20260816-aiv-canvas-release-1';
import { downloadAivText, ensureAivQualificationStylesheet } from './vibration-aiv-workspace-browser.js';
import { applyAivFlareNetworkPresentationState, loadAivSmallFlareMock } from './vibration-aiv-workspace-loaders.js?v=20260816-aiv-526-editor-3';

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function facilityLinkStatusHtml(state) {
  if (!state.facilityLinkIntent) {
    return '<section class="aivq-card aivq-banner"><strong>STANDALONE AIV</strong><span>This workspace is not linked to a current Vibration Integrity facility scenario set. Results remain valid only inside the standalone AIV workbench and cannot satisfy facility mechanism coverage.</span></section>';
  }
  if (state.facilityScenarioHandoffStatus === 'CURRENT' && state.facilityScenarioHandoff) {
    return `<section class="aivq-card aivq-banner is-qualified"><strong>FACILITY LINKED</strong><span>Dataset ${esc(state.facilityScenarioHandoff.datasetId)} · Facility run ${esc(state.facilityScenarioHandoff.facilityRunId)} · exact source/assessment OperatingScenario snapshots are required before AIV execution.</span></section>`;
  }
  return `<section class="aivq-card aivq-banner is-warning"><strong>FACILITY LINK BLOCKED</strong><span>${esc(state.facilityScenarioHandoffStatus ?? 'UNKNOWN')} · ${esc(state.facilityScenarioHandoffErrorCode ?? 'AIV_FACILITY_SCENARIO_HANDOFF_NOT_CURRENT')}. Linked AIV execution is blocked until a current governed facility scenario handoff is supplied.</span></section>`;
}

function showAivCanvasError(container, state, error) {
  state.canvasError = String(error?.message || error);
  const canvasCard = container.querySelector('.aiv-canvas-card');
  const documentRef = container.ownerDocument ?? globalThis.document;
  if (!canvasCard || !documentRef?.createElement) return;
  const banner = documentRef.createElement('div');
  banner.className = 'aivq-banner is-warning';
  banner.dataset.aivCanvasError = 'true';
  banner.textContent = `Canvas unavailable: ${state.canvasError}. Engineering tables and screening controls remain authoritative and usable.`;
  canvasCard.prepend(banner);
}

function handleAivWorkspaceClick(ctx, event) {
  if (event.target.closest('[data-aiv-network-editor]') || ctx.tableActions.handleTableClick(event)) return;
  const row = event.target.closest('[data-aiv-row]');
  if (row) { ctx.state.selectedRowKey = row.dataset.aivRow; ctx.render(); return; }
  const action = event.target.closest('[data-aiv-action]')?.dataset.aivAction;
  if (ctx.inventoryCompletenessController.handleAction(action, event.target) || ctx.assumptionAcceptanceController.handleAction(action)) return;
  const actions = {
    'detach-generated-tables': () => ctx.tableActions.detachGeneratedTables(),
    'apply-master-data': () => ctx.masterDbController.apply(),
    'load-mock-flare-network': () => loadAivSmallFlareMock(ctx.state, ctx.applyFlareNetwork),
    'load-d23-benchmark': () => ctx.datasetLoader.loadBenchmark(),
    'source-template': () => downloadAivText(createAivSourceCsvTemplate(), 'aiv-sources-v2.csv'),
    'assessment-template': () => downloadAivText(createAivAssessmentCsvTemplate(), 'aiv-assessments-v1.csv'),
    'relationship-template': () => downloadAivText(createAivSourceAssessmentCsvTemplate(), 'aiv-source-assessment-v1.csv'),
    'check-readiness': () => ctx.execution.checkReadiness(),
    'run-screening': () => ctx.execution.runScreening(),
    'export-d23-validation': () => ctx.execution.exportValidatedBenchmark(),
    'export-screening-result': () => ctx.execution.exportScreeningResult(),
    'export-eit': () => ctx.execution.exportEit(),
    'reset-assumptions': () => ctx.resetAssumptions(),
  };
  actions[action]?.();
}

function handleAivWorkspaceChange(ctx, event) {
  if (event.target.closest('[data-aiv-network-editor]')) return;
  const assumptionPath = event.target.dataset.aivAssumption;
  if (assumptionPath) {
    try {
      ctx.state.assumptionProfile = updateAivAssumptionProfile(ctx.state.assumptionProfile, assumptionPath, event.target.value);
      ctx.state.assumptionProfileModified = true; markAivEngineeringInputChanged(ctx.state);
      ctx.execution.clearReadiness(); ctx.state.error = null;
    } catch (error) { ctx.state.error = String(error?.message || error); }
    ctx.render(); return;
  }
  const target = event.target.dataset.aivFile;
  if (target) { const f = event.target.files?.[0]; if (f) ctx.datasetLoader.loadFile(target, f); return; }
  ctx.tableActions.handleTableChange(event);
}

function createAivWorkspaceControllers(container, state, render, applyFlareNetwork, applyPresentation) {
  const execution = createAivExecutionActions({ state, render, downloadText: downloadAivText });
  const masterDbController = createAivMasterDbController({ state, render, clearReadiness: execution.clearReadiness, onEngineeringInputsChanged: () => markAivEngineeringInputChanged(state) });
  const datasetLoader = createAivDatasetLoader({ state, render, clearReadiness: execution.clearReadiness, clearMasterResolution: () => masterDbController.clearResolution({ clearDerivedValues: true }), onDatasetLoaded: () => masterDbController.apply({ silent: true }) });
  let tableActions = null;
  const canvasController = createAivUnifiedCanvasController(container, {
    getNetwork: () => state.flareNetwork, onNetworkChange: applyFlareNetwork, onPresentationChange: applyPresentation,
    onCreateRelationship: (input) => tableActions.createCanvasRelationship(input),
    onDeleteRelationship: (input) => tableActions.deleteCanvasRelationship(input),
    onSelectionChange: (sel) => { state.selectedCanvasKey = sel?.selectionKey ?? null; const host = container.querySelector('[data-aiv-canvas-selected-detail-host]'); if (host) host.innerHTML = renderAivUnifiedCanvasSelectedDetailHtml(state, state.selectedCanvasKey); },
    onFieldCommit: (fieldKey) => { state.lastCommittedAivFieldKey = fieldKey || null; },
    onError: (error) => { const message = String(error?.message || error); state.canvasActionError = message; state.error = message; render(); },
  });
  tableActions = createAivTableActions({ container, state, render, execution, datasetLoader, masterDbController });
  return {
    execution, masterDbController, datasetLoader, tableActions, canvasController,
    canvasExportController: createAivCanvasExportController(container, { getState: () => state, getLayout: () => canvasController.getLayout() }),
    assumptionAcceptanceController: createAivAssumptionAcceptanceController({ state, render, container }),
    inventoryCompletenessController: createAivInventoryCompletenessController({ state, render, container }),
  };
}

export function renderAivQualificationWorkspace(container, options = {}) {
  ensureAivQualificationStylesheet();
  const state = createInitialAivQualificationState(options);
  let ctrl = null, rendering = false;
  const render = () => {
    if (state.destroyed || rendering) return;
    rendering = true;
    try {
      const doc = container.ownerDocument ?? globalThis.document, active = doc?.activeElement ?? null;
      const uiContext = captureAivUiContext(container, active);
      if (active && active !== doc?.body && container.contains?.(active)) active.blur?.();
      state.canvasError = null; container.innerHTML = renderAivQualificationWorkspaceHtml(state);
      container.querySelector('.aivq-header')?.insertAdjacentHTML('afterend', facilityLinkStatusHtml(state));
      try { ctrl.canvasController.sync(); } catch (error) { showAivCanvasError(container, state, error); }
      ctrl.canvasExportController.sync(); restoreAivUiContext(container, uiContext);
    } finally { rendering = false; }
  };
  const applyFlareNetwork = (network, opts = {}) => { const { selection, ...commitOptions } = opts ?? {}; if (selection !== undefined) state.selectedCanvasKey = selection?.selectionKey ?? null; state.canvasActionError = null; ctrl.datasetLoader.applyFlareNetwork(network, commitOptions); };
  const applyPresentation = (network) => { state.canvasActionError = null; applyAivFlareNetworkPresentationState(state, network); render(); };
  ctrl = createAivWorkspaceControllers(container, state, render, applyFlareNetwork, applyPresentation);
  const ctx = {
    state, render, applyFlareNetwork, ...ctrl,
    resetAssumptions: () => { state.assumptionProfile = AIV_DEFAULT_ASSUMPTION_PROFILE; state.assumptionProfileModified = false; markAivEngineeringInputChanged(state); ctrl.execution.clearReadiness(); state.error = null; render(); },
  };
  const onClick = (e) => handleAivWorkspaceClick(ctx, e);
  const onChange = (e) => handleAivWorkspaceChange(ctx, e);
  container.addEventListener('click', onClick); container.addEventListener('change', onChange);
  render(); ctrl.masterDbController.loadBundled();
  return () => { state.destroyed = true; ctrl.canvasExportController.destroy(); ctrl.canvasController.destroy(); container.removeEventListener('click', onClick); container.removeEventListener('change', onChange); };
}

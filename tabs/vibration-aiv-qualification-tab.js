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
import { applyAivFacilityHandoff } from './vibration-aiv-facility-handoff-update.js';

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
  return `<section class="aivq-card aivq-banner is-warning"><strong>FACILITY LINK NOT CURRENT</strong><span>${esc(state.facilityScenarioHandoffStatus ?? 'UNKNOWN')} · ${esc(state.facilityScenarioHandoffErrorCode ?? 'AIV_FACILITY_SCENARIO_HANDOFF_NOT_CURRENT')}. AIV still runs as a standalone snapshot; results are not counted toward facility coverage until a current facility scenario handoff is linked.</span></section>`;
}

export function renderAivQualificationWorkspace(container, options = {}) {
  ensureAivQualificationStylesheet();
  const state = createInitialAivQualificationState(options);
  let tableActions = null;
  const canvasController = createAivUnifiedCanvasController(container, {
    getNetwork: () => state.flareNetwork,
    onNetworkChange: applyFlareNetwork,
    onPresentationChange: applyFlareNetworkPresentation,
    onCreateRelationship: (input) => tableActions.createCanvasRelationship(input),
    onDeleteRelationship: (input) => tableActions.deleteCanvasRelationship(input),
    onSelectionChange: updateCanvasSelectionDetail,
    onFieldCommit: (fieldKey) => { state.lastCommittedAivFieldKey = fieldKey || null; },
    onError: (error) => {
      const message = String(error?.message || error);
      state.canvasActionError = message;
      state.error = message;
      render();
    },
  });
  const canvasExportController = createAivCanvasExportController(container, {
    getState: () => state,
    getLayout: () => canvasController.getLayout(),
  });
  const execution = createAivExecutionActions({ state, render, downloadText: downloadAivText });
  const assumptionAcceptanceController = createAivAssumptionAcceptanceController({ state, render, container });
  const inventoryCompletenessController = createAivInventoryCompletenessController({ state, render, container });
  const masterDbController = createAivMasterDbController({
    state,
    render,
    clearReadiness: execution.clearReadiness,
    onEngineeringInputsChanged: () => markAivEngineeringInputChanged(state),
  });
  const datasetLoader = createAivDatasetLoader({
    state, render, clearReadiness: execution.clearReadiness,
    clearMasterResolution: () => masterDbController.clearResolution({ clearDerivedValues: true }),
    onDatasetLoaded: () => masterDbController.apply({ silent: true }),
  });
  tableActions = createAivTableActions({ container, state, render, execution, datasetLoader, masterDbController });

  function showCanvasError(error) {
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

  let rendering = false;

  function render() {
    if (state.destroyed || rendering) return;
    rendering = true;
    try {
      const doc = container.ownerDocument ?? globalThis.document;
      const active = doc?.activeElement ?? null;
      const uiContext = captureAivUiContext(container, active);
      if (active && active !== doc?.body && container.contains?.(active)) active.blur?.();
      state.canvasError = null;
      container.innerHTML = renderAivQualificationWorkspaceHtml(state);
      container.querySelector('.aivq-header')?.insertAdjacentHTML('afterend', facilityLinkStatusHtml(state));
      try { canvasController.sync(); } catch (error) { showCanvasError(error); }
      canvasExportController.sync();
      restoreAivUiContext(container, uiContext);
    } finally {
      rendering = false;
    }
  }

  function updateCanvasSelectionDetail(selection) {
    state.selectedCanvasKey = selection?.selectionKey ?? null;
    const host = container.querySelector('[data-aiv-canvas-selected-detail-host]');
    if (host) host.innerHTML = renderAivUnifiedCanvasSelectedDetailHtml(state, state.selectedCanvasKey);
  }

  function applyFlareNetworkPresentation(network) {
    state.canvasActionError = null;
    applyAivFlareNetworkPresentationState(state, network);
    render();
  }

  function applyFlareNetwork(network, options = {}) {
    const { selection, ...commitOptions } = options ?? {};
    if (selection !== undefined) state.selectedCanvasKey = selection?.selectionKey ?? null;
    state.canvasActionError = null;
    datasetLoader.applyFlareNetwork(network, commitOptions);
  }

  function resetAssumptions() {
    state.assumptionProfile = AIV_DEFAULT_ASSUMPTION_PROFILE;
    state.assumptionProfileModified = false;
    markAivEngineeringInputChanged(state);
    execution.clearReadiness();
    state.error = null;
    render();
  }

  function onClick(event) {
    if (event.target.closest('[data-aiv-network-editor]')) return;
    if (tableActions.handleTableClick(event)) return;
    const row = event.target.closest('[data-aiv-row]');
    if (row) {
      state.selectedRowKey = row.dataset.aivRow;
      render();
      return;
    }
    const action = event.target.closest('[data-aiv-action]')?.dataset.aivAction;
    if (inventoryCompletenessController.handleAction(action, event.target)) return;
    if (assumptionAcceptanceController.handleAction(action)) return;
    if (action === 'detach-generated-tables') tableActions.detachGeneratedTables();
    if (action === 'apply-master-data') masterDbController.apply();
    if (action === 'load-mock-flare-network') loadAivSmallFlareMock(state, applyFlareNetwork);
    if (action === 'load-d23-benchmark') datasetLoader.loadBenchmark();
    if (action === 'source-template') downloadAivText(createAivSourceCsvTemplate(), 'aiv-sources-v2.csv');
    if (action === 'assessment-template') downloadAivText(createAivAssessmentCsvTemplate(), 'aiv-assessments-v1.csv');
    if (action === 'relationship-template') downloadAivText(createAivSourceAssessmentCsvTemplate(), 'aiv-source-assessment-v1.csv');
    if (action === 'check-readiness') execution.checkReadiness();
    if (action === 'run-screening') execution.runScreening();
    if (action === 'export-d23-validation') execution.exportValidatedBenchmark();
    if (action === 'export-screening-result') execution.exportScreeningResult();
    if (action === 'export-eit') execution.exportEit();
    if (action === 'reset-assumptions') resetAssumptions();
  }

  function onChange(event) {
    if (event.target.closest('[data-aiv-network-editor]')) return;
    const assumptionPath = event.target.dataset.aivAssumption;
    if (assumptionPath) {
      try {
        state.assumptionProfile = updateAivAssumptionProfile(state.assumptionProfile, assumptionPath, event.target.value);
        state.assumptionProfileModified = true;
        markAivEngineeringInputChanged(state);
        execution.clearReadiness();
        state.error = null;
      } catch (error) {
        state.error = String(error?.message || error);
      }
      render();
      return;
    }
    const target = event.target.dataset.aivFile;
    if (target) {
      const file = event.target.files?.[0];
      if (file) datasetLoader.loadFile(target, file);
      return;
    }
    tableActions.handleTableChange(event);
  }

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  render();
  masterDbController.loadBundled();

  const destroy = () => {
    state.destroyed = true;
    canvasExportController.destroy();
    canvasController.destroy();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
  };
  // The console keeps this workspace mounted across its re-renders; a changed facility handoff comes in here.
  destroy.updateHandoffs = (handoffs) => {
    if (applyAivFacilityHandoff(state, handoffs, { clearReadiness: execution.clearReadiness })) render();
  };
  return destroy;
}

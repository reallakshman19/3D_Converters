import {
  calculateEngineering,
  calculateEngineeringBatch,
  getEngineeringCalculationDefinition,
  listEngineeringCalculationFamilies,
  listEngineeringCalculations,
  resolveEngineeringCalculationInputs,
  validateEngineeringCalculationInput,
} from '../converters/engineering-calculations/index.js';
import {
  buildEngineeringConsoleRequest,
  createEngineeringConsoleDraft,
  invalidateEngineeringConsoleExecution,
  isEngineeringCalculationExecutable,
  parseEngineeringBatchEditor,
} from './engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from './engineering-calculation-console-view.js?v=20261214-cla1-r02';
import {
  VIBRATION_PROJECT_CHANGED_EVENT,
  VIBRATION_ROADMAP_STATE_EVENT,
  createVibrationRoadmapController,
} from './vibration-roadmap-controller.js';
import {
  VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT,
  createVibrationProjectEvidenceHandoff,
} from './vibration-project-evidence-handoff.js';
import {
  VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT,
  VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT,
  createVibrationProjectLifecycleHandoff,
} from './vibration-project-lifecycle-handoff.js';

import { PU_A1_WORKSPACE, PU_A1_WORKSPACE_ID, includePuA1Workspace } from './engineering-pua1-workspace.js';
import { CL_A1_WORKSPACE, CL_A1_WORKSPACE_ID, includeClA1Workspace } from './engineering-cla1-workspace.js';

function getConsoleDefinition(id) {
  return id === CL_A1_WORKSPACE_ID ? CL_A1_WORKSPACE : id === PU_A1_WORKSPACE_ID ? PU_A1_WORKSPACE : getEngineeringCalculationDefinition(id);
}

const FIT_CALCULATION_ID = 'VIB.FIV.FLOW_TURBULENCE';
const AIV_CALCULATION_ID = 'VIB.AIV.ACOUSTIC';
const SBC_CALCULATION_ID = 'VIB.SBC.SMALL_BORE';
const CAVITATION_CALCULATION_ID = 'VIB.CAVITATION.FLASHING';
const SURGE_CALCULATION_ID = 'VIB.SURGE.MOMENTUM';
const SLUG_CALCULATION_ID = 'VIB.SLUG.TIME_HISTORY';
const BLAST_CALCULATION_ID = 'HAZARD.BLAST.SCREENING';
const VIBRATION_FAMILY_ID = 'VIB';

function ensureLinkedStylesheet(selector, href, datasetKey) {
  if (document.querySelector(selector)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset[datasetKey] = 'true';
  document.head.appendChild(link);
}

function ensureStylesheet() {
  ensureLinkedStylesheet(
    'link[data-engineering-console-style="true"]',
    './tabs/engineering-calculations.css?v=engineering-console-1',
    'engineeringConsoleStyle',
  );
  ensureLinkedStylesheet(
    'link[data-vibration-roadmap-style="true"]',
    './tabs/vibration-roadmap-panel.css?v=vibration-roadmap-1',
    'vibrationRoadmapStyle',
  );
}

function initialDefinition(definitions, context) {
  const requested = context?.calculationId ? getConsoleDefinition(context.calculationId) : null;
  if (requested) return requested;
  return definitions.find((row) => row.id === 'PIPE.B313.THICKNESS')
    ?? definitions.find((row) => row.id === 'PIPE.B313.MATERIAL_DESIGN')
    ?? definitions.find(isEngineeringCalculationExecutable)
    ?? definitions[0];
}

function validationOptions(request) {
  return { inputUnits: request.inputUnits, context: request.context, ...request.options };
}

export function renderEngineeringCalculationsTab(container, { context = null } = {}) {
  ensureStylesheet();
  const pu = includePuA1Workspace(listEngineeringCalculations(), listEngineeringCalculationFamilies());
  const { definitions, families } = includeClA1Workspace(pu.definitions, pu.families);
  let definition = initialDefinition(definitions, context);
  let productDestroy = null;
  let productToken = 0;
  let destroyed = false;
  if (!definition) {
    container.innerHTML = '<div class="tab-error"><h2>No engineering calculations registered</h2></div>';
    return () => {};
  }

  const initialFamilyLanding = !context?.calculationId && context?.familyId === VIBRATION_FAMILY_ID;
  const initialProject = context?.vibrationRoadmap?.project ?? null;
  const initialProjectEvidenceHandoff = initialProject
    ? createVibrationProjectEvidenceHandoff({
      project: initialProject,
      selectedLineId: context?.vibrationRoadmap?.context?.lineId ?? null,
    })
    : null;
  const initialProjectLifecycleHandoff = initialProject
    ? createVibrationProjectLifecycleHandoff({ project: initialProject })
    : null;
  const state = {
    selectedFamily: initialFamilyLanding ? VIBRATION_FAMILY_ID : definition.family,
    selectedId: initialFamilyLanding ? null : definition.id,
    familyLanding: initialFamilyLanding ? VIBRATION_FAMILY_ID : null,
    draft: createEngineeringConsoleDraft(definition, context?.inputs ?? {}),
    mode: context?.executionMode === 'sandbox' ? 'sandbox' : 'single',
    qualificationMode: context?.qualificationMode || 'strict',
    activeView: isEngineeringCalculationExecutable(definition) ? 'results' : 'basis',
    editorErrors: [], validation: null, resolution: null, result: null,
    batchText: '[]', batchResult: null, batchError: null,
    facilityScenarioHandoff: context?.facilityScenarioHandoff ?? null,
    facilityScenarioHandoffStatus: context?.facilityScenarioHandoffStatus ?? null,
    facilityScenarioHandoffErrorCode: context?.facilityScenarioHandoffErrorCode ?? null,
    projectEvidenceHandoff: initialProjectEvidenceHandoff,
    projectLifecycleHandoff: initialProjectLifecycleHandoff,
  };
  const roadmapController = createVibrationRoadmapController(container, {
    initialState: context?.vibrationRoadmap ?? {},
  });

  function cleanupProduct() {
    productToken += 1;
    try { productDestroy?.(); } catch (error) { console.warn('Engineering product cleanup failed', error); }
    productDestroy = null;
  }

  function dispatchProjectEvidenceHandoff() {
    const host = container.querySelector('[data-fit-workspace-host]');
    if (!host) return;
    const EventClass = host.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
    if (typeof EventClass !== 'function') return;
    host.dispatchEvent(new EventClass(VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, {
      detail: { handoff: state.projectEvidenceHandoff },
    }));
  }

  function dispatchProjectLifecycleHandoff() {
    const host = container.querySelector('[data-fit-workspace-host]');
    if (!host) return;
    const EventClass = host.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
    if (typeof EventClass !== 'function') return;
    host.dispatchEvent(new EventClass(VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, {
      detail: { handoff: state.projectLifecycleHandoff },
    }));
  }

  async function mountProductSurface() {
    if (state.familyLanding) return;
    const token = ++productToken;
    try {
      if (definition.id === FIT_CALCULATION_ID) {
        const host = container.querySelector('[data-fit-workspace-host]');
        if (!host) return;
        const module = await import('./vibration-integrity-tab.js?v=20260821-m14-verification-authoring-1');
        if (destroyed || token !== productToken || definition.id !== FIT_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderVibrationIntegrityTab(host, {
          projectEvidenceHandoff: state.projectEvidenceHandoff,
          projectLifecycleHandoff: state.projectLifecycleHandoff,
        });
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === AIV_CALCULATION_ID) {
        const host = container.querySelector('[data-aiv-qualification-host]');
        if (!host) return;
        const module = await import('./vibration-aiv-qualification-tab.js?v=20260820-aiv-facility-scenario-1');
        if (destroyed || token !== productToken || definition.id !== AIV_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderAivQualificationWorkspace(host, {
          facilityScenarioHandoff: state.facilityScenarioHandoff,
          facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus,
          facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode,
        });
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === SBC_CALCULATION_ID) {
        const host = container.querySelector('[data-sbc-workspace-host]');
        if (!host) return;
        const module = await import('./vibration-sbc-console-host.js?v=20260819-sbc-connection-authoring-1');
        if (destroyed || token !== productToken || definition.id !== SBC_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderSbcConsoleWorkspace(host);
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === CAVITATION_CALCULATION_ID) {
        const host = container.querySelector('[data-cavitation-workspace-host]');
        if (!host) return;
        const module = await import('./vibration-cavitation-workspace.js?v=20261220-cavitation-t29-1');
        if (destroyed || token !== productToken || definition.id !== CAVITATION_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderCavitationWorkspace(host);
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === SURGE_CALCULATION_ID) {
        const host = container.querySelector('[data-surge-workspace-host]');
        if (!host) return;
        const module = await import('./vibration-surge-workspace.js?v=20261220-surge-t28-1');
        if (destroyed || token !== productToken || definition.id !== SURGE_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderSurgeWorkspace(host);
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === SLUG_CALCULATION_ID) {
        const host = container.querySelector('[data-slug-workspace-host]');
        if (!host) return;
        const module = await import('./vibration-slug-workspace.js?v=20261220-slug-tha-1');
        if (destroyed || token !== productToken || definition.id !== SLUG_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderSlugWorkspace(host);
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
        return;
      }
      if (definition.id === BLAST_CALCULATION_ID) {
        const host = container.querySelector('[data-blast-workspace-host]');
        if (!host) return;
        const module = await import('./hazard-blast-workspace.js?v=20261220-blast-screening-1');
        if (destroyed || token !== productToken || definition.id !== BLAST_CALCULATION_ID || state.familyLanding) return;
        host.innerHTML = '';
        const maybeDestroy = module.renderHazardBlastWorkspace(host);
        productDestroy = typeof maybeDestroy === 'function' ? maybeDestroy : null;
      }
    } catch (error) {
      if (destroyed || token !== productToken) return;
      const host = definition.id === FIT_CALCULATION_ID
        ? container.querySelector('[data-fit-workspace-host]')
        : definition.id === SBC_CALCULATION_ID
          ? container.querySelector('[data-sbc-workspace-host]')
          : definition.id === CAVITATION_CALCULATION_ID
            ? container.querySelector('[data-cavitation-workspace-host]')
            : definition.id === SURGE_CALCULATION_ID
              ? container.querySelector('[data-surge-workspace-host]')
              : definition.id === SLUG_CALCULATION_ID
                ? container.querySelector('[data-slug-workspace-host]')
                : definition.id === BLAST_CALCULATION_ID
                  ? container.querySelector('[data-blast-workspace-host]')
                  : container.querySelector('[data-aiv-qualification-host]');
      if (!host) return;
      const name = definition.id === FIT_CALCULATION_ID ? 'Flow-Induced Vibration Screening' : definition.id === SBC_CALCULATION_ID ? 'Small-Bore Connections workspace' : definition.id === CAVITATION_CALCULATION_ID ? 'Cavitation & Flashing workspace' : definition.id === SURGE_CALCULATION_ID ? 'Surge & Momentum workspace' : definition.id === SLUG_CALCULATION_ID ? 'Slug Load THA workspace' : definition.id === BLAST_CALCULATION_ID ? 'Blast Screening workspace' : 'Acoustic-Induced Vibration qualification';
      host.innerHTML = `<div class="tab-error"><h3>Could not load ${name}</h3><pre>${String(error?.message || error)}</pre></div>`;
    }
  }

  function render() {
    cleanupProduct();
    container.innerHTML = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
    roadmapController.render({ definition, state });
    mountProductSurface();
  }

  function resetForDefinition(next) {
    definition = next;
    state.familyLanding = null;
    state.selectedId = next.id;
    state.selectedFamily = next.family;
    state.draft = createEngineeringConsoleDraft(next, context?.calculationId === next.id ? context?.inputs ?? {} : {});
    state.editorErrors = [];
    invalidateEngineeringConsoleExecution(state);
    state.activeView = isEngineeringCalculationExecutable(next) ? 'results' : 'basis';
    render();
  }

  function openFamilyLanding(familyId) {
    state.selectedFamily = familyId;
    state.selectedId = null;
    state.familyLanding = familyId;
    state.editorErrors = [];
    invalidateEngineeringConsoleExecution(state);
    render();
  }

  function buildRequest() {
    const built = buildEngineeringConsoleRequest(definition, state.draft, {
      executionMode: state.mode,
      qualificationMode: state.qualificationMode,
      context: context?.calculationContext ?? {},
      includeEvidence: true,
    });
    state.editorErrors = built.ok ? [] : built.errors;
    return built;
  }

  function runValidation() {
    const built = buildRequest();
    if (!built.ok) { render(); return; }
    state.validation = validateEngineeringCalculationInput(
      definition.id, built.request.inputs, validationOptions(built.request),
    );
    state.activeView = 'results';
    render();
  }

  function runResolution() {
    const built = buildRequest();
    if (!built.ok) { render(); return; }
    state.resolution = resolveEngineeringCalculationInputs(
      definition.id,
      built.request.inputs,
      built.request.context,
      { inputUnits: built.request.inputUnits, ...built.request.options },
    );
    state.activeView = 'basis';
    render();
  }

  function runCalculation() {
    const built = buildRequest();
    if (!built.ok) { render(); return; }
    state.result = calculateEngineering(built.request);
    state.activeView = 'results';
    render();
  }

  function addCurrentToBatch() {
    if (!isEngineeringCalculationExecutable(definition)) {
      state.batchError = `${definition.id} is blocked and cannot be added as the current executable request.`;
      render();
      return;
    }
    const built = buildRequest();
    if (!built.ok) { render(); return; }
    const parsed = parseEngineeringBatchEditor(state.batchText);
    if (!parsed.ok) { state.batchError = parsed.error; render(); return; }
    state.batchText = JSON.stringify([...parsed.batchRequest.requests, built.request], null, 2);
    state.batchError = null;
    render();
  }

  function runBatch() {
    const parsed = parseEngineeringBatchEditor(state.batchText);
    if (!parsed.ok) {
      state.batchError = parsed.error;
      state.batchResult = null;
      render();
      return;
    }
    state.batchResult = calculateEngineeringBatch(parsed.batchRequest);
    state.batchError = null;
    render();
  }

  function onRoadmapStateForFacilityHandoff(event) {
    const eventContext = event.detail?.context;
    if (!eventContext || !Object.prototype.hasOwnProperty.call(eventContext, 'selectedAssessment')) return;
    const selected = eventContext.selectedAssessment;
    state.facilityScenarioHandoff = selected?.facilityScenarioHandoff ?? null;
    state.facilityScenarioHandoffStatus = selected?.facilityScenarioHandoffStatus ?? null;
    state.facilityScenarioHandoffErrorCode = selected?.facilityScenarioHandoffErrorCode ?? null;
  }

  function onVibrationProjectChanged(event) {
    const project = event.detail?.project ?? null;
    state.projectEvidenceHandoff = project
      ? createVibrationProjectEvidenceHandoff({
        project,
        selectedLineId: event.detail?.lineId ?? null,
      })
      : null;
    state.projectLifecycleHandoff = project
      ? createVibrationProjectLifecycleHandoff({ project })
      : null;
    dispatchProjectEvidenceHandoff();
    dispatchProjectLifecycleHandoff();
  }

  function onVibrationProjectLifecycleChanged(event) {
    roadmapController.applyLifecycleHandoff(event.detail?.handoff ?? null);
  }

  function onClick(event) {
    const calc = event.target.closest('[data-calc-id]');
    if (calc) {
      const next = getConsoleDefinition(calc.dataset.calcId);
      if (next) resetForDefinition(next);
      return;
    }
    const family = event.target.closest('[data-family-id]');
    if (family) {
      const familyId = family.dataset.familyId;
      if (familyId === VIBRATION_FAMILY_ID) {
        openFamilyLanding(familyId);
        return;
      }
      if (state.selectedFamily === familyId && !state.familyLanding) {
        return;
      }
      state.familyLanding = null;
      state.selectedFamily = familyId;
      const next = definitions.find((row) => row.family === familyId && isEngineeringCalculationExecutable(row))
        ?? definitions.find((row) => row.family === familyId);
      if (next) resetForDefinition(next); else render();
      return;
    }
    const view = event.target.closest('[data-view]');
    if (view) { state.activeView = view.dataset.view; render(); return; }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'validate') runValidation();
    else if (action === 'resolve') runResolution();
    else if (action === 'calculate') runCalculation();
    else if (action === 'add-current-batch') addCurrentToBatch();
    else if (action === 'run-batch') runBatch();
    else if (action === 'export-package') exportAuditPackage();
  }

  function exportAuditPackage() {
    if (!state.result) return;
    const pkg = {
      contractVersion: definition.contractVersion,
      calculationId: definition.id,
      methodRevision: definition.methodRevision,
      timestamp: new Date().toISOString(),
      qualification: state.result.qualification,
      provenance: state.result.provenance,
      authority: definition.authority,
      draftInputs: state.draft.values,
      draftUnits: state.draft.units,
      intermediates: state.result.intermediates,
      outputs: state.result.outputs,
      checks: state.result.checks,
      assessment: state.result.assessment,
    };
    const json = JSON.stringify(pkg, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${definition.id.toLowerCase()}-${Date.now()}.audit.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function onInput(event) {
    const field = event.target.dataset.field;
    if (field) {
      state.draft.values[field] = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      state.editorErrors = state.editorErrors.filter((item) => item.field !== field);
      invalidateEngineeringConsoleExecution(state);
    }
    const unit = event.target.dataset.unit;
    if (unit) {
      state.draft.units[unit] = event.target.value;
      invalidateEngineeringConsoleExecution(state);
    }
    if (event.target.matches('[data-batch-editor]')) state.batchText = event.target.value;
  }

  function onChange(event) {
    if (event.target.matches('[data-console-mode]')) {
      state.mode = event.target.value;
      invalidateEngineeringConsoleExecution(state);
    }
    if (event.target.matches('[data-qualification-mode]')) {
      state.qualificationMode = event.target.value;
      invalidateEngineeringConsoleExecution(state);
    }
    onInput(event);
  }

  container.addEventListener(VIBRATION_ROADMAP_STATE_EVENT, onRoadmapStateForFacilityHandoff);
  container.addEventListener(VIBRATION_PROJECT_CHANGED_EVENT, onVibrationProjectChanged);
  container.addEventListener(VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, onVibrationProjectLifecycleChanged);
  container.addEventListener('click', onClick);
  container.addEventListener('input', onInput);
  container.addEventListener('change', onChange);
  render();

  return () => {
    destroyed = true;
    cleanupProduct();
    roadmapController.destroy();
    container.removeEventListener(VIBRATION_ROADMAP_STATE_EVENT, onRoadmapStateForFacilityHandoff);
    container.removeEventListener(VIBRATION_PROJECT_CHANGED_EVENT, onVibrationProjectChanged);
    container.removeEventListener(VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, onVibrationProjectLifecycleChanged);
    container.removeEventListener('click', onClick);
    container.removeEventListener('input', onInput);
    container.removeEventListener('change', onChange);
  };
}

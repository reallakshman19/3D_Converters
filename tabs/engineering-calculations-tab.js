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
  canExecuteEngineeringCalculation, createEngineeringConsoleDraft,
  invalidateEngineeringConsoleExecution,
  isEngineeringCalculationExecutable,
} from './engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from './engineering-calculation-console-view.js?v=20261221-engcalc-ux';
import { esc } from './engineering-calculation-console-sections.js';
import { markFieldUserEntered } from './engineering-console-prefill-state.js';
import {
  handleEnhancedConsoleClick,
  handleEnhancedConsoleInput,
  hydrateInteractiveDefaults,
  refreshLiveSchematic,
} from './engineering-console-actions.js?v=20261221-engcalc-ux';
import {
  appendCurrentToBatch,
  buildValidatedRequest,
  downloadAuditPackage,
  executeBatchState,
  runResolveInputs,
  runValidateInputs,
} from './engineering-console-batch-audit.js?v=20261221-engcalc-ux';
import { createValidationReportLoader } from './engineering-calculation-validation-controller.js?v=20261221-engcalc-ux';
import {
  VIBRATION_PROJECT_CHANGED_EVENT,
  VIBRATION_ROADMAP_STATE_EVENT,
  createVibrationRoadmapController,
} from './vibration-roadmap-controller.js';
import { VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, createVibrationProjectEvidenceHandoff } from './vibration-project-evidence-handoff.js';
import { VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, createVibrationProjectLifecycleHandoff } from './vibration-project-lifecycle-handoff.js';
import { PU_A1_WORKSPACE, PU_A1_WORKSPACE_ID, includePuA1Workspace } from './engineering-pua1-workspace.js';
import { CL_A1_WORKSPACE, CL_A1_WORKSPACE_ID, includeClA1Workspace } from './engineering-cla1-workspace.js';
import { keepableProduct, pushHandoffs, recordMountedProduct, releaseProduct, restoreProduct } from './engineering-product-surface-keeper.js';

const FIT_CALCULATION_ID = 'VIB.FIV.FLOW_TURBULENCE';
const AIV_CALCULATION_ID = 'VIB.AIV.ACOUSTIC';
const VIBRATION_FAMILY_ID = 'VIB';

function getConsoleDefinition(id) {
  return id === CL_A1_WORKSPACE_ID ? CL_A1_WORKSPACE : id === PU_A1_WORKSPACE_ID ? PU_A1_WORKSPACE : getEngineeringCalculationDefinition(id);
}

function ensureLinkedStylesheet(selector, href, datasetKey) {
  if (document.querySelector(selector)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset[datasetKey] = 'true';
  document.head.appendChild(link);
}

function ensureStylesheet() {
  ensureLinkedStylesheet('link[data-engineering-console-style="true"]', './tabs/engineering-calculations.css?v=20261221-engcalc-ux', 'engineeringConsoleStyle');
  ensureLinkedStylesheet('link[data-vibration-roadmap-style="true"]', './tabs/vibration-roadmap-panel.css?v=vibration-roadmap-1', 'vibrationRoadmapStyle');
}

function initialDefinition(definitions, context) {
  const requested = context?.calculationId ? getConsoleDefinition(context.calculationId) : null;
  if (requested) return requested;
  return definitions.find((row) => row.id === 'PIPE.B313.THICKNESS')
    ?? definitions.find((row) => row.id === 'PIPE.B313.MATERIAL_DESIGN')
    ?? definitions.find(isEngineeringCalculationExecutable)
    ?? definitions[0];
}

function dispatchHandoff(container, eventName, handoff) {
  const host = container.querySelector('[data-fit-workspace-host]');
  const EventClass = host?.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (host && typeof EventClass === 'function') host.dispatchEvent(new EventClass(eventName, { detail: { handoff } }));
}

async function mountProductSurface(container, state, definition, ctx) {
  if (state.familyLanding) return;
  const token = ++ctx.productToken;
  try {
    if (definition.id === FIT_CALCULATION_ID) {
      const host = container.querySelector('[data-fit-workspace-host]');
      if (!host) return;
      const module = await import('./vibration-integrity-tab.js?v=20260821-m14-verification-authoring-1');
      if (ctx.destroyed || token !== ctx.productToken || definition.id !== FIT_CALCULATION_ID || state.familyLanding) return;
      host.innerHTML = '';
      recordMountedProduct(ctx, definition.id, host, module.renderVibrationIntegrityTab(host, { projectEvidenceHandoff: state.projectEvidenceHandoff, projectLifecycleHandoff: state.projectLifecycleHandoff }));
      return;
    }
    if (definition.id === AIV_CALCULATION_ID) {
      const host = container.querySelector('[data-aiv-qualification-host]');
      if (!host) return;
      const module = await import('./vibration-aiv-qualification-tab.js?v=20260820-aiv-facility-scenario-1');
      if (ctx.destroyed || token !== ctx.productToken || definition.id !== AIV_CALCULATION_ID || state.familyLanding) return;
      host.innerHTML = '';
      recordMountedProduct(ctx, definition.id, host, module.renderAivQualificationWorkspace(host, {
        facilityScenarioHandoff: state.facilityScenarioHandoff,
        facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus,
        facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode,
      }));
    }
  } catch (error) {
    if (ctx.destroyed || token !== ctx.productToken) return;
    const host = container.querySelector(definition.id === FIT_CALCULATION_ID ? '[data-fit-workspace-host]' : '[data-aiv-qualification-host]');
    if (host) host.innerHTML = `<div class="tab-error"><h3>Could not load workspace</h3><pre>${esc(error?.message || error)}</pre></div>`;
  }
}

function buildInitialState(definition, context, initialFamilyLanding) {
  const initialProject = context?.vibrationRoadmap?.project ?? null;
  return {
    selectedCategory: 'ALL',
    selectedFamily: initialFamilyLanding ? VIBRATION_FAMILY_ID : definition.family,
    selectedId: initialFamilyLanding ? null : definition.id,
    familyLanding: initialFamilyLanding ? VIBRATION_FAMILY_ID : null,
    sidebarCollapsed: false,
    draft: createEngineeringConsoleDraft(definition, context?.inputs ?? {}),
    mode: context?.executionMode === 'sandbox' ? 'sandbox' : 'single',
    qualificationMode: context?.qualificationMode || 'strict',
    activeView: isEngineeringCalculationExecutable(definition) ? 'results' : 'basis',
    validationFilter: 'ALL',
    inputModes: {},
    seededIds: new Set(),
    editorErrors: [], validation: null, resolution: null, result: null,
    batchText: '[]', batchResult: null, batchError: null,
    facilityScenarioHandoff: context?.facilityScenarioHandoff ?? null,
    facilityScenarioHandoffStatus: context?.facilityScenarioHandoffStatus ?? null,
    facilityScenarioHandoffErrorCode: context?.facilityScenarioHandoffErrorCode ?? null,
    projectEvidenceHandoff: initialProject ? createVibrationProjectEvidenceHandoff({ project: initialProject, selectedLineId: context?.vibrationRoadmap?.context?.lineId ?? null }) : null,
    projectLifecycleHandoff: initialProject ? createVibrationProjectLifecycleHandoff({ project: initialProject }) : null,
  };
}

function createClickHandler(ctx) {
  const { container, state, context, definitions, validationLoader, render, resetForDefinition, openFamilyLanding } = ctx;
  return (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (actionEl && handleEnhancedConsoleClick(actionEl, { state, definition: ctx.definition, container, validationLoader, render })) return;
    const validation = event.target.closest('[data-validation-calc-id]');
    if (validation) {
      const next = getConsoleDefinition(validation.dataset.validationCalcId);
      if (next && next.id === ctx.definition.id && !state.familyLanding) { state.activeView = 'validation'; render(); }
      else if (next) resetForDefinition(next, 'validation');
      return;
    }
    const calc = event.target.closest('[data-calc-id]');
    if (calc) { const next = getConsoleDefinition(calc.dataset.calcId); if (next) resetForDefinition(next); return; }
    const family = event.target.closest('[data-family-id]');
    if (family) {
      const familyId = family.dataset.familyId;
      if (familyId === VIBRATION_FAMILY_ID) { openFamilyLanding(familyId); return; }
      if (state.selectedFamily === familyId && !state.familyLanding) return;
      state.familyLanding = null; state.selectedFamily = familyId;
      const next = definitions.find((r) => r.family === familyId && isEngineeringCalculationExecutable(r)) ?? definitions.find((r) => r.family === familyId);
      if (next) resetForDefinition(next); else render();
      return;
    }
    const view = event.target.closest('[data-view]');
    if (view) { state.activeView = view.dataset.view; render(); return; }
    const act = actionEl?.dataset.action;
    if (act === 'validate') { runValidateInputs(state, ctx.definition, context, validateEngineeringCalculationInput); render(); }
    else if (act === 'resolve') { runResolveInputs(state, ctx.definition, context, resolveEngineeringCalculationInputs); render(); }
    else if (act === 'calculate') { const b = buildValidatedRequest(state, ctx.definition, context); if (b.ok) { state.result = calculateEngineering(b.request); state.activeView = 'results'; } render(); }
    else if (act === 'add-current-batch') { appendCurrentToBatch(state, ctx.definition, context); render(); }
    else if (act === 'run-batch') { executeBatchState(state, calculateEngineeringBatch); render(); }
    else if (act === 'export-package') downloadAuditPackage(ctx.definition, state);
  };
}

function createInputHandlers(ctx) {
  const { container, state } = ctx;
  const onInput = (event) => {
    if (handleEnhancedConsoleInput(event.target, { state, definition: ctx.definition, container, eventType: event.type, render: ctx.render })) return;
    const field = event.target.dataset.field;
    if (field) {
      state.draft.values[field] = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      markFieldUserEntered(state.draft, field);
      state.editorErrors = state.editorErrors.filter((item) => item.field !== field);
      invalidateEngineeringConsoleExecution(state);
      const changed = handleEnhancedConsoleInput({ conditionalField: field, value: state.draft.values[field] }, { state, definition: ctx.definition, container });
      if (changed === 'rerender') { ctx.render(); return; }
      refreshLiveSchematic(container, ctx.definition, state);
    }
    if (event.target.dataset.unit) {
      state.draft.units[event.target.dataset.unit] = event.target.value;
      invalidateEngineeringConsoleExecution(state);
      refreshLiveSchematic(container, ctx.definition, state);
    }
    if (event.target.matches('[data-batch-editor]')) state.batchText = event.target.value;
  };
  const onChange = (event) => {
    if (event.target.matches('[data-console-mode]')) { state.mode = event.target.value; invalidateEngineeringConsoleExecution(state); }
    if (event.target.matches('[data-qualification-mode]')) { state.qualificationMode = event.target.value; invalidateEngineeringConsoleExecution(state); container.querySelector('[data-action="calculate"]')?.toggleAttribute('disabled', !canExecuteEngineeringCalculation(ctx.definition, state.qualificationMode)); }
    onInput(event);
  };
  return { onInput, onChange };
}

function createRoadmapHandlers(ctx) {
  const { container, state, roadmapController } = ctx;
  const dispatchProjectEvidenceHandoff = () => dispatchHandoff(container, VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, state.projectEvidenceHandoff);
  const dispatchProjectLifecycleHandoff = () => dispatchHandoff(container, VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, state.projectLifecycleHandoff);
  return {
    onFacility: (e) => {
      const ec = e.detail?.context;
      if (!ec || !Object.prototype.hasOwnProperty.call(ec, 'selectedAssessment')) return;
      state.facilityScenarioHandoff = ec.selectedAssessment?.facilityScenarioHandoff ?? null;
      state.facilityScenarioHandoffStatus = ec.selectedAssessment?.facilityScenarioHandoffStatus ?? null;
      state.facilityScenarioHandoffErrorCode = ec.selectedAssessment?.facilityScenarioHandoffErrorCode ?? null;
      pushHandoffs(ctx, state);
    },
    onProject: (e) => {
      const project = e.detail?.project ?? null;
      state.projectEvidenceHandoff = project ? createVibrationProjectEvidenceHandoff({ project, selectedLineId: e.detail?.lineId ?? null }) : null;
      state.projectLifecycleHandoff = project ? createVibrationProjectLifecycleHandoff({ project }) : null;
      dispatchProjectEvidenceHandoff();
      dispatchProjectLifecycleHandoff();
    },
    onLifecycle: (event) => roadmapController.applyLifecycleHandoff(event.detail?.handoff ?? null),
  };
}

function setupRenderHooks(ctx) {
  const { container, state, context, definitions, families } = ctx;
  ctx.render = () => {
    ctx.productToken += 1;
    const kept = keepableProduct(ctx, state);
    if (!kept) releaseProduct(ctx);
    if (state.activeView === 'validation' && !state.familyLanding) ctx.validationLoader.ensure(ctx.definition.id);
    state.validationEntry = ctx.validationLoader.get(ctx.definition.id);
    const { definition } = ctx;
    container.innerHTML = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
    ctx.roadmapController.render({ definition, state });
    if (kept) { restoreProduct(container, kept); pushHandoffs(ctx, state); }
    else mountProductSurface(container, state, ctx.definition, ctx);
  };
  ctx.resetForDefinition = (next, view = null) => {
    ctx.definition = next; state.familyLanding = null; state.selectedId = next.id; state.selectedFamily = next.family;
    state.draft = createEngineeringConsoleDraft(next, context?.calculationId === next.id ? context?.inputs ?? {} : {});
    state.prefillNotice = null; state.prefillError = null; state.catalogSelections = {}; state.validationFilter = 'ALL'; state.editorErrors = [];
    hydrateInteractiveDefaults(state, next, context, ctx.validationLoader);
    invalidateEngineeringConsoleExecution(state);
    state.activeView = view ?? (isEngineeringCalculationExecutable(next) ? 'results' : 'basis');
    ctx.render();
  };
  ctx.openFamilyLanding = (familyId) => {
    state.selectedFamily = familyId; state.selectedId = null; state.familyLanding = familyId; state.editorErrors = [];
    invalidateEngineeringConsoleExecution(state);
    ctx.render();
  };
}

export function renderEngineeringCalculationsTab(container, { context = null } = {}) {
  ensureStylesheet();
  const pu = includePuA1Workspace(listEngineeringCalculations(), listEngineeringCalculationFamilies());
  const { definitions, families } = includeClA1Workspace(pu.definitions, pu.families);
  const definition = initialDefinition(definitions, context);
  if (!definition) { container.innerHTML = '<div class="tab-error"><h2>No engineering calculations registered</h2></div>'; return () => {}; }
  const state = buildInitialState(definition, context, !context?.calculationId && context?.familyId === VIBRATION_FAMILY_ID);
  const ctx = { container, state, context, definition, definitions, families, productDestroy: null, productToken: 0, destroyed: false };
  ctx.validationLoader = createValidationReportLoader({
    calculate: calculateEngineering,
    onSettled: (calcId) => {
      if (ctx.destroyed || ctx.definition.id !== calcId) return;
      const focusedInside = container.contains(document?.activeElement);
      if (state.activeView === 'validation' || !focusedInside) ctx.render();
    },
  });
  ctx.roadmapController = createVibrationRoadmapController(container, { initialState: context?.vibrationRoadmap ?? {} });
  setupRenderHooks(ctx);
  hydrateInteractiveDefaults(state, definition, context, ctx.validationLoader);
  const onClick = createClickHandler(ctx);
  const { onInput, onChange } = createInputHandlers(ctx);
  const rm = createRoadmapHandlers(ctx);
  container.addEventListener(VIBRATION_ROADMAP_STATE_EVENT, rm.onFacility);
  container.addEventListener(VIBRATION_PROJECT_CHANGED_EVENT, rm.onProject);
  container.addEventListener(VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, rm.onLifecycle);
  container.addEventListener('click', onClick);
  container.addEventListener('input', onInput);
  container.addEventListener('change', onChange);
  ctx.render();
  return () => {
    ctx.destroyed = true; ctx.productToken += 1; releaseProduct(ctx);
    ctx.roadmapController.destroy();
    container.removeEventListener(VIBRATION_ROADMAP_STATE_EVENT, rm.onFacility);
    container.removeEventListener(VIBRATION_PROJECT_CHANGED_EVENT, rm.onProject);
    container.removeEventListener(VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, rm.onLifecycle);
    container.removeEventListener('click', onClick);
    container.removeEventListener('input', onInput);
    container.removeEventListener('change', onChange);
  };
}

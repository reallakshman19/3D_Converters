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
  createEngineeringConsoleDraft,
  invalidateEngineeringConsoleExecution,
  isEngineeringCalculationExecutable,
} from './engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from './engineering-calculation-console-view.js?v=20261220-validation-r01';
import { createValidationReportLoader, downloadValidationReport } from './engineering-calculation-validation-controller.js';
import {
  VIBRATION_PROJECT_CHANGED_EVENT,
  VIBRATION_ROADMAP_STATE_EVENT,
  createVibrationRoadmapController,
} from './vibration-roadmap-controller.js';
import { VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, createVibrationProjectLifecycleHandoff } from './vibration-project-lifecycle-handoff.js';
import { createVibrationProjectEvidenceHandoff } from './vibration-project-evidence-handoff.js';
import { PU_A1_WORKSPACE, PU_A1_WORKSPACE_ID, includePuA1Workspace } from './engineering-pua1-workspace.js';
import { CL_A1_WORKSPACE, CL_A1_WORKSPACE_ID, includeClA1Workspace } from './engineering-cla1-workspace.js';
import {
  applyConsoleFieldChange,
  buildConsoleActionRunner,
  buildConsoleState,
  exportConsoleAuditPackage,
} from './engineering-console-actions.js?v=20261221-vib-remed-1';
import { mountSecondaryProductSurface, renderProductSurfaceError } from './engineering-console-surfaces.js?v=20261221-vib-remed-1';
import { VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT } from './vibration-project-evidence-handoff.js';
import { VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT } from './vibration-project-lifecycle-handoff.js';

const AIV_CALCULATION_ID = 'VIB.AIV.ACOUSTIC';
const FIT_CALCULATION_ID = 'VIB.FIV.FLOW_TURBULENCE';
const VIBRATION_FAMILY_ID = 'VIB';

function getConsoleDefinition(id) {
  return id === CL_A1_WORKSPACE_ID ? CL_A1_WORKSPACE : id === PU_A1_WORKSPACE_ID ? PU_A1_WORKSPACE : getEngineeringCalculationDefinition(id);
}

function ensureLinkedStylesheet(selector, href, datasetKey) {
  if (document.querySelector(selector)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = href; link.dataset[datasetKey] = 'true';
  document.head.appendChild(link);
}

function ensureStylesheet() {
  ensureLinkedStylesheet('link[data-engineering-console-style="true"]', './tabs/engineering-calculations.css?v=engineering-console-2', 'engineeringConsoleStyle');
  ensureLinkedStylesheet('link[data-vibration-roadmap-style="true"]', './tabs/vibration-roadmap-panel.css?v=vibration-roadmap-1', 'vibrationRoadmapStyle');
}

function initialDefinition(definitions, context) {
  const requested = context?.calculationId ? getConsoleDefinition(context.calculationId) : null;
  if (requested) return requested;
  return definitions.find((r) => r.id === 'PIPE.B313.THICKNESS') ?? definitions.find((r) => r.id === 'PIPE.B313.MATERIAL_DESIGN') ?? definitions.find(isEngineeringCalculationExecutable) ?? definitions[0];
}

async function mountFitSurface(container, state, isCurrent, getDefinition) {
  const host = container.querySelector('[data-fit-workspace-host]');
  if (!host) return null;
  const module = await import('./vibration-integrity-tab.js?v=20260821-m14-verification-authoring-1');
  const definition = getDefinition();
  if (!isCurrent() || definition.id !== FIT_CALCULATION_ID) return null;
  host.innerHTML = '';
  const destroy = module.renderVibrationIntegrityTab(host, { projectEvidenceHandoff: state.projectEvidenceHandoff, projectLifecycleHandoff: state.projectLifecycleHandoff });
  return typeof destroy === 'function' ? destroy : null;
}

async function mountAivSurface(container, state, isCurrent) {
  const host = container.querySelector('[data-aiv-qualification-host]');
  if (!host) return null;
  const module = await import('./vibration-aiv-qualification-tab.js?v=20260820-aiv-facility-scenario-1');
  if (!isCurrent()) return null;
  host.innerHTML = '';
  const destroy = module.renderAivQualificationWorkspace(host, {
    facilityScenarioHandoff: state.facilityScenarioHandoff,
    facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus,
    facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode,
  });
  return typeof destroy === 'function' ? destroy : null;
}

async function mountConsoleSurface(container, definition, state, isCurrent, getDefinition) {
  try {
    if (definition.id === FIT_CALCULATION_ID) return await mountFitSurface(container, state, isCurrent, getDefinition);
    if (definition.id === AIV_CALCULATION_ID) return await mountAivSurface(container, state, isCurrent);
    return await mountSecondaryProductSurface(container, definition, state, isCurrent);
  } catch (error) {
    if (isCurrent()) renderProductSurfaceError(container, definition, error);
    return null;
  }
}

function resetConsoleDefinition(ctx, next, view = null) {
  ctx.setDefinition(next); ctx.state.familyLanding = null; ctx.state.selectedId = next.id; ctx.state.selectedFamily = next.family;
  ctx.state.draft = createEngineeringConsoleDraft(next, ctx.context?.calculationId === next.id ? ctx.context?.inputs ?? {} : {});
  ctx.state.editorErrors = []; invalidateEngineeringConsoleExecution(ctx.state);
  ctx.state.activeView = view ?? (isEngineeringCalculationExecutable(next) ? 'results' : 'basis'); ctx.render();
}

function wireConsoleNavigation(ctx) {
  const openFamilyLanding = (familyId) => {
    if (familyId === VIBRATION_FAMILY_ID) {
      ctx.state.selectedFamily = familyId; ctx.state.selectedId = null; ctx.state.familyLanding = familyId;
      ctx.state.editorErrors = []; invalidateEngineeringConsoleExecution(ctx.state); ctx.render(); return;
    }
    if (ctx.state.selectedFamily === familyId && !ctx.state.familyLanding) return;
    ctx.state.familyLanding = null; ctx.state.selectedFamily = familyId;
    const next = ctx.definitions.find((r) => r.family === familyId && isEngineeringCalculationExecutable(r)) ?? ctx.definitions.find((r) => r.family === familyId);
    if (next) resetConsoleDefinition(ctx, next); else ctx.render();
  };
  const openValidation = (calcId) => {
    const next = getConsoleDefinition(calcId);
    if (!next) return;
    if (next.id === ctx.getDefinition().id && !ctx.state.familyLanding) { ctx.state.activeView = 'validation'; ctx.render(); return; }
    resetConsoleDefinition(ctx, next, 'validation');
  };
  const actionMap = {
    validate: () => ctx.runner.validate(), resolve: () => ctx.runner.resolve(), calculate: () => ctx.runner.calculate(),
    'add-current-batch': () => ctx.runner.addCurrentToBatch(), 'run-batch': () => ctx.runner.runBatch(),
    'export-package': () => exportConsoleAuditPackage(ctx.getDefinition(), ctx.state),
    'export-validation': () => downloadValidationReport(ctx.validationLoader.get(ctx.getDefinition().id)?.report),
  };
  const onClick = (event) => {
    const val = event.target.closest('[data-validation-calc-id]')?.dataset.validationCalcId;
    if (val) return openValidation(val);
    const calc = event.target.closest('[data-calc-id]')?.dataset.calcId;
    if (calc) { const next = getConsoleDefinition(calc); if (next) resetConsoleDefinition(ctx, next); return; }
    const familyId = event.target.closest('[data-family-id]')?.dataset.familyId;
    if (familyId) return openFamilyLanding(familyId);
    const view = event.target.closest('[data-view]')?.dataset.view;
    if (view) { ctx.state.activeView = view; return ctx.render(); }
    actionMap[event.target.closest('[data-action]')?.dataset.action]?.();
  };
  return { onClick };
}

function createConsoleLifecycleListeners(container, state, roadmapController) {
  const dispatchProjectEvidenceHandoff = () => {
    const host = container.querySelector('[data-fit-workspace-host]');
    const EventClass = host?.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
    if (host && typeof EventClass === 'function') host.dispatchEvent(new EventClass(VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, { detail: { handoff: state.projectEvidenceHandoff } }));
  };
  const dispatchProjectLifecycleHandoff = () => {
    const host = container.querySelector('[data-fit-workspace-host]');
    const EventClass = host?.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
    if (host && typeof EventClass === 'function') host.dispatchEvent(new EventClass(VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, { detail: { handoff: state.projectLifecycleHandoff } }));
  };
  const onRoadmapStateForFacilityHandoff = (event) => {
    const eventContext = event.detail?.context;
    if (!eventContext || !Object.prototype.hasOwnProperty.call(eventContext, 'selectedAssessment')) return;
    const selected = eventContext.selectedAssessment;
    state.facilityScenarioHandoff = selected?.facilityScenarioHandoff ?? null;
    state.facilityScenarioHandoffStatus = selected?.facilityScenarioHandoffStatus ?? null;
    state.facilityScenarioHandoffErrorCode = selected?.facilityScenarioHandoffErrorCode ?? null;
  };
  const onVibrationProjectChanged = (event) => {
    const project = event.detail?.project ?? null;
    state.projectEvidenceHandoff = project ? createVibrationProjectEvidenceHandoff({ project, selectedLineId: event.detail?.lineId ?? null }) : null;
    state.projectLifecycleHandoff = project ? createVibrationProjectLifecycleHandoff({ project }) : null;
    dispatchProjectEvidenceHandoff(); dispatchProjectLifecycleHandoff();
  };
  const onVibrationProjectLifecycleChanged = (event) => roadmapController.applyLifecycleHandoff(event.detail?.handoff ?? null);
  const onInput = (event) => applyConsoleFieldChange(state, event.target);
  const onChange = (event) => {
    if (event.target.matches('[data-console-mode]')) { state.mode = event.target.value; invalidateEngineeringConsoleExecution(state); }
    if (event.target.matches('[data-qualification-mode]')) { state.qualificationMode = event.target.value; invalidateEngineeringConsoleExecution(state); }
    onInput(event);
  };
  return { onRoadmapStateForFacilityHandoff, onVibrationProjectChanged, onVibrationProjectLifecycleChanged, onInput, onChange };
}

function buildInitialProjectHandoffs(context) {
  const initialProject = context?.vibrationRoadmap?.project ?? null;
  if (!initialProject) return { projectEvidenceHandoff: null, projectLifecycleHandoff: null };
  return {
    projectEvidenceHandoff: createVibrationProjectEvidenceHandoff({ project: initialProject, selectedLineId: context?.vibrationRoadmap?.context?.lineId ?? null }),
    projectLifecycleHandoff: createVibrationProjectLifecycleHandoff({ project: initialProject }),
  };
}

export function renderEngineeringCalculationsTab(container, { context = null } = {}) {
  ensureStylesheet();
  const pu = includePuA1Workspace(listEngineeringCalculations(), listEngineeringCalculationFamilies());
  const { definitions, families } = includeClA1Workspace(pu.definitions, pu.families);
  let definition = initialDefinition(definitions, context);
  if (!definition) { container.innerHTML = '<div class="tab-error"><h2>No engineering calculations registered</h2></div>'; return () => {}; }
  let productDestroy = null, productToken = 0, destroyed = false;
  const state = buildConsoleState(definition, context, VIBRATION_FAMILY_ID, buildInitialProjectHandoffs(context));
  const validationLoader = createValidationReportLoader({
    calculate: calculateEngineering,
    onSettled: (calcId) => { if (!destroyed && state.activeView === 'validation' && definition.id === calcId) render(); },
  });
  const roadmapController = createVibrationRoadmapController(container, { initialState: context?.vibrationRoadmap ?? {} });
  const render = () => {
    productToken += 1; try { productDestroy?.(); } catch (err) { console.warn('Engineering product cleanup failed', err); } productDestroy = null;
    if (state.activeView === 'validation' && !state.familyLanding) validationLoader.ensure(definition.id);
    state.validationEntry = validationLoader.get(definition.id);
    container.innerHTML = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
    roadmapController.render({ definition, state });
    if (state.familyLanding) return;
    const token = ++productToken;
    mountConsoleSurface(container, definition, state, () => !destroyed && token === productToken && !state.familyLanding, () => definition)
      .then((d) => { if (!destroyed && token === productToken) productDestroy = d; });
  };
  const runner = buildConsoleActionRunner({ state, context, render, getDefinition: () => definition, api: { calculateEngineering, calculateEngineeringBatch, validateEngineeringCalculationInput, resolveEngineeringCalculationInputs } });
  const nav = wireConsoleNavigation({ state, context, definitions, render, runner, validationLoader, getDefinition: () => definition, setDefinition: (d) => { definition = d; } });
  const ls = createConsoleLifecycleListeners(container, state, roadmapController);
  const bindings = [[VIBRATION_ROADMAP_STATE_EVENT, ls.onRoadmapStateForFacilityHandoff], [VIBRATION_PROJECT_CHANGED_EVENT, ls.onVibrationProjectChanged], [VIBRATION_PROJECT_LIFECYCLE_CHANGED_EVENT, ls.onVibrationProjectLifecycleChanged], ['click', nav.onClick], ['input', ls.onInput], ['change', ls.onChange]];
  for (const [ev, fn] of bindings) container.addEventListener(ev, fn);
  render();
  return () => { destroyed = true; productToken += 1; try { productDestroy?.(); } catch {} roadmapController.destroy(); for (const [ev, fn] of bindings) container.removeEventListener(ev, fn); };
}

import {
  buildEngineeringConsoleRequest,
  createEngineeringConsoleDraft,
  invalidateEngineeringConsoleExecution,
  isEngineeringCalculationExecutable,
  parseEngineeringBatchEditor,
} from './engineering-calculation-console-model.js';
import {
  VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT,
  createVibrationProjectEvidenceHandoff,
} from './vibration-project-evidence-handoff.js';
import {
  VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT,
  createVibrationProjectLifecycleHandoff,
} from './vibration-project-lifecycle-handoff.js';

export function exportConsoleAuditPackage(definition, state) {
  if (!state.result) return;
  const pkg = {
    contractVersion: definition.contractVersion, calculationId: definition.id, methodRevision: definition.methodRevision,
    timestamp: new Date().toISOString(), qualification: state.result.qualification, provenance: state.result.provenance,
    authority: definition.authority, draftInputs: state.draft.values, draftUnits: state.draft.units,
    intermediates: state.result.intermediates, outputs: state.result.outputs, checks: state.result.checks, assessment: state.result.assessment,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${definition.id.toLowerCase()}-${Date.now()}.audit.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function buildConsoleState(definition, context, vibrationFamilyId) {
  const initialFamilyLanding = !context?.calculationId && context?.familyId === vibrationFamilyId;
  const initialProject = context?.vibrationRoadmap?.project ?? null;
  return {
    selectedFamily: initialFamilyLanding ? vibrationFamilyId : definition.family,
    selectedId: initialFamilyLanding ? null : definition.id,
    familyLanding: initialFamilyLanding ? vibrationFamilyId : null,
    draft: createEngineeringConsoleDraft(definition, context?.inputs ?? {}),
    mode: context?.executionMode === 'sandbox' ? 'sandbox' : 'single',
    qualificationMode: context?.qualificationMode || 'strict',
    activeView: isEngineeringCalculationExecutable(definition) ? 'results' : 'basis',
    editorErrors: [], validation: null, resolution: null, result: null,
    batchText: '[]', batchResult: null, batchError: null,
    facilityScenarioHandoff: context?.facilityScenarioHandoff ?? null,
    facilityScenarioHandoffStatus: context?.facilityScenarioHandoffStatus ?? null,
    facilityScenarioHandoffErrorCode: context?.facilityScenarioHandoffErrorCode ?? null,
    projectEvidenceHandoff: initialProject ? createVibrationProjectEvidenceHandoff({ project: initialProject, selectedLineId: context?.vibrationRoadmap?.context?.lineId ?? null }) : null,
    projectLifecycleHandoff: initialProject ? createVibrationProjectLifecycleHandoff({ project: initialProject }) : null,
  };
}

function buildConsoleActionRequest(ctx) {
  const built = buildEngineeringConsoleRequest(ctx.getDefinition(), ctx.state.draft, {
    executionMode: ctx.state.mode, qualificationMode: ctx.state.qualificationMode,
    context: ctx.context?.calculationContext ?? {}, includeEvidence: true,
  });
  ctx.state.editorErrors = built.ok ? [] : built.errors;
  return built;
}

export function buildConsoleActionRunner(ctx) {
  return {
    validate() {
      const built = buildConsoleActionRequest(ctx);
      if (!built.ok) return ctx.render();
      ctx.state.validation = ctx.api.validateEngineeringCalculationInput(ctx.getDefinition().id, built.request.inputs, { inputUnits: built.request.inputUnits, context: built.request.context, ...built.request.options });
      ctx.state.activeView = 'results'; ctx.render();
    },
    resolve() {
      const built = buildConsoleActionRequest(ctx);
      if (!built.ok) return ctx.render();
      ctx.state.resolution = ctx.api.resolveEngineeringCalculationInputs(ctx.getDefinition().id, built.request.inputs, built.request.context, { inputUnits: built.request.inputUnits, ...built.request.options });
      ctx.state.activeView = 'basis'; ctx.render();
    },
    calculate() {
      const built = buildConsoleActionRequest(ctx);
      if (!built.ok) return ctx.render();
      ctx.state.result = ctx.api.calculateEngineering(built.request);
      ctx.state.activeView = 'results'; ctx.render();
    },
    addCurrentToBatch() {
      if (!isEngineeringCalculationExecutable(ctx.getDefinition())) { ctx.state.batchError = `${ctx.getDefinition().id} is blocked and cannot be added as the current executable request.`; return ctx.render(); }
      const built = buildConsoleActionRequest(ctx);
      if (!built.ok) return ctx.render();
      const parsed = parseEngineeringBatchEditor(ctx.state.batchText);
      if (!parsed.ok) { ctx.state.batchError = parsed.error; return ctx.render(); }
      ctx.state.batchText = JSON.stringify([...parsed.batchRequest.requests, built.request], null, 2);
      ctx.state.batchError = null; ctx.render();
    },
    runBatch() {
      const parsed = parseEngineeringBatchEditor(ctx.state.batchText);
      if (!parsed.ok) { ctx.state.batchError = parsed.error; ctx.state.batchResult = null; return ctx.render(); }
      ctx.state.batchResult = ctx.api.calculateEngineeringBatch(parsed.batchRequest);
      ctx.state.batchError = null; ctx.render();
    },
  };
}

export function dispatchConsoleProjectHandoffs(container, state) {
  const host = container.querySelector('[data-fit-workspace-host]');
  const EventClass = host?.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (!host || typeof EventClass !== 'function') return;
  host.dispatchEvent(new EventClass(VIBRATION_PROJECT_EVIDENCE_HANDOFF_EVENT, { detail: { handoff: state.projectEvidenceHandoff } }));
  host.dispatchEvent(new EventClass(VIBRATION_PROJECT_LIFECYCLE_HANDOFF_EVENT, { detail: { handoff: state.projectLifecycleHandoff } }));
}

export function applyConsoleFieldChange(state, target) {
  const field = target.dataset.field;
  if (field) {
    state.draft.values[field] = target.type === 'checkbox' ? target.checked : target.value;
    state.editorErrors = state.editorErrors.filter((item) => item.field !== field);
    invalidateEngineeringConsoleExecution(state);
  }
  const unit = target.dataset.unit;
  if (unit) { state.draft.units[unit] = target.value; invalidateEngineeringConsoleExecution(state); }
  if (target.matches('[data-batch-editor]')) state.batchText = target.value;
}

import {
  buildEngineeringConsoleRequest,
  isEngineeringCalculationExecutable,
  parseEngineeringBatchEditor,
} from './engineering-calculation-console-model.js';

export function buildValidatedRequest(state, definition, context = {}) {
  const built = buildEngineeringConsoleRequest(definition, state.draft, {
    executionMode: state.mode,
    qualificationMode: state.qualificationMode,
    context: context?.calculationContext ?? {},
    includeEvidence: true,
  });
  state.editorErrors = built.ok ? [] : built.errors;
  return built;
}

export function runValidateInputs(state, definition, context = {}, validateFn) {
  const built = buildValidatedRequest(state, definition, context);
  if (!built.ok) return false;
  const opts = { inputUnits: built.request.inputUnits, context: built.request.context, ...built.request.options };
  state.validation = validateFn(definition.id, built.request.inputs, opts);
  state.activeView = 'results';
  return true;
}

export function runResolveInputs(state, definition, context = {}, resolveFn) {
  const built = buildValidatedRequest(state, definition, context);
  if (!built.ok) return false;
  state.resolution = resolveFn(
    definition.id,
    built.request.inputs,
    built.request.context,
    { inputUnits: built.request.inputUnits, ...built.request.options },
  );
  state.activeView = 'basis';
  return true;
}

export function appendCurrentToBatch(state, definition, context = {}) {
  if (!isEngineeringCalculationExecutable(definition)) {
    state.batchError = `${definition.id} is blocked and cannot be added as the current executable request.`;
    return false;
  }
  const built = buildValidatedRequest(state, definition, context);
  if (!built.ok) return false;
  const parsed = parseEngineeringBatchEditor(state.batchText);
  if (!parsed.ok) { state.batchError = parsed.error; return false; }
  state.batchText = JSON.stringify([...parsed.batchRequest.requests, built.request], null, 2);
  state.batchError = null;
  return true;
}

export function executeBatchState(state, batchFn) {
  const parsed = parseEngineeringBatchEditor(state.batchText);
  if (!parsed.ok) {
    state.batchError = parsed.error;
    state.batchResult = null;
    return false;
  }
  state.batchResult = batchFn(parsed.batchRequest);
  state.batchError = null;
  return true;
}

export function downloadAuditPackage(definition, state, doc = document) {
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
  const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = `${definition.id.toLowerCase()}-${Date.now()}.audit.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

import { validateSupportConfigJson } from './xml-cii-workflow-types.js?v=20261113-x4-1';

export function failedStaging(state) {
  return (state.xml229StagedSourceReceipt?.phase || state.xml229StagedSourceStatus) === 'FAILED';
}

export const stagedWarning = 'CII_STAGED_SKIPPED: Staged JSON import failed. Running without staged JSON or earlier preview results. Check supports and weights.';
export const configWarning = 'CII_CONFIG_SKIPPED: Invalid support configuration ignored for this run. Check loaded masters, support rules and overrides before analysis.';

// Never change the editor, persist a fallback or reuse a failed replacement's previous JSON.
export function recoverRunInputs(state) {
  const warnings = [];
  let input = state;
  if (!validateSupportConfigJson(state.supportConfigJson).ok) {
    input = { ...input, supportConfigJson: '{}' };
    warnings.push(configWarning);
  }
  if (failedStaging(state)) {
    input = { ...input, stagedJsonText: '', stagedJsonFile: null, modeBStagedSources: [],
      previewDiagnosticsAuditReport: null, resolverJsonTraceResult: null,
      branchScope: state.branchScope && { ...state.branchScope, filteredStagedJsonText: '' } };
    warnings.push(stagedWarning);
  }
  return { input, warnings };
}
